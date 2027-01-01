-- Cover the sender foreign key for user/account cleanup and sender-specific lookups.
create index if not exists ebook_lyrics_order_messages_sender_idx
on public.ebook_lyrics_order_messages(sender_id);
