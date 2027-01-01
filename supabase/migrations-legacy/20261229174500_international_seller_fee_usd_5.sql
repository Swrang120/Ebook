-- International seller applications now record the one-time fee as USD 5.00.
-- India Razorpay registration remains INR 49 and is not changed.
do $migration$
declare v_def text;
begin
  select pg_get_functiondef('public.ebook_submit_international_seller_application(text,text,text,text,text,text,text,text,text,text,boolean)'::regprocedure)
  into v_def;
  if position('v_email,49.00' in v_def)=0 then
    raise exception 'Expected international fee literal not found; migration stopped';
  end if;
  v_def := replace(v_def, 'v_email,49.00', 'v_email,5.00');
  execute v_def;
end
$migration$;
