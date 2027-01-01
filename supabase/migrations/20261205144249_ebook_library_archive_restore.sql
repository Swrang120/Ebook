
alter table public.ebook_book_entitlements
  add column if not exists archived_at timestamptz,
  add column if not exists purge_after timestamptz;

create or replace function public.ebook_archive_entitlement(p_entitlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ebook_book_entitlements
     set status = 'revoked',
         archived_at = now(),
         purge_after = now() + interval '30 days'
   where id = p_entitlement_id
     and user_id = auth.uid()
     and status = 'active'
     and archived_at is null;
  if not found then
    raise exception 'This active book could not be moved to Recently Removed.';
  end if;
end;
$$;

create or replace function public.ebook_restore_entitlement(p_entitlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ebook_book_entitlements
     set status = 'active',
         archived_at = null,
         purge_after = null
   where id = p_entitlement_id
     and user_id = auth.uid()
     and status = 'revoked'
     and archived_at is not null
     and purge_after > now();
  if not found then
    raise exception 'The 30-day restore period has expired or this book is unavailable.';
  end if;
end;
$$;

create or replace function public.ebook_purge_expired_entitlements()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare deleted_count integer;
begin
  delete from public.ebook_book_entitlements
   where archived_at is not null
     and purge_after <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.ebook_archive_entitlement(uuid) from public, anon;
revoke all on function public.ebook_restore_entitlement(uuid) from public, anon;
revoke all on function public.ebook_purge_expired_entitlements() from public, anon;
grant execute on function public.ebook_archive_entitlement(uuid) to authenticated;
grant execute on function public.ebook_restore_entitlement(uuid) to authenticated;
grant execute on function public.ebook_purge_expired_entitlements() to authenticated;
