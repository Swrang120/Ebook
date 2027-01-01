
create table if not exists public.ebook_seller_profiles (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 seller_code text not null unique default ('EL-' || upper(substr(encode(gen_random_bytes(5),'hex'),1,8))),
 display_name text not null,
 status text not null default 'active' check(status in ('active','suspended')),
 created_at timestamptz not null default now()
);
create table if not exists public.ebook_seller_books (
 id text primary key default ('seller-' || replace(gen_random_uuid()::text,'-','')),
 seller_id uuid not null references public.ebook_seller_profiles(id) on delete cascade,
 title text not null check(length(title) between 2 and 120),
 author_name text not null check(length(author_name) between 2 and 100),
 category text not null check(length(category) between 2 and 60),
 description text not null default '' check(length(description)<=1200),
 price numeric(10,2) not null check(price>0 and price<=100000),
 page_count integer not null default 0 check(page_count>=0 and page_count<=5000),
 cover_path text not null,
 manuscript_path text not null,
 manuscript_type text not null check(manuscript_type in ('txt')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 review_note text not null default '',
 created_at timestamptz not null default now(),
 published_at timestamptz
);
create index if not exists ebook_seller_books_status_idx on public.ebook_seller_books(status,created_at desc);
create index if not exists ebook_seller_books_seller_idx on public.ebook_seller_books(seller_id,created_at desc);
create table if not exists public.ebook_seller_payout_profiles (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null unique references public.ebook_seller_profiles(id) on delete cascade,
 account_holder_name text not null,
 bank_name text not null,
 account_number text not null check(account_number ~ '^[0-9]{9,18}$'),
 ifsc_code text not null check(ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
 created_at timestamptz not null default now()
);
create table if not exists public.ebook_seller_withdrawals (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.ebook_seller_profiles(id) on delete cascade,
 amount numeric(10,2) not null check(amount>0),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 admin_note text not null default '',
 created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index if not exists ebook_seller_withdrawals_status_idx on public.ebook_seller_withdrawals(status,created_at desc);
create table if not exists public.ebook_seller_ledger (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references public.ebook_seller_profiles(id) on delete cascade,
 book_id text not null references public.ebook_seller_books(id),
 payment_id uuid not null unique references public.ebook_payments(id) on delete cascade,
 gross_amount numeric(10,2) not null,
 platform_commission numeric(10,2) not null,
 seller_earning numeric(10,2) not null,
 created_at timestamptz not null default now()
);
create index if not exists ebook_seller_ledger_seller_idx on public.ebook_seller_ledger(seller_id,created_at desc);
alter table public.ebook_payments
 add column if not exists seller_id uuid references public.ebook_seller_profiles(id),
 add column if not exists platform_commission numeric(10,2) not null default 0,
 add column if not exists seller_earning numeric(10,2) not null default 0;

alter table public.ebook_seller_profiles enable row level security;
alter table public.ebook_seller_books enable row level security;
alter table public.ebook_seller_payout_profiles enable row level security;
alter table public.ebook_seller_withdrawals enable row level security;
alter table public.ebook_seller_ledger enable row level security;

drop policy if exists "Seller profile owner read" on public.ebook_seller_profiles;
create policy "Seller profile owner read" on public.ebook_seller_profiles for select to authenticated using(user_id=(select auth.uid()) or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Seller profile owner create" on public.ebook_seller_profiles;
create policy "Seller profile owner create" on public.ebook_seller_profiles for insert to authenticated with check(user_id=(select auth.uid()));
drop policy if exists "Approved seller books public read" on public.ebook_seller_books;
create policy "Approved seller books public read" on public.ebook_seller_books for select to anon,authenticated using(status='approved' or exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid())) or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Seller submits own books" on public.ebook_seller_books;
create policy "Seller submits own books" on public.ebook_seller_books for insert to authenticated with check(status='pending' and exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid()) and s.status='active'));
drop policy if exists "Seller edits own unreviewed books" on public.ebook_seller_books;
create policy "Seller edits own unreviewed books" on public.ebook_seller_books for update to authenticated using(status in ('pending','rejected') and exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid()))) with check(status in ('pending','rejected') and exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid())));
drop policy if exists "Seller payout owner read" on public.ebook_seller_payout_profiles;
create policy "Seller payout owner read" on public.ebook_seller_payout_profiles for select to authenticated using(exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid())) or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Seller payout details save once" on public.ebook_seller_payout_profiles;
create policy "Seller payout details save once" on public.ebook_seller_payout_profiles for insert to authenticated with check(exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid()) and s.status='active'));
drop policy if exists "Seller sees own withdrawals" on public.ebook_seller_withdrawals;
create policy "Seller sees own withdrawals" on public.ebook_seller_withdrawals for select to authenticated using(exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid())) or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Seller sees own ledger" on public.ebook_seller_ledger;
create policy "Seller sees own ledger" on public.ebook_seller_ledger for select to authenticated using(exists(select 1 from public.ebook_seller_profiles s where s.id=seller_id and s.user_id=(select auth.uid())) or (select auth.jwt()->'app_metadata'->>'role')='admin');

