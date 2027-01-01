alter table public.ebook_seller_ledger add column if not exists is_reversed boolean not null default false, add column if not exists reversal_note text not null default '';
create or replace function public.ebook_admin_review_seller_book(p_book_id text,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if (select auth.jwt()->'app_metadata'->>'role')<>'admin' then raise exception 'Admin access required'; end if;
 if p_status not in ('approved','rejected','suspended') then raise exception 'Invalid book status'; end if;
 update public.ebook_seller_books set status=p_status,review_note=left(coalesce(p_note,''),1000),published_at=case when p_status='approved' then now() else published_at end where id=p_book_id;
 if p_status='suspended' then
  update public.ebook_book_entitlements set status='revoked' where book_id=p_book_id and status='active';
  update public.ebook_seller_ledger set is_reversed=true,reversal_note=left(coalesce(p_note,'Admin suspended this book after review.'),1000) where book_id=p_book_id and is_reversed=false;
 end if;
 return found;
end; $$;
revoke all on function public.ebook_admin_review_seller_book(text,text,text) from public,anon;
grant execute on function public.ebook_admin_review_seller_book(text,text,text) to authenticated;