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
declare code text; digits text;
begin
 if exists(select 1 from public.ebook_referral_profiles where user_id=new.id) then return new; end if;
 loop
   digits := lpad(floor(random()*1000)::int::text,3,'0') || 'S' || lpad(floor(random()*1000)::int::text,3,'0');
   code := 'EB' || digits;
   begin
     insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
     values(new.id,code,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'Reader'));
     exit;
   exception when unique_violation then
     if exists(select 1 from public.ebook_referral_profiles where user_id=new.id) then exit; end if;
   end;
 end loop;
 return new;
end;
$$;
drop trigger if exists ebook_auth_user_referral_profile on auth.users;
create trigger ebook_auth_user_referral_profile after insert on auth.users for each row execute function public.ebook_create_referral_profile();
insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
select u.id,'EB'||lpad(floor(random()*1000)::int::text,3,'0')||'S'||lpad(floor(random()*1000)::int::text,3,'0'),coalesce(nullif(u.raw_user_meta_data->>'full_name',''),'Reader') from auth.users u
on conflict (user_id) do nothing;

-- Keep the verified referral code with the one-time signup ticket.
alter table public.ebook_signup_verifications add column if not exists referral_code text;
