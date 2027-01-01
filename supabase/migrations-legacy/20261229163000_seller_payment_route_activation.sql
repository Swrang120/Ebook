-- Razorpay seller registration now activates immediately after server-side capture verification.
-- International seller registration continues to use the existing Admin approval RPC.
create or replace function public.ebook_fulfill_razorpay_order(p_razorpay_order_id text, p_razorpay_payment_id text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
 v_order public.ebook_razorpay_orders%rowtype;
 v_application jsonb;
 v_payment_id uuid;
 v_app_id uuid;
 v_seller_id uuid;
 v_code text;
 v_try integer := 0;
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
 elsif v_order.purpose='seller_registration' then
  v_application := v_order.seller_application;
  insert into public.ebook_seller_applications(user_id,full_name,market_name,whatsapp_number,category,email,registration_fee,payment_status,application_status,review_note,primary_language,country_region,pen_name_bio,payment_method)
  values(v_order.user_id,v_application->>'fullName',v_application->>'marketName',v_application->>'whatsapp',v_application->>'category',v_application->>'email',49.00,'verified','approved','₹49 registration fee verified by Razorpay server-side. Seller account activated automatically.',coalesce(v_application->>'primaryLanguage','Multiple'),coalesce(v_application->>'countryRegion','India'),coalesce(v_application->>'penNameBio',''),'razorpay')
  returning id into v_app_id;
  loop
   v_code := 'ES' || lpad((floor(random()*1000))::int::text,3,'0') || 'Q' || lpad((floor(random()*1000))::int::text,3,'0');
   exit when not exists(select 1 from public.ebook_seller_profiles where seller_code=v_code);
   v_try := v_try + 1;
   if v_try > 100 then raise exception 'Could not allocate unique Seller ID'; end if;
  end loop;
  insert into public.ebook_seller_profiles(user_id,display_name,contact_email,seller_code,status)
  values(v_order.user_id,v_application->>'marketName',v_application->>'email',v_code,'active')
  returning id into v_seller_id;
  update public.ebook_seller_applications set seller_profile_id=v_seller_id,reviewed_at=now() where id=v_app_id;
 else
  raise exception 'Unsupported Razorpay order purpose';
 end if;
 update public.ebook_razorpay_orders set status='paid',razorpay_payment_id=p_razorpay_payment_id,paid_at=coalesce(paid_at,now()),fulfilled_at=now() where id=v_order.id;
 return jsonb_build_object('ok',true,'already_fulfilled',false,'purpose',v_order.purpose,'payment_id',v_payment_id,'seller_id',v_seller_id,'seller_code',v_code);
end;$function$;
