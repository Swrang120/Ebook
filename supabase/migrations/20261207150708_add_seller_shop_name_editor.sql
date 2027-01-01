
create or replace function public.ebook_update_seller_display_name(p_display_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_changed boolean;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if length(trim(coalesce(p_display_name,''))) < 2 or length(trim(p_display_name)) > 80 then
   raise exception 'Seller name must be between 2 and 80 characters';
 end if;
 update public.ebook_seller_profiles
 set display_name = trim(p_display_name)
 where user_id = auth.uid() and status = 'active';
 v_changed := found;
 if not v_changed then raise exception 'Active seller profile not found'; end if;
 return true;
end;
$$;
revoke all on function public.ebook_update_seller_display_name(text) from public;
grant execute on function public.ebook_update_seller_display_name(text) to authenticated;
