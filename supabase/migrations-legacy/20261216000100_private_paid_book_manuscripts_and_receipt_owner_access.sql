-- Keep complete platform book manuscripts outside the public GitHub Pages repository.
-- Readers must use the authenticated, entitlement-checked RPC.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.ebook_manuscripts (
  book_id text primary key,
  content text not null,
  updated_at timestamptz not null default now()
);
alter table private.ebook_manuscripts enable row level security;
alter table private.ebook_manuscripts force row level security;
revoke all on table private.ebook_manuscripts from public, anon, authenticated;

create or replace function public.ebook_read_book_manuscript(p_book_id text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_content text;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required to read this book.' using errcode = '42501';
  end if;

  if not public.ebook_is_owner()
     and not exists (
       select 1
       from public.ebook_book_entitlements e
       where e.user_id = auth.uid()
         and e.book_id = p_book_id
         and e.status = 'active'
         and e.archived_at is null
         and (e.expires_at is null or e.expires_at > now())
     ) then
    raise exception 'A verified active purchase is required to read this book.' using errcode = '42501';
  end if;

  select m.content
    into v_content
    from private.ebook_manuscripts m
   where m.book_id = p_book_id;

  if v_content is null then
    raise exception 'Book manuscript is not available.' using errcode = 'P0002';
  end if;

  return v_content;
end;
$function$;

revoke all on function public.ebook_read_book_manuscript(text) from public, anon, authenticated;
grant execute on function public.ebook_read_book_manuscript(text) to authenticated;

drop policy if exists "Owner can read ebook payment receipts" on storage.objects;
create policy "Owner can read ebook payment receipts"
on storage.objects
for select
to authenticated
using (bucket_id = 'ebook-payment-receipts' and public.ebook_is_owner());
