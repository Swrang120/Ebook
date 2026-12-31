-- Affiliate commission redemption and real referral-link click tracking.
create or replace function public.ebook_available_tokens(p_user_id uuid)
returns numeric language sql stable security definer set search_path=''
as $$
 select greatest(
  coalesce((select sum(case when l.entry_type='credit' then l.amount else -l.amount end)
    from public.ebook_earning_token_ledger l where l.user_id=p_user_id),0)
  + coalesce((select sum(a.amount) from public.ebook_seller_affiliate_earnings a
    join public.ebook_seller_profiles s on s.id=a.seller_id
    where a.user_id=p_user_id and s.status='active'),0)
  - coalesce((select sum(r.amount) from public.ebook_token_reservations r
    where r.user_id=p_user_id and r.state='reserved'),0),0
 )::numeric(12,2);
$$;
revoke all on function public.ebook_available_tokens(uuid) from public,anon,authenticated;
grant execute on function public.ebook_available_tokens(uuid) to authenticated;

create table if not exists public.ebook_affiliate_clicks(
 id uuid primary key default gen_random_uuid(),
 referrer_user_id uuid not null references auth.users(id) on delete cascade,
 visitor_key text not null check(length(visitor_key) between 16 and 80),
 created_at timestamptz not null default now(),
 unique(referrer_user_id,visitor_key)
);
create index if not exists ebook_affiliate_clicks_referrer_created_idx
 on public.ebook_affiliate_clicks(referrer_user_id,created_at desc);
alter table public.ebook_affiliate_clicks enable row level security;
revoke all on public.ebook_affiliate_clicks from anon,authenticated;

create or replace function public.ebook_track_affiliate_click(p_referral_code text,p_visitor_key text)
returns boolean language plpgsql security definer set search_path=public
as $$
declare v_referrer uuid;
begin
 if coalesce(length(p_visitor_key),0)<16 or length(p_visitor_key)>80 then
  raise exception 'Invalid visitor key' using errcode='22023';
 end if;
 select user_id into v_referrer from public.ebook_referral_profiles
  where referral_code=upper(trim(coalesce(p_referral_code,'')));
 if v_referrer is null then return false; end if;
 insert into public.ebook_affiliate_clicks(referrer_user_id,visitor_key)
  values(v_referrer,p_visitor_key) on conflict(referrer_user_id,visitor_key) do nothing;
 return true;
end;
$$;
revoke all on function public.ebook_track_affiliate_click(text,text) from public;
grant execute on function public.ebook_track_affiliate_click(text,text) to anon,authenticated;

create or replace function public.ebook_get_affiliate_summary()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_user uuid:=auth.uid(); v_profile public.ebook_referral_profiles%rowtype;
 v_balance numeric(12,2); v_referrals jsonb; v_ledger jsonb;
begin
 if v_user is null then raise exception 'Login required' using errcode='42501'; end if;
 select * into v_profile from public.ebook_referral_profiles where user_id=v_user;
 if not found then raise exception 'Affiliate profile is not ready yet' using errcode='P0002'; end if;
 v_balance:=public.ebook_available_tokens(v_user);
 select coalesce(jsonb_agg(jsonb_build_object('name',p.display_name,'joined_at',p.created_at)
  order by p.created_at desc),'[]'::jsonb) into v_referrals
  from public.ebook_referral_profiles p where p.referred_by=v_user;
 select coalesce(jsonb_agg(jsonb_build_object('amount',l.amount,'entry_type',l.entry_type,
  'reason',l.reason,'created_at',l.created_at) order by l.created_at desc),'[]'::jsonb)
  into v_ledger from (select * from public.ebook_earning_token_ledger where user_id=v_user
  order by created_at desc limit 50) l;
 return jsonb_build_object('referral_code',v_profile.referral_code,
  'display_name',v_profile.display_name,
  'referral_count',(select count(*) from public.ebook_referral_profiles where referred_by=v_user),
  'click_count',(select count(*) from public.ebook_affiliate_clicks where referrer_user_id=v_user),
  'token_balance',v_balance,'referrals',v_referrals,'ledger',v_ledger);
end;
$$;
revoke all on function public.ebook_get_affiliate_summary() from public,anon,authenticated;
grant execute on function public.ebook_get_affiliate_summary() to authenticated;
