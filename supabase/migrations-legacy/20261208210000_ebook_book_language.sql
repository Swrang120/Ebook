-- Save the language selected by sellers for each submitted eBook.
alter table public.ebook_seller_books add column if not exists language text;
do $$
begin
 if not exists(select 1 from pg_constraint where conname='ebook_seller_books_language_check') then
  alter table public.ebook_seller_books add constraint ebook_seller_books_language_check
  check (language is null or length(language) between 2 and 40);
 end if;
end $$;
