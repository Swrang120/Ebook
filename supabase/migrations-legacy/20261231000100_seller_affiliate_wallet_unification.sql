-- Route future 10% referral rewards for active sellers into the seller wallet.
create table if not exists public.ebook_seller_affiliate_earnings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.ebook_seller_profiles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_payment_id uuid not null unique references public.ebook_payments(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists ebook_seller_affiliate_earnings_seller_created_idx
  on public.ebook_seller_affiliate_earnings(seller_id,created_at desc);
alter table public.ebook_seller_affiliate_earnings enable row level security;
drop policy if exists "Seller reads own affiliate earnings" on public.ebook_seller_affiliate_earnings;
create policy "Seller reads own affiliate earnings" on public.ebook_seller_affiliate_earnings
  for select to authenticated
  using (exists (
    select 1 from public.ebook_seller_profiles s
    where s.id=ebook_seller_affiliate_earnings.seller_id
      and s.user_id=(select auth.uid())
  ));
revoke all on public.ebook_seller_affiliate_earnings from anon, authenticated;
grant select on public.ebook_seller_affiliate_earnings to authenticated;

create or replace function public.ebook_credit_referrer_on_verified_payment()
returns trigger language plpgsql security definer set search_path=public
as $$
declare
  v_referrer uuid;
  v_reward numeric(12,2);
  v_seller_id uuid;
begin
  if new.status='verified' then
    if tg_op='UPDATE' and old.status='verified' then return new; end if;
    select referred_by into v_referrer
      from public.ebook_referral_profiles where user_id=new.user_id;
    if v_referrer is not null then
      v_reward := round(greatest(coalesce(new.amount,0),0)*0.10,2);
      if v_reward > 0 then
        select id into v_seller_id
          from public.ebook_seller_profiles
          where user_id=v_referrer and status='active'
          limit 1;
        if v_seller_id is not null then
          insert into public.ebook_seller_affiliate_earnings
            (seller_id,user_id,source_payment_id,amount)
          values (v_seller_id,v_referrer,new.id,v_reward)
          on conflict (source_payment_id) do nothing;
        else
          insert into public.ebook_earning_token_ledger
            (user_id,amount,entry_type,reason,source_payment_id)
          values
            (v_referrer,v_reward,'credit','10% referral reward on verified cash payment',new.id)
          on conflict (source_payment_id) do nothing;
        end if;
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
