-- EBOOK LEARN: secure earning-token checkout foundation
-- Existing manual UPI rows remain cash-only (cash_amount = amount).

alter table public.ebook_payments
  add column if not exists token_amount numeric(12,2) not null default 0,
  add column if not exists cash_amount numeric(12,2) not null default 0;

update public.ebook_payments
set cash_amount = amount
where token_amount = 0 and cash_amount = 0;

alter table public.ebook_payments
  alter column payer_name drop not null,
  alter column utr drop not null,
  alter column transaction_at drop not null,
  alter column screenshot_path drop not null;

alter table public.ebook_payments
  drop constraint if exists ebook_payments_wallet_amount_check;
alter table public.ebook_payments
  add constraint ebook_payments_wallet_amount_check
  check (amount >= 0 and token_amount >= 0 and cash_amount >= 0
     and round(amount,2) = round(token_amount + cash_amount,2)
     and (payment_method <> 'token_wallet' or cash_amount = 0)
     and (cash_amount > 0 or payment_method = 'token_wallet'));

create table if not exists public.ebook_platform_books (
  book_id text primary key,
  title text not null,
  price numeric(12,2) not null check (price > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.ebook_platform_books enable row level security;
drop policy if exists "Public can read active platform books" on public.ebook_platform_books;
create policy "Public can read active platform books"
on public.ebook_platform_books for select using (active = true);

insert into public.ebook_platform_books(book_id,title,price,active) values
 ('har-jhagda-rishte','Jeet Ya Rishta? — हिंदी संस्करण',35,true),
 ('har-jhagda-rishte-as','জয় নে সম্পৰ্ক? — অসমীয়া সংস্কৰণ',45,true),
 ('har-jhagda-rishte-en','Winning or the Relationship?',55,true)
on conflict (book_id) do update
set title=excluded.title, price=excluded.price, active=excluded.active, updated_at=now();

create table if not exists public.ebook_token_reservations (
  payment_id uuid primary key references public.ebook_payments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  state text not null default 'reserved' check (state in ('reserved','consumed','released')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
alter table public.ebook_token_reservations enable row level security;
drop policy if exists "Users can read own token reservations" on public.ebook_token_reservations;
create policy "Users can read own token reservations"
on public.ebook_token_reservations for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.ebook_available_tokens(p_user_id uuid)
returns numeric
language sql stable security definer
set search_path = ''
as $$
  select greatest(
    coalesce((select sum(case when l.entry_type='credit' then l.amount else -l.amount end)
      from public.ebook_earning_token_ledger l where l.user_id=p_user_id),0)
    - coalesce((select sum(r.amount) from public.ebook_token_reservations r
      where r.user_id=p_user_id and r.state='reserved'),0), 0
  )::numeric(12,2);
$$;
revoke all on function public.ebook_available_tokens(uuid) from public;
grant execute on function public.ebook_available_tokens(uuid) to authenticated;

create or replace function public.ebook_create_token_checkout(
  p_book_id text,
  p_token_amount numeric,
  p_payer_name text default null,
  p_utr text default null,
  p_transaction_at timestamptz default null,
  p_receiver_name text default 'Santiram Swargiary',
  p_screenshot_path text default null,
  p_ocr_text text default '',
  p_ocr_match boolean default false,
  p_upi_app text default 'UPI',
  p_receiver_upi_id text default '',
  p_sender_upi_id text default null,
  p_ocr_confidence numeric default 0,
  p_verification_details jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_book public.ebook_seller_books%rowtype;
  v_price numeric(12,2);
  v_seller uuid;
  v_tokens numeric(12,2) := round(greatest(coalesce(p_token_amount,0),0),2);
  v_cash numeric(12,2);
  v_payment public.ebook_payments%rowtype;
  v_balance numeric(12,2);
begin
  if v_user is null then raise exception 'Login required' using errcode='42501'; end if;
  if coalesce(p_book_id,'')='' then raise exception 'Book selection is required'; end if;

  select * into v_book from public.ebook_seller_books
   where id=p_book_id and status='approved' for share;
  if found then
    v_price := round(v_book.price,2);
    v_seller := v_book.seller_id;
  else
    select round(price,2) into v_price from public.ebook_platform_books
     where book_id=p_book_id and active=true for share;
    if v_price is null then raise exception 'Book is not currently available for purchase'; end if;
  end if;

  if exists(select 1 from public.ebook_book_entitlements e
    where e.user_id=v_user and e.book_id=p_book_id and e.status='active'
      and (e.expires_at is null or e.expires_at>now())) then
    raise exception 'You already have access to this book';
  end if;

  if v_tokens > v_price then raise exception 'Token amount cannot exceed the book price'; end if;
  v_cash := round(v_price-v_tokens,2);
  if v_cash > 0 and (
    coalesce(trim(p_payer_name),'')='' or
    coalesce(trim(p_utr),'') !~ '^[0-9]{12}$' or
    p_transaction_at is null or coalesce(trim(p_screenshot_path),'')=''
  ) then
    raise exception 'Complete the manual UPI receipt details for the remaining cash amount';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  v_balance := public.ebook_available_tokens(v_user);
  if v_tokens > v_balance then
    raise exception 'Not enough available Earning Tokens. Available: %',v_balance;
  end if;

  insert into public.ebook_payments(
    user_id,book_id,amount,payment_method,payer_name,utr,transaction_at,
    receiver_name,screenshot_path,status,ocr_text,ocr_match,upi_app,
    receiver_upi_id,sender_upi_id,ocr_confidence,verification_details,
    seller_id,token_amount,cash_amount
  ) values (
    v_user,p_book_id,v_price,case when v_cash=0 then 'token_wallet' else 'upi_manual' end,
    nullif(trim(coalesce(p_payer_name,'')),''),nullif(trim(coalesce(p_utr,'')),''),
    p_transaction_at,coalesce(p_receiver_name,'Santiram Swargiary'),
    nullif(trim(coalesce(p_screenshot_path,'')),''), 'pending',
    coalesce(p_ocr_text,''),coalesce(p_ocr_match,false),coalesce(p_upi_app,'UPI'),
    coalesce(p_receiver_upi_id,''),p_sender_upi_id,coalesce(p_ocr_confidence,0),
    coalesce(p_verification_details,'{}'::jsonb),v_seller,v_tokens,v_cash
  ) returning * into v_payment;

  if v_tokens > 0 then
    insert into public.ebook_token_reservations(payment_id,user_id,amount)
    values(v_payment.id,v_user,v_tokens);
  end if;

  if v_cash=0 then
    update public.ebook_payments set status='verified',reviewed_at=now(),
      review_note='Activated using Earning Tokens.'
    where id=v_payment.id returning * into v_payment;
  end if;

  return jsonb_build_object('id',v_payment.id,'status',v_payment.status,
    'book_price',v_price,'token_amount',v_tokens,'cash_amount',v_cash,
    'available_tokens',public.ebook_available_tokens(v_user));
end;
$$;
revoke all on function public.ebook_create_token_checkout(text,numeric,text,text,timestamptz,text,text,text,boolean,text,text,text,numeric,jsonb) from public;
grant execute on function public.ebook_create_token_checkout(text,numeric,text,text,timestamptz,text,text,text,boolean,text,text,text,numeric,jsonb) to authenticated;

create or replace function public.ebook_settle_token_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_res public.ebook_token_reservations%rowtype;
begin
  if new.status='verified' and (tg_op='INSERT' or old.status is distinct from 'verified') then
    select * into v_res from public.ebook_token_reservations
      where payment_id=new.id and state='reserved' for update;
    if found then
      insert into public.ebook_earning_token_ledger(user_id,amount,entry_type,reason,source_payment_id)
      values(v_res.user_id,v_res.amount,'debit','Earning Tokens redeemed for EBOOK LEARN book',new.id)
      on conflict(source_payment_id) do nothing;
      update public.ebook_token_reservations set state='consumed',settled_at=now()
       where payment_id=new.id and state='reserved';
    end if;
  elsif new.status='rejected' and (tg_op='INSERT' or old.status is distinct from 'rejected') then
    update public.ebook_token_reservations set state='released',settled_at=now()
     where payment_id=new.id and state='reserved';
  end if;
  return new;
end;
$$;

drop trigger if exists ebook_settle_token_reservation on public.ebook_payments;
create trigger ebook_settle_token_reservation
after insert or update of status on public.ebook_payments
for each row execute function public.ebook_settle_token_reservation();

create or replace function public.ebook_credit_referrer_on_verified_payment()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare v_referrer uuid; v_reward numeric(12,2);
begin
  if new.status='verified' then
    if tg_op='UPDATE' and old.status='verified' then return new; end if;
    select referred_by into v_referrer from public.ebook_referral_profiles where user_id=new.user_id;
    if v_referrer is not null then
      v_reward := round(greatest(coalesce(new.cash_amount,new.amount,0),0)*0.10,2);
      if v_reward > 0 then
        insert into public.ebook_earning_token_ledger(user_id,amount,entry_type,reason,source_payment_id)
        values(v_referrer,v_reward,'credit','10% referral reward on verified cash-paid amount',new.id)
        on conflict(source_payment_id) do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Token-funded purchases are verified only through the server-side checkout RPC.
drop policy if exists "Users can submit their own ebook payments" on public.ebook_payments;
drop policy if exists "Users can insert pending manual payments" on public.ebook_payments;
create policy "Users can insert pending manual payments"
on public.ebook_payments for insert to authenticated
with check (user_id=(select auth.uid()) and status='pending' and payment_method='upi_manual'
  and token_amount=0 and cash_amount=amount);


-- Enforce authoritative book prices for both seller and platform catalogues.
create or replace function public.ebook_attach_seller_to_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_book public.ebook_seller_books%rowtype;
  v_platform_price numeric(12,2);
begin
  if new.payment_method = 'token_wallet' then
    if new.cash_amount <> 0 or new.token_amount <> new.amount then
      raise exception 'Invalid token-only checkout amounts' using errcode='22023';
    end if;
    select * into v_book from public.ebook_seller_books
      where id=new.book_id and status='approved' for share;
    if found then
      if round(new.amount,2)<>round(v_book.price,2) then
        raise exception 'Order total does not match the current seller book price' using errcode='22023';
      end if;
      new.seller_id:=v_book.seller_id;
    else
      select price into v_platform_price from public.ebook_platform_books
       where book_id=new.book_id and active=true for share;
      if v_platform_price is null or round(new.amount,2)<>round(v_platform_price,2) then
        raise exception 'Book is not available or its price has changed' using errcode='22023';
      end if;
      new.seller_id:=null;
    end if;
    return new;
  end if;

  if new.payment_method <> 'upi_manual' then
    raise exception 'Unsupported payment method' using errcode='22023';
  end if;
  select * into v_book from public.ebook_seller_books
    where id=new.book_id and status='approved' for share;
  if found then
    if round(new.amount,2)<>round(v_book.price,2) then
      raise exception 'Order total does not match the current seller book price' using errcode='22023';
    end if;
    new.seller_id:=v_book.seller_id;
  else
    select price into v_platform_price from public.ebook_platform_books
     where book_id=new.book_id and active=true for share;
    if v_platform_price is null or round(new.amount,2)<>round(v_platform_price,2) then
      raise exception 'Book is not available or its price has changed' using errcode='22023';
    end if;
    new.seller_id:=null;
  end if;
  return new;
end;
$$;

-- OCR auto-verification checks the actual cash portion, never the token-funded part.
create or replace function public.ebook_auto_verify_payment_from_ocr(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.ebook_payments%rowtype;
  v_book public.ebook_seller_books%rowtype;
  v_platform_price numeric(12,2);
  v_text text;
  v_key text;
  v_utr text;
  v_payer text;
  v_receiver text;
  v_receiver_upi text;
  v_amount_text text;
  v_amount_found boolean := false;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  select * into v_payment from public.ebook_payments
   where id=p_payment_id and user_id=auth.uid() for update;
  if not found then raise exception 'Payment request not found for this account' using errcode='P0002'; end if;
  if v_payment.status<>'pending' or v_payment.payment_method<>'upi_manual' or v_payment.cash_amount<=0 then
    raise exception 'Only pending cash-paid manual UPI requests can be auto-verified' using errcode='22023';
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

  for v_amount_text in
    select m[2] from regexp_matches(replace(replace(v_text,',',''),'₹',' '),
      '(^|[^0-9])([0-9]{1,7}([.][0-9]{1,2})?)([^0-9]|$)','g') as m
  loop
    if round(v_amount_text::numeric,2)=round(v_payment.cash_amount,2) then
      v_amount_found:=true;
      exit;
    end if;
  end loop;
  if not v_amount_found then
    raise exception 'Receipt does not contain the exact cash-paid amount' using errcode='22023';
  end if;

  select * into v_book from public.ebook_seller_books where id=v_payment.book_id for share;
  if found then
    if v_book.status<>'approved' or round(v_payment.amount,2)<>round(v_book.price,2) then
      raise exception 'Order total does not match the current approved seller book price' using errcode='22023';
    end if;
  else
    select price into v_platform_price from public.ebook_platform_books
     where book_id=v_payment.book_id and active=true for share;
    if v_platform_price is null or round(v_payment.amount,2)<>round(v_platform_price,2) then
      raise exception 'Order total does not match the current platform book price' using errcode='22023';
    end if;
  end if;
  if exists(select 1 from public.ebook_payments p where p.utr=v_payment.utr and p.id<>v_payment.id and p.status='verified') then
    raise exception 'This UTR has already been used by another verified payment' using errcode='23505';
  end if;

  update public.ebook_payments set status='verified',reviewed_at=now(),
    review_note='Auto-activated: OCR matched receiver, cash amount, payer, UTR and successful payment status.'
   where id=p_payment_id returning * into v_payment;
  return jsonb_build_object('id',v_payment.id,'status',v_payment.status,'verified_at',v_payment.reviewed_at,'method','ocr_match');
end;
$$;
