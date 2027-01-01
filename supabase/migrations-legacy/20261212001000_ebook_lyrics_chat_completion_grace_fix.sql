-- Keep the verified-order chat writable during the full 48-hour completion grace period.
create or replace function public.ebook_lyrics_chat_message_guard()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_order public.ebook_payments%rowtype;
begin
 if tg_op='UPDATE' then raise exception 'Chat messages cannot be edited.'; end if;
 if new.sender_id is distinct from (select auth.uid()) then raise exception 'Invalid sender.'; end if;
 if not public.ebook_lyrics_chat_participant(new.order_id) then
   raise exception 'Only the verified order buyer and seller can message.';
 end if;
 select * into v_order from public.ebook_payments where id=new.order_id;
 if v_order.status not in ('verified','completed')
    or (v_order.completed_at is not null and now()>=v_order.completed_at+interval '48 hours') then
   raise exception 'This order chat is read-only.';
 end if;
 return new;
end;
$$;
revoke all on function public.ebook_lyrics_chat_message_guard() from public,anon,authenticated;

drop policy if exists "Only verified order participants can send messages" on public.ebook_lyrics_order_messages;
create policy "Only verified order participants can send messages"
on public.ebook_lyrics_order_messages for insert to authenticated
with check (
 sender_id=(select auth.uid())
 and public.ebook_lyrics_chat_participant(order_id)
 and exists(select 1 from public.ebook_payments p where p.id=order_id
   and p.status in ('verified','completed')
   and (p.completed_at is null or now()<p.completed_at+interval '48 hours'))
 and not public.ebook_is_owner()
);

drop policy if exists "Lyrics order participants upload chat attachments" on storage.objects;
create policy "Lyrics order participants upload chat attachments" on storage.objects
for insert to authenticated
with check (bucket_id='ebook-lyrics-order-chat'
 and owner_id=(select auth.uid()::text)
 and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
 and public.ebook_lyrics_chat_participant(((storage.foldername(name))[1])::uuid)
 and exists(select 1 from public.ebook_payments p where p.id=((storage.foldername(name))[1])::uuid
   and p.status in ('verified','completed')
   and (p.completed_at is null or now()<p.completed_at+interval '48 hours')));
