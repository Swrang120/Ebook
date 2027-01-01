create or replace function public.ebook_is_active_seller(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.ebook_seller_profiles s
    where s.id = p_seller_id
      and s.status = 'active'
  );
$$;

revoke all on function public.ebook_is_active_seller(uuid) from public;
grant execute on function public.ebook_is_active_seller(uuid) to anon, authenticated;

drop policy if exists "Approved seller books public read" on public.ebook_seller_books;
create policy "Approved seller books public read"
on public.ebook_seller_books
for select
to anon, authenticated
using (
  (
    status = any (array['approved'::text, 'sold'::text])
    and public.ebook_is_active_seller(seller_id)
  )
  or exists (
    select 1
    from public.ebook_seller_profiles s
    where s.id = ebook_seller_books.seller_id
      and s.user_id = (select auth.uid())
  )
  or public.ebook_is_owner()
);