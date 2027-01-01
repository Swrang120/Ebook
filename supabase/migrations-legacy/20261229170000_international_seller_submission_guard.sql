-- Secure International seller registration submission; guardian confirmation and receipt ownership are checked server-side.
create or replace function public.ebook_submit_international_seller_application(
 p_full_name text,p_market_name text,p_whatsapp text,p_category text,p_primary_language text,p_country_region text,
 p_pen_name_bio text,p_payment_platform text,p_reference_id text,p_receipt_path text,p_guardian_supervised boolean
) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_user_id uuid := auth.uid(); v_email text; v_app_id uuid;
begin
 if v_user_id is null then raise exception 'Please sign in before submitting the application' using errcode='42501'; end if;
 if p_guardian_supervised is not true then raise exception 'Guardian supervision confirmation is required' using errcode='42501'; end if;
 select email into v_email from auth.users where id=v_user_id and email_confirmed_at is not null;
 if coalesce(v_email,'')='' then raise exception 'A verified EBOOK LEARN email is required'; end if;
 if length(trim(coalesce(p_full_name,''))) not between 2 and 100 then raise exception 'Enter a valid full name'; end if;
 if length(trim(coalesce(p_market_name,''))) not between 2 and 80 then raise exception 'Enter a valid market name'; end if;
 if trim(coalesce(p_whatsapp,'')) !~ '^\+?[0-9]{10,15}$' then raise exception 'Enter a valid WhatsApp number'; end if;
 if lower(coalesce(p_category,'')) not in ('ebook','poetry','music lyrics') then raise exception 'Choose a valid seller category'; end if;
 if coalesce(p_primary_language,'') not in ('Assamese','Bodo','Hindi','English','Bengali','Multiple','Other') then raise exception 'Choose a valid primary language'; end if;
 if coalesce(p_country_region,'') not in ('India','International') then raise exception 'Choose a valid country or region'; end if;
 if length(trim(coalesce(p_payment_platform,''))) not between 2 and 80 then raise exception 'Enter the payment platform or bank'; end if;
 if trim(coalesce(p_reference_id,'')) !~ '^[A-Za-z0-9][A-Za-z0-9 ._:/-]{5,79}$' then raise exception 'Enter a valid payment reference'; end if;
 if coalesce(p_receipt_path,'') not like v_user_id::text || '/seller-international-%' then raise exception 'Invalid receipt path'; end if;
 if not exists(select 1 from storage.objects where bucket_id='ebook-payment-receipts' and name=p_receipt_path) then raise exception 'Payment receipt was not uploaded'; end if;
 if exists(select 1 from public.ebook_seller_applications where user_id=v_user_id) then raise exception 'A seller application already exists for this account'; end if;
 insert into public.ebook_seller_applications(user_id,full_name,market_name,whatsapp_number,category,email,registration_fee,payment_status,application_status,payment_utr,payment_transaction_at,payment_screenshot_path,payment_upi_app,payment_method,primary_language,country_region,pen_name_bio,review_note)
 values(v_user_id,trim(p_full_name),trim(p_market_name),trim(p_whatsapp),lower(trim(p_category)),v_email,49.00,'pending','pending',upper(trim(p_reference_id)),now(),p_receipt_path,trim(p_payment_platform),'international_qr',p_primary_language,p_country_region,left(trim(coalesce(p_pen_name_bio,'')),500),'International seller registration payment submitted through '||trim(p_payment_platform)||'. Reference and receipt await Admin verification.')
 returning id into v_app_id;
 return jsonb_build_object('ok',true,'application_id',v_app_id,'status','pending');
end;$function$;
revoke all on function public.ebook_submit_international_seller_application(text,text,text,text,text,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.ebook_submit_international_seller_application(text,text,text,text,text,text,text,text,text,text,boolean) to authenticated;
