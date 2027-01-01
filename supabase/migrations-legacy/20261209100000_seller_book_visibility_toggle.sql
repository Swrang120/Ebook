-- Allow a seller to pause and republish their own already-approved books.
-- Pausing hides the book from the public catalogue but does not revoke prior buyers' access.
alter table public.ebook_seller_books
  drop constraint if exists ebook_seller_books_status_check;
alter table public.ebook_seller_books
  add constraint ebook_seller_books_status_check
  check (status = any (array['pending','approved','paused','rejected','suspended']::text[]));

create or replace function public.ebook_seller_set_book_visibility(p_book_id text,p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare v_changed boolean;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if p_status not in ('approved','paused') then raise exception 'Invalid visibility status'; end if;
  update public.ebook_seller_books b
     set status = p_status
   where b.id = p_book_id
     and b.status in ('approved','paused')
     and exists (
       select 1 from public.ebook_seller_profiles s
        where s.id = b.seller_id
          and s.user_id = (select auth.uid())
          and s.status = 'active'
     );
  v_changed := found;
  return v_changed;
end;
$function$;
revoke all on function public.ebook_seller_set_book_visibility(text,text) from public;
grant execute on function public.ebook_seller_set_book_visibility(text,text) to authenticated;
