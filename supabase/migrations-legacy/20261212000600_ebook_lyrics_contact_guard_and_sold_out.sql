-- Lyrics listings: prevent contact leakage and enforce one verified sale.
create or replace function public.ebook_lyrics_contains_contact(p_text text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(p_text, '') ~* '(^|[^0-9])[+]?[0-9][0-9[:space:]().-]{8,}[0-9]([^0-9]|$)'
      or coalesce(p_text, '') ~* 'instagram[[:space:]]*(\.com)?|instagr\.am|(^|[^[:alnum:]_])@[[:alnum:]_.]{2,30}';
$$;

alter table public.ebook_seller_books
  drop constraint if exists ebook_seller_books_status_check;
alter table public.ebook_seller_books
  add constraint ebook_seller_books_status_check
  check (status = any (array['pending','approved','paused','rejected','suspended','sold']));

alter table public.ebook_seller_books
  add constraint ebook_lyrics_title_contact_guard
  check (category <> 'Lyrics' or not public.ebook_lyrics_contains_contact(title));
alter table public.ebook_seller_books
  add constraint ebook_lyrics_description_contact_guard
  check (category <> 'Lyrics' or not public.ebook_lyrics_contains_contact(description));

drop policy if exists "Approved seller books public read" on public.ebook_seller_books;
create policy "Approved seller books public read"
on public.ebook_seller_books
for select
to anon, authenticated
using (
  (status in ('approved','sold') and exists (
    select 1 from public.ebook_seller_profiles s
    where s.id = ebook_seller_books.seller_id and s.status = 'active'
  ))
  or exists (
    select 1 from public.ebook_seller_profiles s
    where s.id = ebook_seller_books.seller_id and s.user_id = (select auth.uid())
  )
  or public.ebook_is_owner()
);

create or replace function public.ebook_lock_lyrics_listing_on_verified_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_book public.ebook_seller_books%rowtype;
begin
  if new.status = 'verified'
     and (tg_op = 'INSERT' or old.status is distinct from 'verified') then
    select * into v_book
    from public.ebook_seller_books
    where id = new.book_id
    for update;

    if found and v_book.category = 'Lyrics' then
      if v_book.status <> 'approved' then
        raise exception 'These lyrics have already been sold or are no longer available.'
          using errcode = '23505';
      end if;
      update public.ebook_seller_books
      set status = 'sold'
      where id = v_book.id and status = 'approved';
      if not found then
        raise exception 'These lyrics have already been sold.'
          using errcode = '23505';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists ebook_lock_lyrics_listing_on_verified_payment on public.ebook_payments;
create trigger ebook_lock_lyrics_listing_on_verified_payment
before insert or update of status on public.ebook_payments
for each row
execute function public.ebook_lock_lyrics_listing_on_verified_payment();

-- Preserve the existing 30/70 creator ledger while allowing the just-sold lyric row.
create or replace function public.ebook_credit_seller_after_verified_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_book public.ebook_seller_books%rowtype;
  v_commission numeric;
  v_net numeric;
begin
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status is distinct from 'verified') then
    select * into v_book
    from public.ebook_seller_books
    where id = new.book_id and status in ('approved','sold');

    if found then
      v_commission := round(new.amount * 0.30, 2);
      v_net := new.amount - v_commission;
      insert into public.ebook_seller_ledger(
        seller_id, book_id, payment_id, gross_amount, platform_commission, seller_earning
      )
      values (
        v_book.seller_id, v_book.id, new.id, new.amount, v_commission, v_net
      )
      on conflict(payment_id) do nothing;

      update public.ebook_payments
      set seller_id = v_book.seller_id,
          platform_commission = v_commission,
          seller_earning = v_net
      where id = new.id;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.ebook_lyrics_contains_contact(text) from public, anon, authenticated;
revoke execute on function public.ebook_lock_lyrics_listing_on_verified_payment() from public, anon, authenticated;
