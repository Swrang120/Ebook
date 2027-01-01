
CREATE OR REPLACE FUNCTION public.ebook_is_active_seller(p_seller_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.ebook_seller_profiles s
    WHERE s.id = p_seller_id
      AND s.status = 'active'
  );
$function$;

REVOKE EXECUTE ON FUNCTION public.ebook_purge_expired_entitlements() FROM authenticated;

ALTER POLICY "Owner can review ebook payments"
ON public.ebook_payments
USING (
  (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
)
WITH CHECK (
  (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
);

ALTER POLICY "Users and owner can read ebook payments"
ON public.ebook_payments
USING (
  user_id = (SELECT auth.uid())
  OR (
    (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
  )
);

ALTER POLICY "Seller sees own ledger"
ON public.ebook_seller_ledger
USING (
  EXISTS (
    SELECT 1
    FROM public.ebook_seller_profiles s
    WHERE s.id = ebook_seller_ledger.seller_id
      AND s.user_id = (SELECT auth.uid())
  )
  OR (
    (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
  )
);

ALTER POLICY "Seller payout owner read"
ON public.ebook_seller_payout_profiles
USING (
  EXISTS (
    SELECT 1
    FROM public.ebook_seller_profiles s
    WHERE s.id = ebook_seller_payout_profiles.seller_id
      AND s.user_id = (SELECT auth.uid())
  )
  OR (
    (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
  )
);

ALTER POLICY "Seller sees own withdrawals"
ON public.ebook_seller_withdrawals
USING (
  EXISTS (
    SELECT 1
    FROM public.ebook_seller_profiles s
    WHERE s.id = ebook_seller_withdrawals.seller_id
      AND s.user_id = (SELECT auth.uid())
  )
  OR (
    (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    AND (((SELECT auth.jwt()) -> 'app_metadata' ->> 'owner') = 'true')
  )
);
