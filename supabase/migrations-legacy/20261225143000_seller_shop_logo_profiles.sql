alter table public.ebook_seller_profiles
  add column if not exists shop_logo_id smallint not null default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ebook_seller_profiles_shop_logo_id_check'
      and conrelid = 'public.ebook_seller_profiles'::regclass
  ) then
    alter table public.ebook_seller_profiles
      add constraint ebook_seller_profiles_shop_logo_id_check
      check (shop_logo_id between 1 and 12);
  end if;
end
$$;

create or replace function public.ebook_update_seller_shop_profile(
  p_display_name text,
  p_shop_logo_id integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_changed boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;
  if length(trim(coalesce(p_display_name, ''))) < 2
     or length(trim(p_display_name)) > 80 then
    raise exception 'Shop name must be between 2 and 80 characters';
  end if;
  if p_shop_logo_id is null or p_shop_logo_id < 1 or p_shop_logo_id > 12 then
    raise exception 'Choose one of the 12 available shop logos';
  end if;

  update public.ebook_seller_profiles
     set display_name = trim(p_display_name),
         shop_logo_id = p_shop_logo_id
   where user_id = auth.uid()
     and status = 'active';

  v_changed := found;
  if not v_changed then
    raise exception 'Active seller profile not found';
  end if;
  return true;
end;
$function$;

revoke all on function public.ebook_update_seller_shop_profile(text, integer) from public;
revoke all on function public.ebook_update_seller_shop_profile(text, integer) from anon;
grant execute on function public.ebook_update_seller_shop_profile(text, integer) to authenticated;
