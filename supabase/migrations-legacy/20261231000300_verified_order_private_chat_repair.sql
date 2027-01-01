-- Generalise verified-order private chat to all seller books and repair seller-side order visibility.
-- Existing buyer/seller-only RLS remains the source of truth.

-- Sellers must be able to see only payments for their own seller profile.
drop policy if exists "Sellers read their verified ebook orders" on public.ebook_payments;
create policy "Sellers read their verified ebook orders"
on public.ebook_payments for select to authenticated
using (
 exists (
  select 1 from public.ebook_seller_profiles s
  where s.id=ebook_payments.seller_id
    and s.user_id=(select auth.uid())
 )
);

-- Add an irreversible, non-public catalogue state for seller-confirmed exclusive removal.
alter table public.ebook_seller_books
 drop constraint if exists ebook_seller_books_status_check;
alter table public.ebook_seller_books
 add constraint ebook_seller_books_status_check
 check(status=any(array['pending','approved','paused','rejected','suspended','sold','removed']::text[]));

-- A verified or completed paid order is sufficient; no category restriction.
create or replace function public.ebook_lyrics_chat_participant(p_order_id uuid)
returns boolean
language sql stable security definer
set search_path=''
as $$
 select exists(
  select 1 from public.ebook_payments p
  join public.ebook_seller_profiles s on s.id=p.seller_id
  where p.id=p_order_id
    and p.status in ('verified','completed')
    and ((select auth.uid())=p.user_id or (select auth.uid())=s.user_id)
 );
$$;
revoke all on function public.ebook_lyrics_chat_participant(uuid) from public,anon;
grant execute on function public.ebook_lyrics_chat_participant(uuid) to authenticated;

-- Block all off-platform contact methods and URLs, including links hidden in file names.
create or replace function public.ebook_lyrics_chat_contact_guard()
returns trigger language plpgsql set search_path=''
as $$
declare v_text text;
begin
 v_text:=lower(coalesce(new.body,'')||' '||coalesce(new.attachment_name,''));
 if v_text ~ '[0-9][0-9 .()+-]{7,}[0-9]'
    or v_text ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or v_text ~ '(https?://|www\.|wa\.me|whatsapp|telegram|t\.me|instagram|instagr\.am|facebook|fb\.com|messenger|snapchat|discord\.gg|twitter\.com|x\.com|youtube\.com|tiktok\.com|call me|phone number|mobile number)'
    or v_text ~ '(^|[[:space:]])([a-z0-9-]+\.)+(com|net|org|in|io|co|me|app|dev|xyz)(/[^[:space:]]*)?([[:space:]]|$)' then
  raise exception 'Phone, email, social handles and external links are blocked in order chat.';
 end if;
 return new;
end;
$$;
revoke all on function public.ebook_lyrics_chat_contact_guard() from public,anon,authenticated;
drop trigger if exists ebook_lyrics_chat_contact_guard on public.ebook_lyrics_order_messages;
create trigger ebook_lyrics_chat_contact_guard before insert or update on public.ebook_lyrics_order_messages
for each row execute function public.ebook_lyrics_chat_contact_guard();

-- Reassert strict participant RLS for the existing private message table.
alter table public.ebook_lyrics_order_messages enable row level security;
drop policy if exists "Verified lyrics order participants and admin can read messages" on public.ebook_lyrics_order_messages;
create policy "Verified order participants and admin can read messages"
on public.ebook_lyrics_order_messages for select to authenticated
using(public.ebook_lyrics_chat_participant(order_id) or public.ebook_is_owner());
drop policy if exists "Only verified order participants can send messages" on public.ebook_lyrics_order_messages;
create policy "Only verified order participants can send messages"
on public.ebook_lyrics_order_messages for insert to authenticated
with check(
 sender_id=(select auth.uid())
 and public.ebook_lyrics_chat_participant(order_id)
 and exists(select 1 from public.ebook_payments p where p.id=order_id
   and p.status in ('verified','completed')
   and (p.completed_at is null or now()<p.completed_at+interval '48 hours'))
 and not public.ebook_is_owner()
);

-- Existing private storage bucket remains private; reapply participant-only access.
drop policy if exists "Lyrics order participants read chat attachments" on storage.objects;
create policy "Lyrics order participants read chat attachments" on storage.objects
for select to authenticated
using(bucket_id='ebook-lyrics-order-chat'
 and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
 and (public.ebook_lyrics_chat_participant(((storage.foldername(name))[1])::uuid) or public.ebook_is_owner()));
