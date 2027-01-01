drop policy if exists "Seller manuscript owner admin buyer read" on storage.objects;
create policy "Seller manuscript owner buyer read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'ebook-seller-files'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.ebook_is_owner()
    or exists (
      select 1
      from public.ebook_book_entitlements e
      where e.user_id = (select auth.uid())
        and e.book_id = (storage.foldername(objects.name))[2]
        and e.status = 'active'
        and e.archived_at is null
        and (e.expires_at is null or e.expires_at > now())
    )
  )
);