revoke all privileges on table public.ebook_seller_books from anon, public;
grant select (
  id, seller_id, title, author_name, category, subcategory, language,
  description, price, cover_path, status, published_at, preview_enabled
) on table public.ebook_seller_books to anon;
