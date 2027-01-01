
ALTER TABLE public.ebook_payments
  DROP CONSTRAINT IF EXISTS ebook_payments_payment_method_check,
  ADD CONSTRAINT ebook_payments_payment_method_check
    CHECK (payment_method = ANY (ARRAY['upi_manual'::text, 'international_qr'::text, 'razorpay'::text, 'token_wallet'::text]));

ALTER TABLE public.ebook_payments
  DROP CONSTRAINT IF EXISTS ebook_payments_upi_app_check,
  ADD CONSTRAINT ebook_payments_upi_app_check
    CHECK (upi_app = ANY (ARRAY['Super Money'::text, 'PhonePe'::text, 'Google Pay'::text, 'BharatPe'::text, 'UPI'::text, 'USD'::text, 'EUR'::text, 'CRYPTO'::text]));

DROP POLICY IF EXISTS "Users can insert pending manual payments" ON public.ebook_payments;
CREATE POLICY "Users can insert pending manual payments"
ON public.ebook_payments
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND status = 'pending'
  AND payment_method IN ('upi_manual', 'international_qr')
  AND token_amount = 0
  AND cash_amount = amount
);
GRANT SELECT ON public.ebook_payments TO authenticated;

CREATE OR REPLACE FUNCTION public.ebook_attach_seller_to_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
declare
  v_book public.ebook_seller_books%rowtype;
  v_platform_price numeric(12,2);
begin
  if new.payment_method = 'token_wallet' then
    if new.cash_amount <> 0 or new.token_amount <> new.amount then
      raise exception 'Invalid token-only checkout amounts' using errcode='22023';
    end if;
  elsif new.payment_method in ('upi_manual','international_qr') then
    if new.token_amount <> 0 or new.cash_amount <> new.amount or new.cash_amount <= 0 then
      raise exception 'Invalid manual payment checkout amounts' using errcode='22023';
    end if;
  else
    raise exception 'Unsupported payment method' using errcode='22023';
  end if;

  select * into v_book from public.ebook_seller_books
   where id=new.book_id and status='approved' for share;
  if found then
    if round(new.amount,2)<>round(v_book.price,2) then
      raise exception 'Order total does not match the current seller book price' using errcode='22023';
    end if;
    new.seller_id:=v_book.seller_id;
  else
    select price into v_platform_price from public.ebook_platform_books
     where book_id=new.book_id and active=true for share;
    if v_platform_price is null or round(new.amount,2)<>round(v_platform_price,2) then
      raise exception 'Book is not available or its price has changed' using errcode='22023';
    end if;
    new.seller_id:=null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.ebook_admin_review_payment(
  p_payment_id uuid,
  p_decision text,
  p_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
declare
  v_payment public.ebook_payments%rowtype;
  v_book public.ebook_seller_books%rowtype;
  v_platform_price numeric(12,2);
  v_decision text := lower(trim(coalesce(p_decision,'')));
  v_note text := left(trim(coalesce(p_note,'')),500);
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Not authorized to review buyer payments' using errcode='42501';
  end if;
  if v_decision not in ('verified','rejected') then
    raise exception 'Decision must be verified or rejected' using errcode='22023';
  end if;

  select * into v_payment from public.ebook_payments where id=p_payment_id for update;
  if not found then raise exception 'Payment request not found' using errcode='P0002'; end if;
  if v_payment.status <> 'pending' then
    raise exception 'Only pending payment requests can be reviewed' using errcode='22023';
  end if;

  if v_decision='verified' then
    if v_payment.payment_method = 'international_qr' then
      if v_payment.cash_amount <= 0
         or v_payment.token_amount <> 0
         or round(v_payment.amount,2) <> round(v_payment.cash_amount,2)
         or length(trim(coalesce(v_payment.utr,''))) < 6
         or length(trim(coalesce(v_payment.utr,''))) > 120 then
        raise exception 'International request is missing a valid reference ID or order amount' using errcode='22023';
      end if;
    elsif v_payment.payment_method = 'upi_manual' then
      if v_payment.cash_amount <= 0
         or length(regexp_replace(coalesce(v_payment.utr,''),'[^0-9]','','g')) <> 12
         or coalesce(trim(v_payment.screenshot_path),'') = '' then
        raise exception 'This request does not contain the required manual UPI receipt details' using errcode='22023';
      end if;
    else
      raise exception 'This payment method cannot be manually approved here' using errcode='22023';
    end if;

    select * into v_book from public.ebook_seller_books where id=v_payment.book_id for share;
    if found then
      if v_book.status <> 'approved' then
        raise exception 'This seller book is not currently approved for sale' using errcode='22023';
      end if;
      if round(v_payment.amount,2) <> round(v_book.price,2) then
        raise exception 'Order total does not match the current seller book price' using errcode='22023';
      end if;
    else
      select price into v_platform_price from public.ebook_platform_books
       where book_id=v_payment.book_id and active=true for share;
      if v_platform_price is null or round(v_payment.amount,2) <> round(v_platform_price,2) then
        raise exception 'Order total does not match the current platform book price' using errcode='22023';
      end if;
    end if;

    if v_payment.token_amount > 0 and not exists(
      select 1 from public.ebook_token_reservations r
       where r.payment_id=v_payment.id and r.state='reserved'
         and r.amount=v_payment.token_amount
    ) then
      raise exception 'Reserved Earning Tokens could not be confirmed' using errcode='22023';
    end if;

    if exists(select 1 from public.ebook_payments p
      where p.utr=v_payment.utr and p.id<>v_payment.id and p.status='verified') then
      raise exception 'This Reference ID has already been used by another verified payment' using errcode='23505';
    end if;
    update public.ebook_payments set status='verified',reviewed_at=now(),
      review_note=coalesce(nullif(v_note,''),'Approved by owner after manual payment review.')
     where id=p_payment_id returning * into v_payment;
  else
    update public.ebook_payments set status='rejected',reviewed_at=now(),
      review_note=coalesce(nullif(v_note,''),'Rejected by owner after manual review.')
     where id=p_payment_id returning * into v_payment;
  end if;

  return jsonb_build_object('id',v_payment.id,'status',v_payment.status,'reviewed_at',v_payment.reviewed_at);
end;
$function$;

DO $publication$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
        WHERE pubname='supabase_realtime'
          AND schemaname='public'
          AND tablename='ebook_payments'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ebook_payments;
  END IF;
END
$publication$;
