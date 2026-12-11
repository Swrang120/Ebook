-- EBOOK LEARN referral identity and immutable signup attribution
create table if not exists public.ebook_referral_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 referral_code text not null unique,
 display_name text not null,
 referred_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 constraint ebook_referral_code_format check (referral_code ~ '^[A-Z0-9]{6,24}$'),
 constraint ebook_referral_no_self_referral check (referred_by is null or referred_by <> user_id)
);
create index if not exists ebook_referral_profiles_referred_by_idx on public.ebook_referral_profiles(referred_by);
alter table public.ebook_referral_profiles enable row level security;
drop policy if exists "Users can read own referral profile" on public.ebook_referral_profiles;
create policy "Users can read own referral profile" on public.ebook_referral_profiles for select to authenticated using (auth.uid() = user_id);
create or replace function public.ebook_create_referral_profile()
returns trigger language plpgsql security definer set search_path=public
as $$
declare code text;
begin
 code := 'EL' || upper(substr(replace(new.id::text,'-',''),1,10));
 insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
 values(new.id,code,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'Reader'))
 on conflict (user_id) do nothing;
 return new;
end;
$$;
drop trigger if exists ebook_auth_user_referral_profile on auth.users;
create trigger ebook_auth_user_referral_profile after insert on auth.users for each row execute function public.ebook_create_referral_profile();
insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
select u.id,'EL'||upper(substr(replace(u.id::text,'-',''),1,10)),coalesce(nullif(u.raw_user_meta_data->>'full_name',''),'Reader') from auth.users u
on conflict (user_id) do nothing;

-- Keep the verified referral code with the one-time signup ticket.
alter table public.ebook_signup_verifications add column if not exists referral_code text;
