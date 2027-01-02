create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.ebook_support_tickets enable row level security;
alter table public.ebook_support_messages enable row level security;

drop policy if exists "support_ticket_owner_or_admin_read" on public.ebook_support_tickets;
create policy "support_ticket_owner_or_admin_read"
on public.ebook_support_tickets for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    (select auth.uid()) = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
    and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
    and auth.jwt()->'app_metadata'->>'role' = 'admin'
    and auth.jwt()->'app_metadata'->>'owner' = 'true'
  )
);

drop policy if exists "support_ticket_owner_create" on public.ebook_support_tickets;
create policy "support_ticket_owner_create"
on public.ebook_support_tickets for insert to authenticated
with check (
  user_id = (select auth.uid())
  and lower(customer_email) = lower(coalesce(auth.jwt()->>'email',''))
  and support_state = 'pending'
  and status = 'open'
  and coalesce(user_blocked,false) = false
  and deleted_at is null
);

drop policy if exists "support_ticket_admin_update" on public.ebook_support_tickets;
create policy "support_ticket_admin_update"
on public.ebook_support_tickets for update to authenticated
using (
  (select auth.uid()) = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
  and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
  and auth.jwt()->'app_metadata'->>'role' = 'admin'
  and auth.jwt()->'app_metadata'->>'owner' = 'true'
)
with check (
  (select auth.uid()) = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
  and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
  and auth.jwt()->'app_metadata'->>'role' = 'admin'
  and auth.jwt()->'app_metadata'->>'owner' = 'true'
);

drop policy if exists "support_message_owner_or_admin_read" on public.ebook_support_messages;
create policy "support_message_owner_or_admin_read"
on public.ebook_support_messages for select to authenticated
using (
  exists (
    select 1 from public.ebook_support_tickets t
    where t.id = ticket_id
      and (
        t.user_id = (select auth.uid())
        or (
          (select auth.uid()) = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
          and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
          and auth.jwt()->'app_metadata'->>'role' = 'admin'
          and auth.jwt()->'app_metadata'->>'owner' = 'true'
        )
      )
  )
);

drop policy if exists "support_message_customer_insert" on public.ebook_support_messages;
create policy "support_message_customer_insert"
on public.ebook_support_messages for insert to authenticated
with check (
  sender_type = 'customer'
  and sender_user_id = (select auth.uid())
  and exists (
    select 1 from public.ebook_support_tickets t
    where t.id = ticket_id
      and t.user_id = (select auth.uid())
      and t.deleted_at is null
      and t.support_state <> 'closed'
      and coalesce(t.user_blocked,false) = false
      and (t.cooldown_until is null or t.cooldown_until <= now())
  )
);

drop policy if exists "support_message_admin_insert" on public.ebook_support_messages;
create policy "support_message_admin_insert"
on public.ebook_support_messages for insert to authenticated
with check (
  sender_type = 'support'
  and sender_user_id is null
  and (select auth.uid()) = '5ffc77c7-7278-4ec9-9480-a9838fe3e389'::uuid
  and lower(coalesce(auth.jwt()->>'email','')) = 'sboro3235@gmail.com'
  and auth.jwt()->'app_metadata'->>'role' = 'admin'
  and auth.jwt()->'app_metadata'->>'owner' = 'true'
  and exists (
    select 1 from public.ebook_support_tickets t
    where t.id = ticket_id and t.deleted_at is null and t.support_state <> 'closed'
  )
);

revoke all on public.ebook_support_tickets from anon, public;
revoke all on public.ebook_support_messages from anon, public;
grant select, insert, update on public.ebook_support_tickets to authenticated;
grant select, insert on public.ebook_support_messages to authenticated;

create or replace function private.support_sync_ticket_after_message()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if new.sender_type = 'customer' then
    update public.ebook_support_tickets
       set support_state = 'pending',
           replied_at = null,
           cooldown_until = case when cooldown_seconds > 0
             then now() + make_interval(secs => cooldown_seconds)
             else null end
     where id = new.ticket_id;
  elsif new.sender_type = 'support' then
    update public.ebook_support_tickets
       set support_state = 'replied',
           replied_at = new.created_at,
           cooldown_until = case when cooldown_seconds > 0
             then new.created_at + make_interval(secs => cooldown_seconds)
             else null end
     where id = new.ticket_id;
  end if;
  return new;
end;
$$;
revoke all on function private.support_sync_ticket_after_message() from public, anon, authenticated;
drop trigger if exists support_sync_ticket_after_message on public.ebook_support_messages;
create trigger support_sync_ticket_after_message
after insert on public.ebook_support_messages
for each row execute function private.support_sync_ticket_after_message();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ebook_support_tickets'
  ) then
    alter publication supabase_realtime add table public.ebook_support_tickets;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ebook_support_messages'
  ) then
    alter publication supabase_realtime add table public.ebook_support_messages;
  end if;
end $$;
