
create table if not exists public.ebook_seller_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 full_name text not null check (length(trim(full_name)) between 2 and 100),
 market_name text not null check (length(trim(market_name)) between 2 and 80),
 whatsapp_number text not null check (whatsapp_number ~ '^\\+?[0-9]{10,15}$'),
 category text not null check (category in ('ebook','poetry','music lyrics')),
 email text not null,
 registration_fee numeric(8,2) not null default 49.00 check (registration_fee=49.00),
 payment_status text not null default 'pending' check (payment_status in ('pending','verified','rejected')),
 application_status text not null default 'pending' check (application_status in ('pending','approved','rejected')),
 review_note text not null default '',
 seller_profile_id uuid references public.ebook_seller_profiles(id),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz
);
alter table public.ebook_seller_applications enable row level security;
drop policy if exists "Seller applications owner submit" on public.ebook_seller_applications;
drop policy if exists "Seller applications owner/admin read" on public.ebook_seller_applications;
create policy "Seller applications owner submit" on public.ebook_seller_applications for insert to authenticated with check (user_id=auth.uid() and application_status='pending' and payment_status='pending' and seller_profile_id is null);
create policy "Seller applications owner/admin read" on public.ebook_seller_applications for select to authenticated using (user_id=auth.uid() or (auth.jwt()->'app_metadata'->>'role')='admin');
revoke update, delete on public.ebook_seller_applications from anon, authenticated;
drop policy if exists "Seller profile owner create" on public.ebook_seller_profiles;
create or replace function public.ebook_admin_review_seller_application(
 p_application_id uuid,
 p_payment_verified boolean,
 p_decision text,
 p_note text default ''
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
 v_app public.ebook_seller_applications%rowtype;
 v_seller_id uuid;
 v_code text;
 v_try integer:=0;
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin' then raise exception 'Admin access required'; end if;
 if p_decision not in ('pending','approved','rejected') then raise exception 'Invalid application decision'; end if;
 select * into v_app from public.ebook_seller_applications where id=p_application_id for update;
 if not found then raise exception 'Application not found'; end if;
 if v_app.application_status='approved' then raise exception 'Application already approved'; end if;
 update public.ebook_seller_applications
 set payment_status=case when p_payment_verified then 'verified' else payment_status end,
     application_status=p_decision,
     review_note=left(coalesce(p_note,''),1000),
     reviewed_at=case when p_decision in ('approved','rejected') then now() else null end
 where id=p_application_id returning * into v_app;
 if p_decision='approved' then
   if v_app.payment_status<>'verified' then raise exception 'Verify the guardian-managed ₹49 registration fee before approval'; end if;
   loop
     v_code:='ES'||lpad((floor(random()*1000))::int::text,3,'0')||'Q'||lpad((floor(random()*1000))::int::text,3,'0');
     exit when not exists(select 1 from public.ebook_seller_profiles where seller_code=v_code);
     v_try:=v_try+1;
     if v_try>100 then raise exception 'Could not allocate unique Seller ID'; end if;
   end loop;
   insert into public.ebook_seller_profiles(user_id,display_name,contact_email,seller_code,status)
   values(v_app.user_id,v_app.market_name,v_app.email,v_code,'active')
   returning id into v_seller_id;
   update public.ebook_seller_applications set seller_profile_id=v_seller_id where id=p_application_id;
   return jsonb_build_object('status','approved','seller_id',v_seller_id,'seller_code',v_code);
 end if;
 return jsonb_build_object('status',p_decision,'payment_status',v_app.payment_status);
end;
$$;
revoke all on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) to authenticated;
