create or replace function public.ebook_admin_set_seller_status(
 p_seller_id uuid,
 p_status text
) returns boolean
language plpgsql
security definer
set search_path=''
as $function$
declare v_changed boolean;
begin
 if not public.ebook_is_owner() then
  raise exception 'Verified owner authorization required';
 end if;
 if p_status not in ('active','suspended') then
  raise exception 'Invalid seller status';
 end if;
 update public.ebook_seller_profiles
 set status=p_status
 where id=p_seller_id
   and status is distinct from p_status;
 v_changed:=found;
 return v_changed;
end;
$function$;
revoke all on function public.ebook_admin_set_seller_status(uuid,text) from public,anon;
grant execute on function public.ebook_admin_set_seller_status(uuid,text) to authenticated;
