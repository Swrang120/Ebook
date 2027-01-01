
-- Restrict affiliate and wallet RPCs to signed-in users.
-- Trigger-only SECURITY DEFINER functions must not be callable through PostgREST.
revoke all on function public.ebook_available_tokens(uuid) from public, anon, authenticated;
grant execute on function public.ebook_available_tokens(uuid) to authenticated;

revoke all on function public.ebook_create_token_checkout(
  text,numeric,text,text,timestamptz,text,text,text,boolean,text,text,text,numeric,jsonb
) from public, anon, authenticated;
grant execute on function public.ebook_create_token_checkout(
  text,numeric,text,text,timestamptz,text,text,text,boolean,text,text,text,numeric,jsonb
) to authenticated;

revoke all on function public.ebook_get_affiliate_summary() from public, anon, authenticated;
grant execute on function public.ebook_get_affiliate_summary() to authenticated;

revoke all on function public.ebook_create_referral_profile() from public, anon, authenticated;
revoke all on function public.ebook_credit_referrer_on_verified_payment() from public, anon, authenticated;
revoke all on function public.ebook_settle_token_reservation() from public, anon, authenticated;
