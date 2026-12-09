create or replace function public.ebook_seller_delete_rejected_book(p_book_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_seller uuid;
  v_cover text;
  v_manuscript text;
  v_status text;
begin
  if v_user is null then raise exception 'Please sign in again.'; end if;

  select id into v_seller
  from public.ebook_seller_profiles
  where user_id = v_user and status = 'active'
  limit 1;
  if v_seller is null then raise exception 'Active seller profile not found.'; end if;

  select status, cover_path, manuscript_path
    into v_status, v_cover, v_manuscript
  from public.ebook_seller_books
  where id = p_book_id and seller_id = v_seller
  for update;

  if not found then raise exception 'Book not found in your seller account.'; end if;
  if v_status <> 'rejected' then raise exception 'Only rejected submissions can be deleted.'; end if;

  if exists(select 1 from public.ebook_seller_ledger where book_id = p_book_id)
     or exists(select 1 from public.ebook_book_entitlements where book_id = p_book_id) then
    raise exception 'This book has linked sales or reader access and cannot be deleted.';
  end if;

  delete from public.ebook_seller_books where id = p_book_id and seller_id = v_seller;
  return jsonb_build_object('deleted', true, 'cover_path', v_cover, 'manuscript_path', v_manuscript);
end;
$$;

revoke all on function public.ebook_seller_delete_rejected_book(text) from public, anon;
grant execute on function public.ebook_seller_delete_rejected_book(text) to authenticated;

drop policy if exists "Seller deletes own rejected book covers" on storage.objects;
create policy "Seller deletes own rejected book covers"
on storage.objects for delete to authenticated
using (bucket_id = 'ebook-seller-covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Seller deletes own rejected book manuscripts" on storage.objects;
create policy "Seller deletes own rejected book manuscripts"
on storage.objects for delete to authenticated
using (bucket_id = 'ebook-seller-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
