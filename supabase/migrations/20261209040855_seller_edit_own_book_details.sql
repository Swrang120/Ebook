create or replace function public.ebook_seller_edit_book_details(
  p_book_id text,
  p_title text,
  p_category text,
  p_shop_name text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid;
  v_old_category text;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in required';
  end if;

  if length(trim(coalesce(p_title,''))) < 2 or length(trim(p_title)) > 120 then
    raise exception 'Book title must be between 2 and 120 characters';
  end if;

  if p_category not in ('E-Book','Lyrics','Poetry') then
    raise exception 'Choose a valid book category';
  end if;

  if p_shop_name is not null and (length(trim(p_shop_name)) < 2 or length(trim(p_shop_name)) > 80) then
    raise exception 'Shop name must be between 2 and 80 characters';
  end if;

  select b.seller_id, b.category
    into v_seller_id, v_old_category
    from public.ebook_seller_books b
    join public.ebook_seller_profiles s on s.id = b.seller_id
   where b.id = p_book_id
     and s.user_id = (select auth.uid())
     and s.status = 'active'
     and b.status in ('pending','rejected','approved','paused')
   for update of b;

  if v_seller_id is null then
    raise exception 'Your editable book was not found';
  end if;

  update public.ebook_seller_books
     set title = trim(p_title),
         category = p_category,
         subcategory = case when v_old_category = p_category then subcategory else null end
   where id = p_book_id and seller_id = v_seller_id;

  if p_shop_name is not null then
    update public.ebook_seller_profiles
       set display_name = trim(p_shop_name)
     where id = v_seller_id;
  end if;

  return true;
end;
$$;

revoke all on function public.ebook_seller_edit_book_details(text,text,text,text) from public;
grant execute on function public.ebook_seller_edit_book_details(text,text,text,text) to authenticated;