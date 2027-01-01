revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

grant select on table private.ebook_manuscripts to authenticated;
drop policy if exists "Owner and verified buyers read paid manuscripts" on private.ebook_manuscripts;
create policy "Owner and verified buyers read paid manuscripts"
on private.ebook_manuscripts
for select
to authenticated
using (
  public.ebook_is_owner()
  or exists (
    select 1
    from public.ebook_book_entitlements e
    where e.user_id = (select auth.uid())
      and e.book_id = ebook_manuscripts.book_id
      and e.status = 'active'
      and e.archived_at is null
      and (e.expires_at is null or e.expires_at > now())
  )
);

create or replace function public.ebook_read_book_manuscript(p_book_id text)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_content text;
begin
  if auth.uid() is null then
    raise exception 'Sign-in required to read this book.' using errcode = '42501';
  end if;

  select m.content
    into v_content
    from private.ebook_manuscripts m
   where m.book_id = p_book_id;

  if v_content is null then
    raise exception 'Book is unavailable or a verified active purchase is required.' using errcode = '42501';
  end if;

  return v_content;
end;
$function$;

revoke all on function public.ebook_read_book_manuscript(text) from public, anon, authenticated;
grant execute on function public.ebook_read_book_manuscript(text) to authenticated;