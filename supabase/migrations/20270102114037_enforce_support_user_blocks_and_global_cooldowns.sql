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
  and not exists (
    select 1 from public.ebook_support_tickets existing
    where existing.user_id = (select auth.uid())
      and existing.deleted_at is null
      and (
        coalesce(existing.user_blocked,false) = true
        or (existing.cooldown_until is not null and existing.cooldown_until > now())
      )
  )
);

drop policy if exists "support_message_customer_insert" on public.ebook_support_messages;
create policy "support_message_customer_insert"
on public.ebook_support_messages for insert to authenticated
with check (
  sender_type = 'customer'
  and sender_user_id = (select auth.uid())
  and char_length(trim(body)) between 2 and 5000
  and exists (
    select 1 from public.ebook_support_tickets t
    where t.id = ticket_id
      and t.user_id = (select auth.uid())
      and t.deleted_at is null
      and t.support_state <> 'closed'
      and coalesce(t.user_blocked,false) = false
      and (t.cooldown_until is null or t.cooldown_until <= now())
  )
  and not exists (
    select 1 from public.ebook_support_tickets active_hold
    where active_hold.user_id = (select auth.uid())
      and active_hold.deleted_at is null
      and active_hold.cooldown_until is not null
      and active_hold.cooldown_until > now()
  )
);
