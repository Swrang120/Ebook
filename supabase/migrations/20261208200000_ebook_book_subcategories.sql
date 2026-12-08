-- Store the selected child category separately from the main book category.
alter table public.ebook_seller_books
 add column if not exists subcategory text;
do $$
begin
 if not exists(select 1 from pg_constraint where conname='ebook_seller_books_subcategory_check') then
  alter table public.ebook_seller_books
   add constraint ebook_seller_books_subcategory_check
   check (subcategory is null or length(subcategory) between 2 and 60);
 end if;
end $$;
