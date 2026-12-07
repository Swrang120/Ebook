create or replace function public.ebook_admin_review_seller_book(
  p_book_id text,
  p_status text,
  p_note text default ''
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_changed boolean;
begin
  if not exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and lower(u.email) = 'sboro3235@gmail.com'
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Owner access required';
  end if;

  if p_status not in ('approved','rejected','suspended') then
    raise exception 'Invalid book status';
  end if;

  update public.ebook_seller_books
  set status=p_status,
      review_note=left(coalesce(p_note,''),1000),
      published_at=case when p_status='approved' then now() else published_at end
  where id=p_book_id;

  v_changed:=found;

  if p_status='suspended' and v_changed then
    update public.ebook_book_entitlements
    set status='revoked'
    where book_id=p_book_id and status='active';
  end if;

  return v_changed;
end;
$function$;
