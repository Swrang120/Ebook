
-- OCR is client-supplied evidence and must never auto-verify a payment.
drop trigger if exists ebook_auto_verify_ocr_after_insert on public.ebook_payments;
drop function if exists public.ebook_auto_verify_ocr_payment();

-- The UTR column already has a UNIQUE constraint. Keep it as the database-level
-- duplicate guard so simultaneous submissions cannot reuse the same reference.
create or replace function public.ebook_admin_review_payment(
  p_payment_id uuid,
  p_decision text,
  p_note text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_payment public.ebook_payments%rowtype;
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_note text := left(trim(coalesce(p_note, '')), 500);
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Not authorized to review buyer payments' using errcode = '42501';
  end if;

  if v_decision not in ('verified','rejected') then
    raise exception 'Decision must be verified or rejected' using errcode = '22023';
  end if;

  select * into v_payment
    from public.ebook_payments
   where id = p_payment_id
   for update;

  if not found then
    raise exception 'Payment request not found' using errcode = 'P0002';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Only pending payment requests can be reviewed' using errcode = '22023';
  end if;

  if v_decision = 'verified' then
    if exists (
      select 1 from public.ebook_payments p
       where p.utr = v_payment.utr
         and p.id <> v_payment.id
         and p.status = 'verified'
    ) then
      raise exception 'This UTR has already been used by another verified payment' using errcode = '23505';
    end if;
    update public.ebook_payments
       set status = 'verified',
           reviewed_at = now(),
           review_note = coalesce(nullif(v_note,''), 'Approved by owner after manual payment review.')
     where id = p_payment_id
     returning * into v_payment;
  else
    update public.ebook_payments
       set status = 'rejected',
           reviewed_at = now(),
           review_note = coalesce(nullif(v_note,''), 'Rejected by owner after manual review.')
     where id = p_payment_id
     returning * into v_payment;
  end if;

  return jsonb_build_object('id',v_payment.id,'status',v_payment.status,'reviewed_at',v_payment.reviewed_at);
end;
$function$;

revoke all on function public.ebook_admin_review_payment(uuid,text,text) from public, anon;
grant execute on function public.ebook_admin_review_payment(uuid,text,text) to authenticated;
