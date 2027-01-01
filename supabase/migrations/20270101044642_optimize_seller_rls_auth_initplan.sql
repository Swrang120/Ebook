
ALTER POLICY "Readers can like published books"
ON public.ebook_book_likes
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.ebook_seller_books b
    WHERE b.id = ebook_book_likes.book_id
      AND b.status = 'approved'
  )
);

ALTER POLICY "Readers can remove own likes"
ON public.ebook_book_likes
USING (user_id = (SELECT auth.uid()));

ALTER POLICY "Users can read own earning token history"
ON public.ebook_earning_token_ledger
USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own referral profile"
ON public.ebook_referral_profiles
USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Seller applications owner submit"
ON public.ebook_seller_applications
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND application_status = 'pending'
  AND payment_status = 'pending'
  AND seller_profile_id IS NULL
);

ALTER POLICY "Seller applications owner/submitter read"
ON public.ebook_seller_applications
USING (
  user_id = (SELECT auth.uid())
  OR public.ebook_is_owner()
);

ALTER POLICY "Seller profile owner read"
ON public.ebook_seller_profiles
USING (
  user_id = (SELECT auth.uid())
  OR public.ebook_is_owner()
);
