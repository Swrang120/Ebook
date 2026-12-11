create or replace function public.ebook_get_affiliate_summary()
returns jsonb
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.ebook_referral_profiles%rowtype;
  v_balance numeric(12,2);
  v_referrals jsonb;
  v_ledger jsonb;
begin
  if v_user is null then raise exception 'Login required' using errcode='42501'; end if;
  select * into v_profile from public.ebook_referral_profiles where user_id=v_user;
  if not found then raise exception 'Affiliate profile is not ready yet' using errcode='P0002'; end if;

  v_balance := public.ebook_available_tokens(v_user);

  select coalesce(jsonb_agg(jsonb_build_object(
    'name',p.display_name,'joined_at',p.created_at
  ) order by p.created_at desc),'[]'::jsonb)
  into v_referrals
  from public.ebook_referral_profiles p where p.referred_by=v_user;

  select coalesce(jsonb_agg(jsonb_build_object(
    'amount',l.amount,'entry_type',l.entry_type,'reason',l.reason,'created_at',l.created_at
  ) order by l.created_at desc),'[]'::jsonb)
  into v_ledger
  from (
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
