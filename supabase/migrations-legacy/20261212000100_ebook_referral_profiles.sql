-- EBOOK LEARN: referral IDs, immutable attribution, and closed-loop earning-token credits.
create table if not exists public.ebook_referral_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text not null unique,
  display_name text not null,
  referred_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint ebook_referral_code_format check (referral_code ~ '^EB[0-9]{3}S[0-9]{3}$'),
  constraint ebook_referral_no_self_referral check (referred_by is null or referred_by <> user_id)
);
create index if not exists ebook_referral_profiles_referred_by_idx on public.ebook_referral_profiles(referred_by);
alter table public.ebook_referral_profiles enable row level security;
drop policy if exists "Users can read own referral profile" on public.ebook_referral_profiles;
create policy "Users can read own referral profile" on public.ebook_referral_profiles
  for select to authenticated using (auth.uid() = user_id);

create or replace function public.ebook_create_referral_profile()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_code text;
begin
  if exists(select 1 from public.ebook_referral_profiles where user_id=new.id) then return new; end if;
  loop
    v_code := 'EB' || lpad(floor(random()*1000)::int::text,3,'0') ||
              'S' || lpad(floor(random()*1000)::int::text,3,'0');
    begin
      insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
      values(new.id,v_code,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),'Reader'));
      exit;
    exception when unique_violation then
      if exists(select 1 from public.ebook_referral_profiles where user_id=new.id) then exit; end if;
    end;
  end loop;
  return new;
end;
$$;
drop trigger if exists ebook_auth_user_referral_profile on auth.users;
create trigger ebook_auth_user_referral_profile after insert on auth.users
for each row execute function public.ebook_create_referral_profile();

do $$
declare u record; v_code text;
begin
  for u in select id, raw_user_meta_data from auth.users
           where not exists(select 1 from public.ebook_referral_profiles p where p.user_id=auth.users.id)
  loop
    loop
      v_code := 'EB' || lpad(floor(random()*1000)::int::text,3,'0') ||
                'S' || lpad(floor(random()*1000)::int::text,3,'0');
      begin
        insert into public.ebook_referral_profiles(user_id,referral_code,display_name)
        values(u.id,v_code,coalesce(nullif(u.raw_user_meta_data->>'full_name',''),'Reader'));
        exit;
      exception when unique_violation then null;
      end;
    end loop;
  end loop;
end;
$$;

-- Attribution is one-time: an existing referrer cannot be replaced.
create or replace function public.ebook_keep_referral_attribution_immutable()
returns trigger language plpgsql set search_path=public
as $$
begin
  if old.referred_by is not null and new.referred_by is distinct from old.referred_by then
    raise exception 'Referral attribution is permanent and cannot be changed' using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger if exists ebook_referral_attribution_immutable on public.ebook_referral_profiles;
create trigger ebook_referral_attribution_immutable before update of referred_by on public.ebook_referral_profiles
for each row execute function public.ebook_keep_referral_attribution_immutable();

alter table public.ebook_signup_verifications
  add column if not exists referral_code text;

create table if not exists public.ebook_earning_token_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  entry_type text not null check (entry_type in ('credit','debit')),
  reason text not null,
  source_payment_id uuid unique references public.ebook_payments(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ebook_earning_token_ledger_user_created_idx
  on public.ebook_earning_token_ledger(user_id,created_at desc);
alter table public.ebook_earning_token_ledger enable row level security;
drop policy if exists "Users can read own earning token history" on public.ebook_earning_token_ledger;
create policy "Users can read own earning token history" on public.ebook_earning_token_ledger
  for select to authenticated using (auth.uid() = user_id);

create or replace function public.ebook_credit_referrer_on_verified_payment()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_referrer uuid; v_reward numeric(12,2);
begin
  if new.status='verified' then
    if tg_op='UPDATE' and old.status='verified' then return new; end if;
    select referred_by into v_referrer
      from public.ebook_referral_profiles where user_id=new.user_id;
    if v_referrer is not null then
      v_reward := round(greatest(coalesce(new.amount,0),0)*0.10,2);
      if v_reward > 0 then
        insert into public.ebook_earning_token_ledger
          (user_id,amount,entry_type,reason,source_payment_id)
        values
          (v_referrer,v_reward,'credit','10% referral reward on verified cash payment',new.id)
        on conflict (source_payment_id) do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists ebook_referral_reward_after_payment_verified on public.ebook_payments;
create trigger ebook_referral_reward_after_payment_verified
after insert or update of status on public.ebook_payments
for each row execute function public.ebook_credit_referrer_on_verified_payment();

create or replace function public.ebook_get_affiliate_summary()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_user uuid := auth.uid(); v_profile public.ebook_referral_profiles%rowtype;
        v_balance numeric(12,2); v_referrals jsonb; v_ledger jsonb;
begin
  if v_user is null then raise exception 'Login required' using errcode='42501'; end if;
  select * into v_profile from public.ebook_referral_profiles where user_id=v_user;
  if not found then raise exception 'Affiliate profile is not ready yet' using errcode='P0002'; end if;
  select coalesce(sum(case when entry_type='credit' then amount else -amount end),0)
    into v_balance from public.ebook_earning_token_ledger where user_id=v_user;
  select coalesce(jsonb_agg(jsonb_build_object(
    'name',p.display_name,'joined_at',p.created_at
  ) order by p.created_at desc),'[]'::jsonb)
    into v_referrals from public.ebook_referral_profiles p where p.referred_by=v_user;
  select coalesce(jsonb_agg(jsonb_build_object(
    'amount',l.amount,'entry_type',l.entry_type,'reason',l.reason,'created_at',l.created_at
  ) order by l.created_at desc),'[]'::jsonb)
    into v_ledger from (
      select * from public.ebook_earning_token_ledger
      where user_id=v_user order by created_at desc limit 50
    ) l;
  return jsonb_build_object(
    'referral_code',v_profile.referral_code,
    'display_name',v_profile.display_name,
    'referral_count',(select count(*) from public.ebook_referral_profiles where referred_by=v_user),
    'token_balance',v_balance,
    'referrals',v_referrals,
    'ledger',v_ledger
  );
end;
$$;
revoke all on function public.ebook_get_affiliate_summary() from public;
grant execute on function public.ebook_get_affiliate_summary() to authenticated;
