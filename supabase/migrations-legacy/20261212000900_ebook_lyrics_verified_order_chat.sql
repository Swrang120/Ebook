-- Verified Lyrics order messaging. Order ID is the existing ebook_payments.id.
alter table public.ebook_payments
  drop constraint if exists ebook_payments_status_check;
alter table public.ebook_payments
  add constraint ebook_payments_status_check
  check (status = any (array['pending','verified','rejected','completed']::text[]));
alter table public.ebook_payments
  add column if not exists completed_at timestamptz,
  add column if not exists chat_locked_at timestamptz;

create table if not exists public.ebook_lyrics_order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ebook_payments(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  message_type text not null default 'text' check (message_type in ('text','audio','file')),
  body text not null default '',
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size bigint,
  created_at timestamptz not null default now(),
  constraint ebook_lyrics_message_payload_check check (
    (message_type='text' and length(btrim(body)) between 1 and 2000 and attachment_path is null)
    or
    (message_type in ('audio','file') and body='' and attachment_path is not null
      and attachment_name is not null and attachment_mime is not null
      and attachment_size between 1 and 5242880)
  )
);
create index if not exists ebook_lyrics_messages_order_created_idx
  on public.ebook_lyrics_order_messages(order_id,created_at);

create or replace function public.ebook_lyrics_chat_participant(p_order_id uuid)
returns boolean
language sql stable security definer
set search_path=''
as $$
 select exists (
   select 1 from public.ebook_payments p
   join public.ebook_seller_books b on b.id=p.book_id
   join public.ebook_seller_profiles s on s.id=p.seller_id
   where p.id=p_order_id
     and p.status in ('verified','completed')
     and b.category='Lyrics'
     and s.status='active'
     and ((select auth.uid())=p.user_id or (select auth.uid())=s.user_id)
 );
$$;
revoke all on function public.ebook_lyrics_chat_participant(uuid) from public,anon;
grant execute on function public.ebook_lyrics_chat_participant(uuid) to authenticated;

create or replace function public.ebook_lyrics_chat_contact_guard()
returns trigger language plpgsql set search_path=''
as $$
declare v_text text;
begin
 if new.message_type='text' then
   v_text := lower(coalesce(new.body,''));
   if v_text ~ '[0-9][0-9 .()+-]{7,}[0-9]'
      or v_text ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
      or v_text ~ '(whats[[:space:]]?app|whatsapp|wa\.me|telegram|instagram|insta[[:space:]]?gram|\+91|call me|phone number|mobile number)' then
     raise exception 'Contact details and off-platform contact requests are not allowed in order chat.';
   end if;
 end if;
 return new;
end;
$$;
revoke all on function public.ebook_lyrics_chat_contact_guard() from public,anon,authenticated;
drop trigger if exists ebook_lyrics_chat_contact_guard on public.ebook_lyrics_order_messages;
create trigger ebook_lyrics_chat_contact_guard before insert or update on public.ebook_lyrics_order_messages
for each row execute function public.ebook_lyrics_chat_contact_guard();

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
 if v_order.status<>'verified' or (v_order.completed_at is not null and now()>=v_order.completed_at+interval '48 hours') then
   raise exception 'This order chat is read-only.';
 end if;
 return new;
end;
$$;
revoke all on function public.ebook_lyrics_chat_message_guard() from public,anon,authenticated;
drop trigger if exists ebook_lyrics_chat_message_guard on public.ebook_lyrics_order_messages;
create trigger ebook_lyrics_chat_message_guard before insert or update on public.ebook_lyrics_order_messages
for each row execute function public.ebook_lyrics_chat_message_guard();

alter table public.ebook_lyrics_order_messages enable row level security;
revoke all on public.ebook_lyrics_order_messages from anon,authenticated;
grant select,insert on public.ebook_lyrics_order_messages to authenticated;
drop policy if exists "Verified lyrics order participants and admin can read messages" on public.ebook_lyrics_order_messages;
create policy "Verified lyrics order participants and admin can read messages"
on public.ebook_lyrics_order_messages for select to authenticated
using (public.ebook_lyrics_chat_participant(order_id) or public.ebook_is_owner());
drop policy if exists "Only verified order participants can send messages" on public.ebook_lyrics_order_messages;
create policy "Only verified order participants can send messages"
on public.ebook_lyrics_order_messages for insert to authenticated
with check (
 sender_id=(select auth.uid())
 and public.ebook_lyrics_chat_participant(order_id)
 and exists(select 1 from public.ebook_payments p where p.id=order_id and p.status='verified'
   and (p.completed_at is null or now()<p.completed_at+interval '48 hours'))
 and not public.ebook_is_owner()
);

-- Marking complete is buyer-only. Chat remains available for 48 hours, then becomes read-only.
create or replace function public.ebook_complete_lyrics_order(p_order_id uuid)
returns timestamptz
language plpgsql security definer set search_path=''
as $$
declare v_completed timestamptz;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 update public.ebook_payments p
 set status='completed',completed_at=coalesce(p.completed_at,now()),
     chat_locked_at=coalesce(p.chat_locked_at,now()+interval '48 hours')
 where p.id=p_order_id and p.user_id=(select auth.uid()) and p.status='verified'
   and exists(select 1 from public.ebook_seller_books b where b.id=p.book_id and b.category='Lyrics');
 if not found then raise exception 'Only the buyer can complete a verified Lyrics order.'; end if;
 select chat_locked_at into v_completed from public.ebook_payments where id=p_order_id;
 return v_completed;
end;
$$;
revoke all on function public.ebook_complete_lyrics_order(uuid) from public,anon;
grant execute on function public.ebook_complete_lyrics_order(uuid) to authenticated;

-- Private bucket: only buyer/seller of that verified Lyrics order can access files.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ebook-lyrics-order-chat','ebook-lyrics-order-chat',false,5242880,
 array['text/plain','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/webm','audio/aac'])
on conflict(id) do update set public=false,file_size_limit=5242880,
 allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Lyrics order participants read chat attachments" on storage.objects;
create policy "Lyrics order participants read chat attachments" on storage.objects
for select to authenticated
using (bucket_id='ebook-lyrics-order-chat'
 and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
 and public.ebook_lyrics_chat_participant(((storage.foldername(name))[1])::uuid));

drop policy if exists "Lyrics order participants upload chat attachments" on storage.objects;
create policy "Lyrics order participants upload chat attachments" on storage.objects
for insert to authenticated
with check (bucket_id='ebook-lyrics-order-chat'
 and owner_id=(select auth.uid()::text)
 and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
 and public.ebook_lyrics_chat_participant(((storage.foldername(name))[1])::uuid)
 and exists(select 1 from public.ebook_payments p where p.id=((storage.foldername(name))[1])::uuid
   and p.status='verified' and (p.completed_at is null or now()<p.completed_at+interval '48 hours')));
