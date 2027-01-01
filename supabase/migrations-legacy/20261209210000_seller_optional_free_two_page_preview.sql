alter table public.ebook_seller_books
  add column if not exists preview_enabled boolean not null default false,
  add column if not exists preview_pages jsonb not null default '[]'::jsonb;

alter table public.ebook_seller_books
  drop constraint if exists ebook_seller_books_preview_pages_check;

alter table public.ebook_seller_books
  add constraint ebook_seller_books_preview_pages_check
  check (
    jsonb_typeof(preview_pages) = 'array'
    and jsonb_array_length(preview_pages) <= 2
    and (preview_enabled = true or jsonb_array_length(preview_pages) = 0)
  );

comment on column public.ebook_seller_books.preview_enabled is 'Seller-selected public preview toggle. Full manuscript remains in private storage.';
comment on column public.ebook_seller_books.preview_pages is 'At most two public text excerpts generated from the beginning of the private TXT manuscript when preview_enabled is true.';
