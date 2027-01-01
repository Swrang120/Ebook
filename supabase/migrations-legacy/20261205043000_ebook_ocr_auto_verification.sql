alter table public.ebook_payments
 add column if not exists upi_app text not null default 'UPI',
 add column if not exists receiver_upi_id text not null default '',
 add column if not exists sender_upi_id text,
 add column if not exists ocr_confidence numeric(5,2) not null default 0,
 add column if not exists verification_details jsonb not null default '{}'::jsonb;
alter table public.ebook_payments drop constraint if exists ebook_payments_upi_app_check;
alter table public.ebook_payments add constraint ebook_payments_upi_app_check
 check (upi_app in ('Super Money','PhonePe','Google Pay','BharatPe','UPI'));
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
          review_note='Automatically activated after receipt OCR matched receiver, amount, payer, UTR, date/time and successful status.'
    where id=new.id;
 else
   update public.ebook_payments
      set status='rejected',reviewed_at=now(),
          review_note='Automatic receipt OCR could not match all required fields. Please check the receipt details and submit a clear screenshot again.'
    where id=new.id;
 end if;
 return null;
end; $$;
revoke all on function public.ebook_auto_verify_ocr_payment() from public,anon,authenticated;
drop trigger if exists ebook_auto_verify_ocr_after_insert on public.ebook_payments;
create trigger ebook_auto_verify_ocr_after_insert
 after insert on public.ebook_payments
 for each row execute function public.ebook_auto_verify_ocr_payment();