grant select,insert on public.ebook_seller_profiles to authenticated;
grant select on public.ebook_seller_books to anon,authenticated;
grant insert,update on public.ebook_seller_books to authenticated;
grant select,insert on public.ebook_seller_payout_profiles to authenticated;
grant select on public.ebook_seller_withdrawals,public.ebook_seller_ledger to authenticated;
grant select on public.ebook_seller_books to anon;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ebook-seller-covers','ebook-seller-covers',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ebook-seller-files','ebook-seller-files',false,10485760,array['text/plain'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['text/plain'];
drop policy if exists "Seller cover uploads own folder" on storage.objects;
create policy "Seller cover uploads own folder" on storage.objects for insert to authenticated with check(bucket_id='ebook-seller-covers' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Seller cover owner read" on storage.objects;
create policy "Seller cover owner read" on storage.objects for select to authenticated using(bucket_id='ebook-seller-covers' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select auth.jwt()->'app_metadata'->>'role')='admin'));
drop policy if exists "Public approved seller covers" on storage.objects;
create policy "Public approved seller covers" on storage.objects for select to anon,authenticated using(bucket_id='ebook-seller-covers');
drop policy if exists "Seller manuscript uploads own folder" on storage.objects;
create policy "Seller manuscript uploads own folder" on storage.objects for insert to authenticated with check(bucket_id='ebook-seller-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Seller manuscript owner admin buyer read" on storage.objects;
create policy "Seller manuscript owner admin buyer read" on storage.objects for select to authenticated using(
 bucket_id='ebook-seller-files' and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or (select auth.jwt()->'app_metadata'->>'role')='admin'
  or exists(select 1 from public.ebook_book_entitlements e where e.user_id=(select auth.uid()) and e.book_id=(storage.foldername(name))[2] and e.status='active' and (e.expires_at is null or e.expires_at>now()))
 )
);

create or replace function public.ebook_request_seller_withdrawal(p_amount numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_seller public.ebook_seller_profiles%rowtype; v_available numeric; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 select * into v_seller from public.ebook_seller_profiles where user_id=auth.uid() and status='active' for update;
 if not found then raise exception 'Active seller profile not found'; end if;
 if not exists(select 1 from public.ebook_seller_payout_profiles where seller_id=v_seller.id) then raise exception 'Save payout bank details first'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Enter a valid withdrawal amount'; end if;
 select coalesce(sum(seller_earning),0) - coalesce((select sum(amount) from public.ebook_seller_withdrawals where seller_id=v_seller.id and status in ('pending','approved')),0)
 into v_available from public.ebook_seller_ledger where seller_id=v_seller.id;
 if p_amount>v_available then raise exception 'Withdrawal amount exceeds available balance'; end if;
 insert into public.ebook_seller_withdrawals(seller_id,amount) values(v_seller.id,round(p_amount,2)) returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.ebook_request_seller_withdrawal(numeric) from public,anon;
grant execute on function public.ebook_request_seller_withdrawal(numeric) to authenticated;

create or replace function public.ebook_admin_review_seller_book(p_book_id text,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin' then raise exception 'Admin access required'; end if;
 if p_status not in ('approved','rejected','suspended') then raise exception 'Invalid book status'; end if;
 update public.ebook_seller_books set status=p_status,review_note=left(coalesce(p_note,''),1000),published_at=case when p_status='approved' then now() else published_at end where id=p_book_id;
 return found;
end; $$;
revoke all on function public.ebook_admin_review_seller_book(text,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_book(text,text,text) to authenticated;

create or replace function public.ebook_admin_review_seller_withdrawal(p_withdrawal_id uuid,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin' then raise exception 'Admin access required'; end if;
 if p_status not in ('approved','rejected') then raise exception 'Invalid withdrawal status'; end if;
 update public.ebook_seller_withdrawals set status=p_status,admin_note=left(coalesce(p_note,''),1000),reviewed_at=now() where id=p_withdrawal_id and status='pending';
 return found;
end; $$;
revoke all on function public.ebook_admin_review_seller_withdrawal(uuid,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_withdrawal(uuid,text,text) to authenticated;

create or replace function public.ebook_credit_seller_after_verified_sale()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_book public.ebook_seller_books%rowtype; v_commission numeric; v_net numeric;
begin
 if new.status='verified' and (tg_op='INSERT' or old.status is distinct from 'verified') then
  select * into v_book from public.ebook_seller_books where id=new.book_id and status='approved';
  if found then
   v_commission:=round(new.amount*0.30,2); v_net:=new.amount-v_commission;
   insert into public.ebook_seller_ledger(seller_id,book_id,payment_id,gross_amount,platform_commission,seller_earning)
   values(v_book.seller_id,v_book.id,new.id,new.amount,v_commission,v_net)
   on conflict(payment_id) do nothing;
   update public.ebook_payments set seller_id=v_book.seller_id,platform_commission=v_commission,seller_earning=v_net where id=new.id;
  end if;
 end if;
 return new;
end; $$;
revoke all on function public.ebook_credit_seller_after_verified_sale() from public,anon,authenticated;
drop trigger if exists ebook_credit_seller_after_verified_sale on public.ebook_payments;
create trigger ebook_credit_seller_after_verified_sale after insert or update of status on public.ebook_payments
for each row execute function public.ebook_credit_seller_after_verified_sale();
