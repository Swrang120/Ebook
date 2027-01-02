-- Keep owner-only admin RPCs aligned with the server-controlled app_metadata role.
create or replace function public.ebook_admin_review_seller_book(p_book_id text, p_status text, p_note text default ''::text)
returns boolean language plpgsql security definer set search_path to ''
as $function$
declare v_changed boolean;
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or lower(coalesce(auth.jwt()->>'email','')) <> 'sboro3235@gmail.com'
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_status not in ('approved','rejected','suspended') then raise exception 'Invalid book status'; end if;
  update public.ebook_seller_books
    set status=p_status, review_note=left(coalesce(p_note,''),1000),
        published_at=case when p_status='approved' then now() else published_at end
    where id=p_book_id;
  v_changed:=found;
  if p_status='suspended' and v_changed then
    update public.ebook_book_entitlements set status='revoked'
      where book_id=p_book_id and status='active';
  end if;
  return v_changed;
end;
$function$;

create or replace function public.ebook_admin_set_book_hash(p_book_id text, p_hash text)
returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or lower(coalesce(auth.jwt()->>'email','')) <> 'sboro3235@gmail.com'
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid content fingerprint'; end if;
  update public.ebook_seller_books set content_hash=p_hash where id=p_book_id and status='approved';
  return found;
end;
$function$;

create or replace function public.ebook_admin_finish_duplicate_backfill()
returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or lower(coalesce(auth.jwt()->>'email','')) <> 'sboro3235@gmail.com'
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if exists(select 1 from public.ebook_seller_books where status='approved' and content_hash is null) then return false; end if;
  update public.ebook_duplicate_scan_state set ready=true,updated_at=now() where id=true;
  return true;
end;
$function$;

create or replace function public.ebook_admin_review_seller_withdrawal(p_withdrawal_id uuid, p_status text, p_note text default ''::text)
returns boolean language plpgsql security definer set search_path to ''
as $function$
begin
  if auth.uid() is distinct from '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
     or lower(coalesce(auth.jwt()->>'email','')) <> 'sboro3235@gmail.com'
     or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin'
     or coalesce(auth.jwt()->'app_metadata'->>'owner','') <> 'true' then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if p_status not in ('approved','rejected') then raise exception 'Invalid withdrawal status'; end if;
  update public.ebook_seller_withdrawals
    set status=p_status,admin_note=left(coalesce(p_note,''),1000),reviewed_at=now()
    where id=p_withdrawal_id and status='pending';
  return found;
end;
$function$;

create or replace function public.ebook_is_owner()
returns boolean language sql stable security definer set search_path to ''
as $function$
  select auth.uid() = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
    and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
    and coalesce(auth.jwt()->'app_metadata'->>'role','') = 'admin'
    and coalesce(auth.jwt()->'app_metadata'->>'owner','') = 'true';
$function$;
