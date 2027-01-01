alter table public.ebook_seller_books
  add column if not exists copyright_terms_accepted boolean not null default false,
  add column if not exists copyright_terms_version text,
  add column if not exists copyright_terms_accepted_at timestamptz;

alter table public.ebook_seller_books
  drop constraint if exists ebook_lyrics_copyright_terms_required;
alter table public.ebook_seller_books
  add constraint ebook_lyrics_copyright_terms_required
  check (
    category <> 'Lyrics'
    or (
      copyright_terms_accepted = true
      and copyright_terms_version = 'lyrics-seller-v1'
      and copyright_terms_accepted_at is not null
    )
  );

create or replace function public.ebook_finalize_seller_book(p_book_id text, p_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare v_seller uuid; v_ready boolean; v_match text; v_category text; v_terms boolean; v_version text;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 if p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid content fingerprint'; end if;
 select s.id into v_seller from public.ebook_seller_profiles s
 where s.user_id=(select auth.uid()) and s.status='active';
 if v_seller is null then raise exception 'Active Seller ID required'; end if;
 select category,copyright_terms_accepted,copyright_terms_version
 into v_category,v_terms,v_version
 from public.ebook_seller_books
 where id=p_book_id and seller_id=v_seller and status='pending'
 for update;
 if not found then raise exception 'Pending seller book not found'; end if;
 if v_category='Lyrics' and (v_terms is distinct from true or v_version is distinct from 'lyrics-seller-v1') then
   raise exception 'Accept the current Lyrics Seller Terms before submitting.';
 end if;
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
end; $function$;
