create or replace function public.ebook_request_seller_withdrawal(p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_seller public.ebook_seller_profiles%rowtype;
 v_available numeric;
 v_id uuid;
 v_amount numeric;
begin
 if auth.uid() is null then
  raise exception 'Login required';
 end if;

 select * into v_seller
 from public.ebook_seller_profiles
 where user_id=auth.uid() and status='active'
 for update;

 if not found then
  raise exception 'Active seller profile not found';
 end if;

 if not exists (
  select 1 from public.ebook_seller_payout_profiles
  where seller_id=v_seller.id
 ) then
  raise exception 'Save payout bank details first';
 end if;

 if p_amount is null or p_amount < 100 then
  raise exception 'Minimum withdrawal amount is ₹100';
 end if;

 v_amount := round(p_amount,2);

 select coalesce(sum(seller_earning),0) -
  coalesce((
   select sum(amount)
   from public.ebook_seller_withdrawals
   where seller_id=v_seller.id and status in ('pending','approved')
  ),0)
 into v_available
 from public.ebook_seller_ledger
 where seller_id=v_seller.id and is_reversed=false;

 if v_amount > greatest(v_available,0) then
  raise exception 'Insufficient available balance. Your available balance is ₹%', to_char(greatest(v_available,0),'FM999999990.00');
 end if;

 insert into public.ebook_seller_withdrawals(seller_id,amount)
 values(v_seller.id,v_amount)
 returning id into v_id;

 return v_id;
end;
$function$;