drop policy if exists "Lyrics order participants upload chat attachments" on storage.objects;
create policy "Lyrics order participants upload chat attachments" on storage.objects
for insert to authenticated
with check(bucket_id='ebook-lyrics-order-chat'
 and owner_id=(select auth.uid()::text)
 and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
 and public.ebook_lyrics_chat_participant(((storage.foldername(name))[1])::uuid)
 and exists(select 1 from public.ebook_payments p where p.id=((storage.foldername(name))[1])::uuid
   and p.status in ('verified','completed')
   and (p.completed_at is null or now()<p.completed_at+interval '48 hours')));

-- Buyer requests and seller confirmations for revisions / permanent store removal.
create table if not exists public.ebook_order_chat_requests(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.ebook_payments(id) on delete cascade,
 requester_id uuid not null references auth.users(id) on delete restrict,
 request_type text not null check(request_type in ('remove_from_store','revision')),
 details text not null default '',
 status text not null default 'requested' check(status in ('requested','completed')),
 seller_note text not null default '',
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
create index if not exists ebook_order_chat_requests_order_created_idx
 on public.ebook_order_chat_requests(order_id,created_at desc);
alter table public.ebook_order_chat_requests enable row level security;
revoke all on public.ebook_order_chat_requests from anon,authenticated;
grant select on public.ebook_order_chat_requests to authenticated;
drop policy if exists "Order participants read their chat requests" on public.ebook_order_chat_requests;
create policy "Order participants read their chat requests"
on public.ebook_order_chat_requests for select to authenticated
using(public.ebook_lyrics_chat_participant(order_id));

create or replace function public.ebook_create_order_chat_request(
 p_order_id uuid,p_request_type text,p_details text default ''
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_request_id uuid; v_payment public.ebook_payments%rowtype;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 if p_request_type not in ('remove_from_store','revision') then raise exception 'Invalid request type'; end if;
 select * into v_payment from public.ebook_payments where id=p_order_id for share;
 if not found or v_payment.user_id<>(select auth.uid()) or v_payment.status not in ('verified','completed') then
  raise exception 'Only the buyer of a verified order can request a revision or store removal.';
 end if;
 if length(trim(coalesce(p_details,'')))>1500 then raise exception 'Request details are too long.'; end if;
 insert into public.ebook_order_chat_requests(order_id,requester_id,request_type,details)
 values(p_order_id,(select auth.uid()),p_request_type,trim(coalesce(p_details,'')))
 returning id into v_request_id;
 return v_request_id;
end;
$$;
revoke all on function public.ebook_create_order_chat_request(uuid,text,text) from public,anon;
grant execute on function public.ebook_create_order_chat_request(uuid,text,text) to authenticated;

create or replace function public.ebook_seller_complete_order_chat_request(
 p_request_id uuid,p_remove_from_store boolean default false,p_note text default ''
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_req public.ebook_order_chat_requests%rowtype; v_seller_id uuid; v_book_id text;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 select r.* into v_req from public.ebook_order_chat_requests r
 join public.ebook_payments p on p.id=r.order_id
 where r.id=p_request_id for update of r;
 if not found then raise exception 'Request not found'; end if;
 select p.seller_id,p.book_id into v_seller_id,v_book_id
 from public.ebook_payments p where p.id=v_req.order_id;
 if not exists(select 1 from public.ebook_seller_profiles s
   where s.id=v_seller_id and s.user_id=(select auth.uid())) then
  raise exception 'Only this order seller can complete the request.' using errcode='42501';
 end if;
 if v_req.status<>'requested' then raise exception 'This request is already completed.'; end if;
 if v_req.request_type='remove_from_store' then
  if not p_remove_from_store then raise exception 'Buyer requested permanent store removal; confirm removal to complete.'; end if;
  update public.ebook_seller_books set status='removed'
   where id=v_book_id and seller_id=v_seller_id and status in ('approved','paused','sold');
  if not found then raise exception 'The purchased item could not be removed from the store.'; end if;
 elsif p_remove_from_store then
  raise exception 'A revision request cannot remove the item from the store.';
 end if;
 update public.ebook_order_chat_requests
 set status='completed',seller_note=left(trim(coalesce(p_note,'')),1000),completed_at=now()
 where id=p_request_id;
 return jsonb_build_object('ok',true,'removed_from_store',v_req.request_type='remove_from_store');
end;
$$;
revoke all on function public.ebook_seller_complete_order_chat_request(uuid,boolean,text) from public,anon;
grant execute on function public.ebook_seller_complete_order_chat_request(uuid,boolean,text) to authenticated;
