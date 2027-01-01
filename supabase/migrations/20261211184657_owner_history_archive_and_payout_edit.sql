alter table public.ebook_seller_applications add column if not exists archived_at timestamptz;
alter table public.ebook_seller_books add column if not exists archived_at timestamptz;
alter table public.ebook_seller_withdrawals add column if not exists archived_at timestamptz;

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
 update public.ebook_seller_payout_profiles
 set account_holder_name=trim(p_account_holder_name), account_number=p_account_number, ifsc_code=upper(trim(p_ifsc_code))
 where seller_id=p_seller_id;
 if not found then raise exception 'Payout profile not found'; end if;
 return true;
end; $$;
revoke all on function public.ebook_admin_update_seller_payout(uuid,text,text,text) from public, anon;
grant execute on function public.ebook_admin_update_seller_payout(uuid,text,text,text) to authenticated;

create or replace function public.ebook_admin_archive_seller_history(p_application_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
 if not public.ebook_is_owner() then raise exception 'Owner access required'; end if;
 update public.ebook_seller_applications set archived_at=now()
 where id=p_application_id and application_status in ('approved','rejected') and archived_at is null;
 return found;
end; $$;
revoke all on function public.ebook_admin_archive_seller_history(uuid) from public, anon;
grant execute on function public.ebook_admin_archive_seller_history(uuid) to authenticated;

create or replace function public.ebook_admin_archive_book_history(p_book_id text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
 if not public.ebook_is_owner() then raise exception 'Owner access required'; end if;
 update public.ebook_seller_books set archived_at=now(), status='suspended'
 where id=p_book_id and status in ('approved','rejected','suspended','paused') and archived_at is null;
 return found;
end; $$;
revoke all on function public.ebook_admin_archive_book_history(text) from public, anon;
grant execute on function public.ebook_admin_archive_book_history(text) to authenticated;

create or replace function public.ebook_admin_archive_withdrawal(p_withdrawal_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
 if not public.ebook_is_owner() then raise exception 'Owner access required'; end if;
 update public.ebook_seller_withdrawals set archived_at=now()
 where id=p_withdrawal_id and status in ('approved','rejected') and archived_at is null;
 return found;
end; $$;
revoke all on function public.ebook_admin_archive_withdrawal(uuid) from public, anon;
grant execute on function public.ebook_admin_archive_withdrawal(uuid) to authenticated;