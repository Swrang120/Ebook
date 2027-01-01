-- Replace exposed follow RPCs with RLS-protected follow rows and a private counter trigger.
alter table public.ebook_seller_profiles
  add column if not exists followers_count integer not null default 0;
alter table public.ebook_seller_profiles
  drop constraint if exists ebook_seller_profiles_followers_count_check;
alter table public.ebook_seller_profiles
  add constraint ebook_seller_profiles_followers_count_check check (followers_count >= 0);
grant select (followers_count) on public.ebook_seller_profiles to anon;

drop function if exists public.ebook_seller_follow_summary(uuid);
drop function if exists public.ebook_toggle_seller_follow(uuid);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.ebook_seller_follow_count_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    update public.ebook_seller_profiles set followers_count=followers_count+1 where id=new.seller_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.ebook_seller_profiles set followers_count=greatest(0,followers_count-1) where id=old.seller_id;
    return old;
  end if;
  return null;
end;
$function$;
drop trigger if exists ebook_seller_follow_count_update on public.ebook_seller_follows;
create trigger ebook_seller_follow_count_update
after insert or delete on public.ebook_seller_follows
for each row execute function private.ebook_seller_follow_count_trigger();

drop policy if exists "Users read own seller follows" on public.ebook_seller_follows;
drop policy if exists "Users follow active sellers" on public.ebook_seller_follows;
drop policy if exists "Users unfollow own shops" on public.ebook_seller_follows;
create policy "Users read own seller follows" on public.ebook_seller_follows
for select to authenticated using (follower_user_id=(select auth.uid()));
create policy "Users follow active sellers" on public.ebook_seller_follows
for insert to authenticated with check (
  follower_user_id=(select auth.uid()) and exists (
    select 1 from public.ebook_seller_profiles s
    where s.id=seller_id and s.status='active' and s.user_id<>(select auth.uid())
  )
);
create policy "Users unfollow own shops" on public.ebook_seller_follows
for delete to authenticated using (follower_user_id=(select auth.uid()));
grant select, insert, delete on public.ebook_seller_follows to authenticated;
revoke all on function private.ebook_seller_follow_count_trigger() from public, anon, authenticated;
