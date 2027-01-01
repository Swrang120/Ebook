-- Temporary OCR-match auto activation for EBOOK LEARN manual UPI.
-- OCR matches activate immediately; unreadable or mismatched receipts remain pending for Admin review.
create or replace function public.ebook_auto_verify_payment_from_ocr(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_payment public.ebook_payments%rowtype;
  v_book public.ebook_seller_books%rowtype;
  v_text text;
  v_key text;
  v_utr text;
  v_payer text;
  v_receiver text;
  v_receiver_upi text;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  select * into v_payment from public.ebook_payments
  where id=p_payment_id and user_id=auth.uid() for update;
  if not found then raise exception 'Payment request not found for this account' using errcode='P0002'; end if;
  if v_payment.status<>'pending' or v_payment.payment_method<>'upi_manual' then
    raise exception 'Only pending manual UPI requests can be auto-verified' using errcode='22023';
  end if;

  v_text:=coalesce(v_payment.ocr_text,'');
  v_key:=regexp_replace(lower(v_text),'[^a-z0-9]','','g');
  v_utr:=regexp_replace(coalesce(v_payment.utr,''),'[^0-9]','','g');
  v_payer:=regexp_replace(lower(coalesce(v_payment.payer_name,'')),'[^a-z0-9]','','g');
  v_receiver:=regexp_replace(lower(coalesce(v_payment.receiver_name,'')),'[^a-z0-9]','','g');
  v_receiver_upi:=regexp_replace(lower(coalesce(v_payment.receiver_upi_id,'')),'[^a-z0-9]','','g');

  if length(v_utr)<>12 or position(v_utr in v_key)=0 then
    raise exception 'OCR did not confirm the exact 12-digit UTR' using errcode='22023';
  end if;
  if coalesce(v_payment.ocr_match,false) is not true
     or coalesce(v_payment.ocr_confidence,0)<40
     or coalesce((v_payment.verification_details->>'receiver')::boolean,false) is not true
     or coalesce((v_payment.verification_details->>'amount')::boolean,false) is not true
     or coalesce((v_payment.verification_details->>'utr')::boolean,false) is not true
     or coalesce((v_payment.verification_details->>'payer')::boolean,false) is not true
     or coalesce((v_payment.verification_details->>'date')::boolean,false) is not true
     or coalesce((v_payment.verification_details->>'success')::boolean,false) is not true then
    raise exception 'Receipt fields are incomplete or do not match; keep this request pending for Admin review' using errcode='22023';
  end if;
  if v_payer='' or position(v_payer in v_key)=0 then raise exception 'Payer name was not confirmed by OCR' using errcode='22023'; end if;
  if not ((v_receiver<>'' and position(v_receiver in v_key)>0) or (v_receiver_upi<>'' and position(v_receiver_upi in v_key)>0)) then
    raise exception 'Receiver name or UPI ID was not confirmed by OCR' using errcode='22023';
  end if;
  if v_text !~* '(transaction|payment)[[:space:]]*(successful|success|completed)|(paid)[[:space:]]*successfully' then
    raise exception 'Receipt does not show a successful or completed payment status' using errcode='22023';
  end if;

  select * into v_book from public.ebook_seller_books where id=v_payment.book_id for share;
  if found then
    if v_book.status<>'approved' then raise exception 'This seller book is not currently published' using errcode='22023'; end if;
    if round(v_payment.amount,2)<>round(v_book.price,2) then raise exception 'Payment amount does not match the published book price' using errcode='22023'; end if;
  end if;
  if exists(select 1 from public.ebook_payments p where p.utr=v_payment.utr and p.id<>v_payment.id and p.status='verified') then
    raise exception 'This UTR has already been used by another verified payment' using errcode='23505';
  end if;

  update public.ebook_payments
  set status='verified',reviewed_at=now(),
      review_note='Auto-activated: OCR matched receiver, amount, payer, 12-digit UTR, payment date and successful/completed status. Temporary OCR-based mode.'
  where id=p_payment_id returning * into v_payment;
  return jsonb_build_object('id',v_payment.id,'status',v_payment.status,'verified_at',v_payment.reviewed_at,'method','ocr_match');
end;
$function$;
revoke all on function public.ebook_auto_verify_payment_from_ocr(uuid) from public,anon;
grant execute on function public.ebook_auto_verify_payment_from_ocr(uuid) to authenticated;
