
create or replace function public.ebook_seller_audience_summary()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_seller_id uuid;
  v_followers bigint := 0;
  v_new_followers bigint := 0;
  v_total_likes bigint := 0;
  v_live_books bigint := 0;
  v_books jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select s.id into v_seller_id
  from public.ebook_seller_profiles s
  where s.user_id = auth.uid() and s.status = 'active'
  limit 1;

  if v_seller_id is null then
    raise exception 'Active seller profile not found';
  end if;

  select count(*),
         count(*) filter (where f.created_at >= now() - interval '7 days')
    into v_followers, v_new_followers
  from public.ebook_seller_follows f
  where f.seller_id = v_seller_id;

  select count(*) into v_live_books
  from public.ebook_seller_books b
  where b.seller_id = v_seller_id and b.status in ('approved','sold');

  select coalesce(sum(x.likes),0) into v_total_likes
  from (
    select count(l.id) as likes
    from public.ebook_seller_books b
    left join public.ebook_book_likes l on l.book_id = b.id
    where b.seller_id = v_seller_id
    group by b.id
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'title', q.title,
    'language', q.language,
    'category', q.category,
    'status', q.status,
    'cover_path', q.cover_path,
    'likes', q.likes,
    'sales', q.sales
  ) order by q.created_at desc), '[]'::jsonb)
  into v_books
  from (
    select b.id,b.title,b.language,b.category,b.status,b.cover_path,b.created_at,
      (select count(*) from public.ebook_book_likes l where l.book_id=b.id) as likes,
      (select count(*) from public.ebook_seller_ledger led
       where led.seller_id=v_seller_id and led.book_id=b.id and not led.is_reversed) as sales
    from public.ebook_seller_books b
    where b.seller_id=v_seller_id
  ) q;

  return jsonb_build_object(
    'seller_id',v_seller_id,
    'total_followers',v_followers,
    'new_followers_7d',v_new_followers,
    'total_book_likes',v_total_likes,
    'live_books',v_live_books,
    'books',v_books,
    'generated_at',now()
  );
end;
$function$;

revoke all on function public.ebook_seller_audience_summary() from public, anon;
grant execute on function public.ebook_seller_audience_summary() to authenticated;
