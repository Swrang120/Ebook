-- Allow the authenticated site owner to inspect private chat attachments for disputes.
drop policy if exists "Lyrics chat attachments owner dispute read" on storage.objects;
create policy "Lyrics chat attachments owner dispute read" on storage.objects
for select to authenticated
using (bucket_id='ebook-lyrics-order-chat' and public.ebook_is_owner());

-- Do not allow contact details to be smuggled through attachment filenames.
create or replace function public.ebook_lyrics_chat_contact_guard()
returns trigger language plpgsql set search_path=''
as $$
declare v_text text;
begin
 v_text := lower(coalesce(new.body,'')||' '||coalesce(new.attachment_name,''));
 if v_text ~ '[0-9][0-9 .()+-]{7,}[0-9]'
    or v_text ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or v_text ~ '(whats[[:space:]]?app|whatsapp|wa\.me|telegram|instagram|insta[[:space:]]?gram|\+91|call me|phone number|mobile number)' then
   raise exception 'Contact details and off-platform contact requests are not allowed in order chat.';
 end if;
 return new;
end;
$$;
revoke all on function public.ebook_lyrics_chat_contact_guard() from public,anon,authenticated;
