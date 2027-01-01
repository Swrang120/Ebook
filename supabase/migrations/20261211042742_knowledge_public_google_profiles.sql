
create table if not exists public.knowledge_public_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Reader' check (char_length(display_name) between 1 and 80),
  avatar_url text,
  show_google_avatar boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint knowledge_google_avatar_host check (
    avatar_url is null or avatar_url ~* '^https://([a-z0-9-]+\.)*googleusercontent\.com/'
  )
);
alter table public.knowledge_public_profiles enable row level security;
revoke all on public.knowledge_public_profiles from public;
grant select on public.knowledge_public_profiles to anon, authenticated;
grant insert, update on public.knowledge_public_profiles to authenticated;
drop policy if exists "Community profiles are publicly readable" on public.knowledge_public_profiles;
create policy "Community profiles are publicly readable"
  on public.knowledge_public_profiles for select to anon, authenticated using (true);
drop policy if exists "Users create their own community profile" on public.knowledge_public_profiles;
create policy "Users create their own community profile"
  on public.knowledge_public_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users update their own community profile" on public.knowledge_public_profiles;
create policy "Users update their own community profile"
  on public.knowledge_public_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
