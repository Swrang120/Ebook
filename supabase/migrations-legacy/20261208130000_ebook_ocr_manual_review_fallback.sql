-- OCR uncertainty must never reject a buyer's payment automatically.
-- Unmatched receipts remain pending for an authorised manual review.
create or replace function public.ebook_auto_verify_ocr_payment()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 k text;
 utr_k text;
 receiver_k text;
 receiver_upi_k text;
 amount_k text;
 amount_whole_k text;
begin
 k:=regexp_replace(lower(coalesce(new.ocr_text,'')),'[^a-z0-9]','','g');
 utr_k:=regexp_replace(lower(coalesce(new.utr,'')),'[^a-z0-9]','','g');
 receiver_k:=regexp_replace(lower(coalesce(new.receiver_name,'')),'[^a-z0-9]','','g');
 receiver_upi_k:=regexp_replace(lower(coalesce(new.receiver_upi_id,'')),'[^a-z0-9]','','g');
 amount_k:=regexp_replace(to_char(new.amount,'FM999999990.00'),'[^0-9]','','g');
 amount_whole_k:=regexp_replace(to_char(trunc(new.amount),'FM999999990'),'[^0-9]','','g');
 if new.ocr_match
    and new.ocr_confidence>=40
    and length(utr_k)>=8 and position(utr_k in k)>0
    and ((length(receiver_k)>=8 and position(receiver_k in k)>0)
         or (length(receiver_upi_k)>=8 and position(receiver_upi_k in k)>0))
    and (position(amount_k in k)>0 or position(amount_whole_k in k)>0)
    and new.verification_details->>'amount'='true'
    and new.verification_details->>'payer'='true'
    and new.verification_details->>'date'='true'
    and new.verification_details->>'success'='true'
 then
   update public.ebook_payments
      set status='verified',reviewed_at=now(),
          review_note='Automatically verified: OCR matched the receipt fields.'
    where id=new.id;
 else
   update public.ebook_payments
      set status='pending',reviewed_at=null,
          review_note='OCR could not confidently match every field. Awaiting manual review; OCR failure does not mean payment failed.'
    where id=new.id;
 end if;
 return null;
end; $$;
revoke all on function public.ebook_auto_verify_ocr_payment() from public,anon,authenticated;
