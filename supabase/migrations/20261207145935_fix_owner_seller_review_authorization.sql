
create or replace function public.ebook_is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
    and lower(coalesce(auth.jwt() ->> 'email','')) = 'sboro3235@gmail.com'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'role','') = 'admin';
$$;

revoke all on function public.ebook_is_owner() from public;
grant execute on function public.ebook_is_owner() to authenticated;

drop policy if exists "Seller applications owner/submitter read" on public.ebook_seller_applications;
create policy "Seller applications owner/submitter read"
on public.ebook_seller_applications
for select to authenticated
using (user_id = auth.uid() or public.ebook_is_owner());

drop policy if exists "Seller profile owner read" on public.ebook_seller_profiles;
create policy "Seller profile owner read"
on public.ebook_seller_profiles
for select to authenticated
using (user_id = auth.uid() or public.ebook_is_owner());

create or replace function public.ebook_admin_review_seller_application(
  p_application_id uuid,
  p_payment_verified boolean,
  p_decision text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_app public.ebook_seller_applications%rowtype;
  v_seller_id uuid;
  v_code text;
  v_try integer := 0;
begin
  if not public.ebook_is_owner() then
    raise exception 'Owner account required. Sign in with the verified owner account.';
  end if;

  if p_decision not in ('pending','approved','rejected') then
    raise exception 'Invalid application decision';
  end if;

  if p_decision = 'approved' and coalesce(p_payment_verified,false) is not true then
    raise exception 'Guardian must verify the actual registration payment before approval';
  end if;

  if p_decision = 'rejected' and length(trim(coalesce(p_note,''))) < 3 then
    raise exception 'A clear rejection reason is required';
  end if;

  select * into v_app
  from public.ebook_seller_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Application not found';
  end if;

  if v_app.application_status = 'approved' then
    raise exception 'Application is already approved';
  end if;

  if p_decision = 'approved' then
    if v_app.payment_status <> 'verified' and coalesce(p_payment_verified,false) is not true then
      raise exception 'Registration payment has not been verified by the guardian';
    end if;

    loop
      v_code := 'ES' || lpad((floor(random()*1000))::int::text,3,'0')
             || 'Q' || lpad((floor(random()*1000))::int::text,3,'0');
      exit when not exists (
        select 1 from public.ebook_seller_profiles where seller_code = v_code
      );
      v_try := v_try + 1;
      if v_try > 100 then
        raise exception 'Could not allocate unique Seller ID';
      end if;
    end loop;

    insert into public.ebook_seller_profiles(user_id,display_name,contact_email,seller_code,status)
    values(v_app.user_id,v_app.market_name,v_app.email,v_code,'active')
    returning id into v_seller_id;

    update public.ebook_seller_applications
    set payment_status = 'verified',
        application_status = 'approved',
        review_note = left(coalesce(p_note,'Guardian verified the registration payment.'),1000),
        reviewed_at = now(),
        seller_profile_id = v_seller_id
    where id = p_application_id;

    return jsonb_build_object('status','approved','seller_id',v_seller_id,'seller_code',v_code);
  end if;

  update public.ebook_seller_applications
  set application_status = p_decision,
      review_note = left(coalesce(p_note,''),1000),
      reviewed_at = case when p_decision = 'rejected' then now() else null end
  where id = p_application_id;

  return jsonb_build_object('status',p_decision,'payment_status',v_app.payment_status);
end;
$function$;

revoke all on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) from public;
grant execute on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) to authenticated;
