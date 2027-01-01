-- Permit a message to contain both text and one validated attachment.
alter table public.ebook_lyrics_order_messages
drop constraint if exists ebook_lyrics_message_payload_check;
alter table public.ebook_lyrics_order_messages
add constraint ebook_lyrics_message_payload_check check (
 (message_type='text' and length(btrim(body)) between 1 and 2000 and attachment_path is null
   and attachment_name is null and attachment_mime is null and attachment_size is null)
 or
 (message_type in ('audio','file') and length(btrim(body))<=2000 and attachment_path is not null
   and attachment_name is not null and attachment_mime is not null
   and attachment_size between 1 and 5242880)
);
