-- Persist creator profile fields and identify the verified registration payment route.
alter table public.ebook_seller_applications
  add column if not exists primary_language text not null default 'Multiple',
  add column if not exists country_region text not null default 'India',
  add column if not exists pen_name_bio text not null default '',
  add column if not exists payment_method text not null default 'manual';

create or replace function public.ebook_fulfill_razorpay_order(p_razorpay_order_id text, p_razorpay_payment_id text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_order public.ebook_razorpay_orders%rowtype; v_application jsonb; v_payment_id uuid;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
 if coalesce(trim(p_razorpay_order_id),'')='' or coalesce(trim(p_razorpay_payment_id),'')='' then raise exception 'Payment identifiers are required'; end if;
 select * into v_order from public.ebook_razorpay_orders where razorpay_order_id=p_razorpay_order_id for update;
 if not found then raise exception 'Razorpay order not found'; end if;
 if v_order.fulfilled_at is not null then
  if v_order.razorpay_payment_id <> p_razorpay_payment_id then raise exception 'Order already fulfilled with a different payment'; end if;
  return jsonb_build_object('ok',true,'already_fulfilled',true,'purpose',v_order.purpose);
 end if;
 if v_order.status not in ('created','paid') then raise exception 'Order is not payable'; end if;
 if v_order.purpose='book' then
  insert into public.ebook_payments(user_id,book_id,amount,payment_method,receiver_name,status,review_note,upi_app,receiver_upi_id,token_amount,cash_amount,razorpay_order_id,razorpay_payment_id)
  values(v_order.user_id,v_order.book_id,v_order.amount,'razorpay','Razorpay','verified','Verified by Razorpay server-side payment verification.','UPI','',0,v_order.amount,v_order.razorpay_order_id,p_razorpay_payment_id) returning id into v_payment_id;
 else
  v_application := v_order.seller_application;
  insert into public.ebook_seller_applications(user_id,full_name,market_name,whatsapp_number,category,email,registration_fee,payment_status,application_status,review_note,primary_language,country_region,pen_name_bio,payment_method)
  values(v_order.user_id,v_application->>'fullName',v_application->>'marketName',v_application->>'whatsapp',v_application->>'category',v_application->>'email',49.00,'verified','pending','₹49 registration fee verified by Razorpay. Awaiting owner approval.',coalesce(v_application->>'primaryLanguage','Multiple'),coalesce(v_application->>'countryRegion','India'),coalesce(v_application->>'penNameBio',''),'razorpay');
 end if;
 update public.ebook_razorpay_orders set status='paid',razorpay_payment_id=p_razorpay_payment_id,paid_at=coalesce(paid_at,now()),fulfilled_at=now() where id=v_order.id;
 return jsonb_build_object('ok',true,'already_fulfilled',false,'purpose',v_order.purpose,'payment_id',v_payment_id);
end;$function$;