
-- Public storefront access is limited to active sellers and non-sensitive columns.
drop policy if exists "Active seller storefront public read" on public.ebook_seller_profiles;
create policy "Active seller storefront public read"
on public.ebook_seller_profiles
for select
to anon, authenticated
using (status = 'active');

revoke select on public.ebook_seller_profiles from anon;
grant select (id, seller_code, display_name, shop_logo_id, status, created_at)
on public.ebook_seller_profiles to anon;

-- Private follow records: follower identities are never exposed through direct table reads.
create table if not exists public.ebook_seller_follows (
  seller_id uuid not null references public.ebook_seller_profiles(id) on delete cascade,
  follower_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (seller_id, follower_user_id),
  constraint ebook_seller_follows_not_self check (seller_id is not null)
);
alter table public.ebook_seller_follows enable row level security;
revoke all on public.ebook_seller_follows from anon, authenticated;

create or replace function public.ebook_seller_follow_summary(p_seller_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count bigint;
  v_following boolean := false;
begin
  if p_seller_id is null or not exists (
    select 1 from public.ebook_seller_profiles s
    where s.id = p_seller_id and s.status = 'active'
  ) then
    raise exception 'Active seller not found';
  end if;
  select count(*) into v_count
  from public.ebook_seller_follows f where f.seller_id = p_seller_id;
  if auth.uid() is not null then
    select exists(
      select 1 from public.ebook_seller_follows f
      where f.seller_id = p_seller_id and f.follower_user_id = auth.uid()
    ) into v_following;
  end if;
  return jsonb_build_object('followers',v_count,'following',v_following);
end;
$function$;

create or replace function public.ebook_toggle_seller_follow(p_seller_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_following boolean;
  v_count bigint;
begin
  if v_user is null then raise exception 'Please sign in to follow a shop'; end if;
  if p_seller_id is null or not exists (
    select 1 from public.ebook_seller_profiles s
    where s.id = p_seller_id and s.status = 'active'
  ) then
    raise exception 'Active seller not found';
  end if;
  if exists (
    select 1 from public.ebook_seller_profiles s
    where s.id = p_seller_id and s.user_id = v_user
  ) then
    raise exception 'You cannot follow your own shop';
  end if;
  if exists (
    select 1 from public.ebook_seller_follows f
    where f.seller_id = p_seller_id and f.follower_user_id = v_user
  ) then
    delete from public.ebook_seller_follows
    where seller_id = p_seller_id and follower_user_id = v_user;
    v_following := false;
  else
    insert into public.ebook_seller_follows(seller_id,follower_user_id)
    values(p_seller_id,v_user) on conflict do nothing;
    v_following := true;
  end if;
  select count(*) into v_count
  from public.ebook_seller_follows f where f.seller_id = p_seller_id;
  return jsonb_build_object('followers',v_count,'following',v_following);
end;
$function$;

revoke all on function public.ebook_seller_follow_summary(uuid) from public;
revoke all on function public.ebook_seller_follow_summary(uuid) from anon;
grant execute on function public.ebook_seller_follow_summary(uuid) to anon, authenticated;
revoke all on function public.ebook_toggle_seller_follow(uuid) from public;
revoke all on function public.ebook_toggle_seller_follow(uuid) from anon;
grant execute on function public.ebook_toggle_seller_follow(uuid) to authenticated;
