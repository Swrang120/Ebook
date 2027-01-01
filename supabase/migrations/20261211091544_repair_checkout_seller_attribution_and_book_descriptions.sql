
CREATE OR REPLACE FUNCTION public.ebook_attach_seller_to_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_book public.ebook_seller_books%rowtype;
BEGIN
  IF NEW.payment_method <> 'upi_manual' THEN
    RETURN NEW;
  END IF;

  SELECT *
    INTO v_book
    FROM public.ebook_seller_books
   WHERE id = NEW.book_id
     AND status = 'approved'
   FOR SHARE;

  IF FOUND THEN
    IF round(NEW.amount, 2) <> round(v_book.price, 2) THEN
      RAISE EXCEPTION 'Payment amount does not match the published book price'
        USING errcode = '22023';
    END IF;
    NEW.seller_id := v_book.seller_id;
  ELSE
    -- Built-in platform catalogue items have no seller-book row.
    -- Do not invent a seller ledger owner for a platform-owned item.
    NEW.seller_id := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS ebook_attach_seller_to_payment ON public.ebook_payments;
CREATE TRIGGER ebook_attach_seller_to_payment
BEFORE INSERT ON public.ebook_payments
FOR EACH ROW
EXECUTE FUNCTION public.ebook_attach_seller_to_payment();

-- Backfill the seller identity for any still-pending seller-book requests.
UPDATE public.ebook_payments p
   SET seller_id = b.seller_id
  FROM public.ebook_seller_books b
 WHERE p.book_id = b.id
   AND b.status = 'approved'
   AND p.status = 'pending'
   AND p.seller_id IS NULL;

CREATE OR REPLACE FUNCTION public.ebook_seller_edit_book_details(
  p_book_id text,
  p_title text,
  p_category text,
  p_shop_name text,
  p_description text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_seller_id uuid;
  v_old_category text;
  v_description text := trim(coalesce(p_description, ''));
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  IF length(trim(coalesce(p_title, ''))) < 2 OR length(trim(p_title)) > 120 THEN
    RAISE EXCEPTION 'Book title must be between 2 and 120 characters';
  END IF;

  IF p_category NOT IN ('E-Book', 'Lyrics', 'Poetry') THEN
    RAISE EXCEPTION 'Choose a valid book category';
  END IF;

  IF length(v_description) > 1200 THEN
    RAISE EXCEPTION 'Book description must be 1200 characters or fewer';
  END IF;

  IF length(trim(coalesce(p_shop_name, ''))) < 2 OR length(trim(p_shop_name)) > 80 THEN
    RAISE EXCEPTION 'Shop name must be between 2 and 80 characters';
  END IF;

  SELECT b.seller_id, b.category
    INTO v_seller_id, v_old_category
    FROM public.ebook_seller_books b
    JOIN public.ebook_seller_profiles s ON s.id = b.seller_id
   WHERE b.id = p_book_id
     AND s.user_id = (SELECT auth.uid())
     AND s.status = 'active'
     AND b.status IN ('pending', 'rejected', 'approved', 'paused')
   FOR UPDATE OF b;

  IF v_seller_id IS NULL THEN
    RAISE EXCEPTION 'Your editable book was not found';
  END IF;

  UPDATE public.ebook_seller_books
     SET title = trim(p_title),
         category = p_category,
         description = v_description,
         subcategory = CASE WHEN v_old_category = p_category THEN subcategory ELSE NULL END
   WHERE id = p_book_id
     AND seller_id = v_seller_id;

  UPDATE public.ebook_seller_profiles
     SET display_name = trim(p_shop_name)
   WHERE id = v_seller_id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.ebook_seller_edit_book_details(text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ebook_seller_edit_book_details(text,text,text,text,text) TO authenticated;
