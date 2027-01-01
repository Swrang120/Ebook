-- Keep the contact detector callable by submitters (it reads only its text argument),
-- and make a sold lyric listing immutable so it cannot be reopened accidentally.
grant execute on function public.ebook_lyrics_contains_contact(text) to anon, authenticated;

create or replace function public.ebook_prevent_sold_lyrics_reopen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.category = 'Lyrics' and old.status = 'sold' then
    if new.status is distinct from old.status
       or new.category is distinct from old.category
       or new.seller_id is distinct from old.seller_id
       or new.title is distinct from old.title
       or new.author_name is distinct from old.author_name
       or new.description is distinct from old.description
       or new.price is distinct from old.price
       or new.language is distinct from old.language
       or new.subcategory is distinct from old.subcategory
       or new.cover_path is distinct from old.cover_path
       or new.manuscript_path is distinct from old.manuscript_path then
      raise exception 'Sold lyrics are locked and cannot be edited or republished.'
        using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists ebook_prevent_sold_lyrics_reopen on public.ebook_seller_books;
create trigger ebook_prevent_sold_lyrics_reopen
before update on public.ebook_seller_books
for each row
execute function public.ebook_prevent_sold_lyrics_reopen();

revoke execute on function public.ebook_prevent_sold_lyrics_reopen() from public, anon, authenticated;
