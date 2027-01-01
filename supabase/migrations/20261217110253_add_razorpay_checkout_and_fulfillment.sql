
alter table public.ebook_payments
  drop constraint if exists ebook_payments_payment_method_check;
alter table public.ebook_payments
  add constraint ebook_payments_payment_method_check
  check (payment_method = any (array['upi_manual'::text,'razorpay'::text,'token_wallet'::text]));

alter table public.ebook_payments
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text;

create unique index if not exists ebook_payments_razorpay_payment_id_uidx
  on public.ebook_payments(razorpay_payment_id)
  where razorpay_payment_id is not null;

create table if not exists public.ebook_razorpay_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('book','seller_registration')),
  book_id text,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR' check (currency='INR'),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created','paid','failed')),
  seller_application jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  fulfilled_at timestamptz,
  constraint ebook_razorpay_orders_purpose_fields_check check (
    (purpose='book' and book_id is not null and seller_application is null)
    or (purpose='seller_registration' and book_id is null and seller_application is not null)
  )
);

alter table public.ebook_razorpay_orders enable row level security;
drop policy if exists "Users can read own Razorpay orders" on public.ebook_razorpay_orders;
create policy "Users can read own Razorpay orders"
  on public.ebook_razorpay_orders for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.ebook_razorpay_orders from anon, authenticated;
grant select on public.ebook_razorpay_orders to authenticated;

create or replace function public.ebook_fulfill_razorpay_order(
  p_razorpay_order_id text,
  p_razorpay_payment_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.ebook_razorpay_orders%rowtype;
  v_application jsonb;
  v_payment_id uuid;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if coalesce(trim(p_razorpay_order_id),'')='' or coalesce(trim(p_razorpay_payment_id),'')='' then
    raise exception 'Payment identifiers are required';
  end if;

  select * into v_order
    from public.ebook_razorpay_orders
    where razorpay_order_id=p_razorpay_order_id
    for update;
  if not found then raise exception 'Razorpay order not found'; end if;

  if v_order.fulfilled_at is not null then
    if v_order.razorpay_payment_id <> p_razorpay_payment_id then
      raise exception 'Order already fulfilled with a different payment';
    end if;
    return jsonb_build_object('ok',true,'already_fulfilled',true,'purpose',v_order.purpose);
  end if;
  if v_order.status not in ('created','paid') then raise exception 'Order is not payable'; end if;

  if v_order.purpose='book' then
    insert into public.ebook_payments(
      user_id,book_id,amount,payment_method,receiver_name,status,review_note,
      upi_app,receiver_upi_id,token_amount,cash_amount,razorpay_order_id,razorpay_payment_id
    ) values (
      v_order.user_id,v_order.book_id,v_order.amount,'razorpay','Razorpay','verified',
      'Verified by Razorpay server-side payment verification.',
      'UPI','',0,v_order.amount,v_order.razorpay_order_id,p_razorpay_payment_id
    ) returning id into v_payment_id;
  else
    v_application := v_order.seller_application;
    insert into public.ebook_seller_applications(
      user_id,full_name,market_name,whatsapp_number,category,email,
      registration_fee,payment_status,application_status,review_note
    ) values (
      v_order.user_id,
      v_application->>'fullName',
      v_application->>'marketName',
      v_application->>'whatsapp',
      v_application->>'category',
      v_application->>'email',
      49.00,'verified','pending',
      '₹49 registration fee verified by Razorpay. Awaiting owner approval.'
    );
  end if;

  update public.ebook_razorpay_orders
    set status='paid',razorpay_payment_id=p_razorpay_payment_id,
        paid_at=coalesce(paid_at,now()),fulfilled_at=now()
    where id=v_order.id;

  return jsonb_build_object('ok',true,'already_fulfilled',false,'purpose',v_order.purpose,'payment_id',v_payment_id);
end;
$$;

revoke all on function public.ebook_fulfill_razorpay_order(text,text) from public, anon, authenticated;
grant execute on function public.ebook_fulfill_razorpay_order(text,text) to service_role;
