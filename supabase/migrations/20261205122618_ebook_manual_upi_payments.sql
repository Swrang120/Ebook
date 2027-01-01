create table if not exists public.ebook_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  amount numeric(10,2) not null check (amount > 0),
  payment_method text not null default 'upi_manual' check (payment_method = 'upi_manual'),
  payer_name text not null,
  utr text not null,
  transaction_at timestamptz not null,
  receiver_name text not null default 'Santiram Swargiary',
  screenshot_path text not null,
  ocr_text text not null default '',
  ocr_match boolean not null default false,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  review_note text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (utr)
);
create index if not exists ebook_payments_user_created_idx
  on public.ebook_payments(user_id, created_at desc);
alter table public.ebook_payments enable row level security;
drop policy if exists "Users can submit their own ebook payments" on public.ebook_payments;
drop policy if exists "Users and admins can read ebook payments" on public.ebook_payments;
drop policy if exists "Admins can review ebook payments" on public.ebook_payments;
create policy "Users can submit their own ebook payments"
on public.ebook_payments for insert to authenticated
with check (user_id = (select auth.uid()) and status = 'pending' and payment_method = 'upi_manual');
create policy "Users and admins can read ebook payments"
on public.ebook_payments for select to authenticated
using (
  user_id = (select auth.uid())
  or (auth.jwt()->'app_metadata'->>'role') = 'admin'
);
create policy "Admins can review ebook payments"
on public.ebook_payments for update to authenticated
using ((auth.jwt()->'app_metadata'->>'role') = 'admin')
with check ((auth.jwt()->'app_metadata'->>'role') = 'admin');
revoke update, delete on public.ebook_payments from anon, authenticated;
grant select, insert, update on public.ebook_payments to authenticated;

create or replace function public.ebook_grant_access_after_verified_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status is distinct from 'verified') then
    insert into public.ebook_book_entitlements(user_id, book_id, status, granted_at)
    values (new.user_id, new.book_id, 'active', now())
    on conflict (user_id, book_id)
    do update set status = 'active', granted_at = now(), expires_at = null;
    new.reviewed_at := coalesce(new.reviewed_at, now());
  end if;
  return new;
end;
$$;
revoke all on function public.ebook_grant_access_after_verified_payment() from public, anon, authenticated;
drop trigger if exists ebook_payment_verified_grant_access on public.ebook_payments;
create trigger ebook_payment_verified_grant_access
before insert or update of status on public.ebook_payments
for each row execute function public.ebook_grant_access_after_verified_payment();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ebook-payment-receipts', 'ebook-payment-receipts', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Users upload own ebook payment receipts" on storage.objects;
drop policy if exists "Users read own ebook payment receipts" on storage.objects;
create policy "Users upload own ebook payment receipts"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ebook-payment-receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Users read own ebook payment receipts"
on storage.objects for select to authenticated
using (
  bucket_id = 'ebook-payment-receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
