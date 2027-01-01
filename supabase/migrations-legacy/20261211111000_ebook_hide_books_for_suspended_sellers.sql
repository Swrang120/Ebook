drop policy if exists "Approved seller books public read" on public.ebook_seller_books;
create policy "Approved seller books public read" on public.ebook_seller_books
for select to anon, authenticated
using (
 (status='approved' and exists (
   select 1 from public.ebook_seller_profiles s
   where s.id=ebook_seller_books.seller_id and s.status='active'
 ))
 or exists (
   select 1 from public.ebook_seller_profiles s
   where s.id=ebook_seller_books.seller_id and s.user_id=(select auth.uid())
 )
 or public.ebook_is_owner()
);
