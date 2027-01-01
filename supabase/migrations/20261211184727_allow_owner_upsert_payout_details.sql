create or replace function public.ebook_admin_update_seller_payout(
 p_seller_id uuid, p_account_holder_name text, p_account_number text, p_ifsc_code text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
 if not public.ebook_is_owner() then raise exception 'Owner access required'; end if;
 if length(trim(coalesce(p_account_holder_name,''))) < 2 or length(trim(p_account_holder_name)) > 100 then raise exception 'Enter a valid account holder name'; end if;
 if p_account_number !~ '^[0-9]{9,18}$' then raise exception 'Account number must contain 9 to 18 digits'; end if;
 if upper(trim(coalesce(p_ifsc_code,''))) !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then raise exception 'Enter a valid IFSC code'; end if;
 insert into public.ebook_seller_payout_profiles(seller_id,account_holder_name,account_number,ifsc_code,bank_name)
 values(p_seller_id,trim(p_account_holder_name),p_account_number,upper(trim(p_ifsc_code)),'')
 on conflict(seller_id) do update set account_holder_name=excluded.account_holder_name,account_number=excluded.account_number,ifsc_code=excluded.ifsc_code;
 return true;
end; $$;