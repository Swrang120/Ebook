
alter table public.ebook_seller_books
  add column if not exists content_hash text,
  add column if not exists duplicate_of text;

create table if not exists public.ebook_duplicate_scan_state (
  id boolean primary key default true check (id),
  ready boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.ebook_duplicate_scan_state(id,ready)
values(true,false) on conflict(id) do nothing;
alter table public.ebook_duplicate_scan_state enable row level security;

create or replace function public.ebook_admin_set_book_hash(p_book_id text,p_hash text)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from auth.users u where u.id=(select auth.uid())
   and lower(u.email)='sboro3235@gmail.com' and u.email_confirmed_at is not null) then
   raise exception 'Owner access required';
 end if;
 if p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid content fingerprint'; end if;
 update public.ebook_seller_books set content_hash=p_hash
 where id=p_book_id and status='approved';
 return found;
end; $$;
revoke all on function public.ebook_admin_set_book_hash(text,text) from public,anon;
grant execute on function public.ebook_admin_set_book_hash(text,text) to authenticated;

create or replace function public.ebook_admin_finish_duplicate_backfill()
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if not exists(select 1 from auth.users u where u.id=(select auth.uid())
   and lower(u.email)='sboro3235@gmail.com' and u.email_confirmed_at is not null) then
   raise exception 'Owner access required';
 end if;
 if exists(select 1 from public.ebook_seller_books where status='approved' and content_hash is null) then
   return false;
 end if;
 update public.ebook_duplicate_scan_state set ready=true,updated_at=now() where id=true;
 return true;
end; $$;
revoke all on function public.ebook_admin_finish_duplicate_backfill() from public,anon;
grant execute on function public.ebook_admin_finish_duplicate_backfill() to authenticated;

create or replace function public.ebook_finalize_seller_book(p_book_id text,p_hash text)
returns text language plpgsql security definer set search_path=''
as $$
declare v_seller uuid; v_ready boolean; v_match text;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 if p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid content fingerprint'; end if;
 select s.id into v_seller from public.ebook_seller_profiles s
 where s.user_id=(select auth.uid()) and s.status='active';
 if v_seller is null then raise exception 'Active Seller ID required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_hash,0));
 select ready into v_ready from public.ebook_duplicate_scan_state where id=true;
 select id into v_match from public.ebook_seller_books
 where status='approved' and content_hash=p_hash limit 1;
 if v_match is not null then
   update public.ebook_seller_books set content_hash=p_hash,duplicate_of=v_match,
    status='pending',review_note='Possible duplicate of published book ID: '||v_match
   where id=p_book_id and seller_id=v_seller and status='pending';
   return 'duplicate_review';
 end if;
 if coalesce(v_ready,false)=false then
   update public.ebook_seller_books set content_hash=p_hash,
    review_note='Automatic duplicate scan is still being prepared. Admin review required.'
   where id=p_book_id and seller_id=v_seller and status='pending';
   return 'pending_scan';
 end if;
 update public.ebook_seller_books set content_hash=p_hash,status='approved',
   review_note='Automatically approved: no matching published book content found.',
   published_at=now()
 where id=p_book_id and seller_id=v_seller and status='pending';
 if not found then raise exception 'Pending seller book not found'; end if;
 return 'approved';
end; $$;
revoke all on function public.ebook_finalize_seller_book(text,text) from public,anon;
grant execute on function public.ebook_finalize_seller_book(text,text) to authenticated;

create unique index if not exists ebook_seller_books_approved_content_hash_uidx
on public.ebook_seller_books(content_hash)
where status='approved' and content_hash is not null;
