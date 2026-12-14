-- Extend seller manuscript formats without changing existing TXT records.
alter table public.ebook_seller_books
 drop constraint if exists ebook_seller_books_manuscript_type_check;
alter table public.ebook_seller_books
 add constraint ebook_seller_books_manuscript_type_check
 check (manuscript_type in ('txt','pdf','epub'));
update storage.buckets
 set allowed_mime_types = array['text/plain','application/pdf','application/epub+zip']
 where id = 'ebook-seller-files';
