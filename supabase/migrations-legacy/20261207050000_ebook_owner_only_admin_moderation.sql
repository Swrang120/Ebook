-- EBOOK LEARN: only the designated owner account can access admin data or moderation RPCs.
-- Set app_metadata.role = 'admin' and app_metadata.owner = true from a trusted Supabase admin environment.
drop policy if exists "Users and admins can read ebook payments" on public.ebook_payments;
create policy "Users and owner can read ebook payments" on public.ebook_payments for select to authenticated
using (user_id=(select auth.uid()) or ((select auth.jwt()->'app_metadata'->>'role')='admin' and (select auth.jwt()->'app_metadata'->>'owner')='true'));
drop policy if exists "Admins can review ebook payments" on public.ebook_payments;
create policy "Owner can review ebook payments" on public.ebook_payments for update to authenticated
using (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true'))
with check (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true'));

drop policy if exists "Seller applications owner/admin read" on public.ebook_seller_applications;
create policy "Seller applications owner/submitter read" on public.ebook_seller_applications for select to authenticated
using (user_id=(select auth.uid()) or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

drop policy if exists "Approved seller books public read" on public.ebook_seller_books;
create policy "Approved seller books public read" on public.ebook_seller_books for select to anon,authenticated
using (status='approved'
 or exists(select 1 from public.ebook_seller_profiles s where s.id=ebook_seller_books.seller_id and s.user_id=(select auth.uid()))
 or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

drop policy if exists "Seller sees own ledger" on public.ebook_seller_ledger;
create policy "Seller sees own ledger" on public.ebook_seller_ledger for select to authenticated
using (exists(select 1 from public.ebook_seller_profiles s where s.id=ebook_seller_ledger.seller_id and s.user_id=(select auth.uid()))
 or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

drop policy if exists "Seller payout owner read" on public.ebook_seller_payout_profiles;
create policy "Seller payout owner read" on public.ebook_seller_payout_profiles for select to authenticated
using (exists(select 1 from public.ebook_seller_profiles s where s.id=ebook_seller_payout_profiles.seller_id and s.user_id=(select auth.uid()))
 or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

drop policy if exists "Seller profile owner read" on public.ebook_seller_profiles;
create policy "Seller profile owner read" on public.ebook_seller_profiles for select to authenticated
using (user_id=(select auth.uid()) or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

drop policy if exists "Seller sees own withdrawals" on public.ebook_seller_withdrawals;
create policy "Seller sees own withdrawals" on public.ebook_seller_withdrawals for select to authenticated
using (exists(select 1 from public.ebook_seller_profiles s where s.id=ebook_seller_withdrawals.seller_id and s.user_id=(select auth.uid()))
 or (((select auth.jwt()->'app_metadata'->>'role')='admin') and ((select auth.jwt()->'app_metadata'->>'owner')='true')));

create or replace function public.ebook_admin_review_seller_book(p_book_id text,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
declare v_changed boolean;
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin'
    or (select auth.jwt()->'app_metadata'->>'owner')<>'true' then raise exception 'Owner access required'; end if;
 if p_status not in ('approved','rejected','suspended') then raise exception 'Invalid book status'; end if;
 update public.ebook_seller_books set status=p_status,review_note=left(coalesce(p_note,''),1000),
  published_at=case when p_status='approved' then now() else published_at end where id=p_book_id;
 v_changed:=found;
 if p_status='suspended' and v_changed then
  update public.ebook_book_entitlements set status='revoked' where book_id=p_book_id and status='active';
 end if;
 return v_changed;
end; $$;
revoke all on function public.ebook_admin_review_seller_book(text,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_book(text,text,text) to authenticated;

create or replace function public.ebook_admin_review_seller_application(p_application_id uuid,p_payment_verified boolean,p_decision text,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_app public.ebook_seller_applications%rowtype; v_seller_id uuid; v_code text; v_try integer:=0;
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin'
    or (select auth.jwt()->'app_metadata'->>'owner')<>'true' then raise exception 'Owner access required'; end if;
 if p_decision not in ('pending','approved','rejected') then raise exception 'Invalid application decision'; end if;
 select * into v_app from public.ebook_seller_applications where id=p_application_id for update;
 if not found then raise exception 'Application not found'; end if;
 if v_app.application_status='approved' then raise exception 'Application already approved'; end if;
 update public.ebook_seller_applications
 set payment_status=case when p_payment_verified then 'verified' else payment_status end,
  application_status=p_decision,review_note=left(coalesce(p_note,''),1000),
  reviewed_at=case when p_decision in ('approved','rejected') then now() else null end
 where id=p_application_id returning * into v_app;
 if p_decision='approved' then
  if v_app.payment_status<>'verified' then raise exception 'Guardian-managed registration fee must be confirmed by an adult'; end if;
  loop
   v_code:='ES'||lpad((floor(random()*1000))::int::text,3,'0')||'Q'||lpad((floor(random()*1000))::int::text,3,'0');
   exit when not exists(select 1 from public.ebook_seller_profiles where seller_code=v_code);
   v_try:=v_try+1;if v_try>100 then raise exception 'Could not allocate unique Seller ID';end if;
  end loop;
  insert into public.ebook_seller_profiles(user_id,display_name,contact_email,seller_code,status)
  values(v_app.user_id,v_app.market_name,v_app.email,v_code,'active') returning id into v_seller_id;
  update public.ebook_seller_applications set seller_profile_id=v_seller_id where id=p_application_id;
  return jsonb_build_object('status','approved','seller_id',v_seller_id,'seller_code',v_code);
 end if;
 return jsonb_build_object('status',p_decision,'payment_status',v_app.payment_status);
end; $$;
revoke all on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_application(uuid,boolean,text,text) to authenticated;

create or replace function public.ebook_admin_review_seller_withdrawal(p_withdrawal_id uuid,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin'
    or (select auth.jwt()->'app_metadata'->>'owner')<>'true' then raise exception 'Owner access required'; end if;
 if p_status not in ('approved','rejected') then raise exception 'Invalid withdrawal status'; end if;
 update public.ebook_seller_withdrawals set status=p_status,admin_note=left(coalesce(p_note,''),1000),reviewed_at=now()
 where id=p_withdrawal_id and status='pending';
 return found;
end; $$;
revoke all on function public.ebook_admin_review_seller_withdrawal(uuid,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_withdrawal(uuid,text,text) to authenticated;
