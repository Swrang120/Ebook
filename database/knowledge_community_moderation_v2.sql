-- Community moderation v2: post pre-check support, per-post hiding, and silent comment removal.
-- No user account is ever disabled or strike-blocked by this migration.

alter table public.knowledge_posts
  add column if not exists moderation_hidden boolean not null default false;

-- Clear any old posting lock left by the retired 3-strike system.
update public.knowledge_moderation_status
   set posting_disabled = false,
       updated_at = now()
 where posting_disabled = true;

create or replace function private.guard_knowledge_community_content()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_text text;
  v_bad boolean := false;
begin
  v_user_id := auth.uid();

  if v_user_id is null or v_user_id <> new.author_id then
    raise exception 'Community author authentication mismatch.' using errcode = '42501';
  end if;

  if tg_table_name = 'knowledge_posts' then
    v_text := coalesce(new.content_text, '') || ' ' || coalesce(new.content_html, '');
  else
    v_text := coalesce(new.body, '');
  end if;

  v_text := lower(regexp_replace(coalesce(v_text, ''), '<[^>]*>', ' ', 'g'));
  v_text := regexp_replace(v_text, '[[:cntrl:]]+', ' ', 'g');

  if v_text ~* '(^|[^[:alnum:]_])(https?://|www[.])'
     or v_text ~* '(^|[^[:alnum:]_])[[:alnum:]-]+[.](com|in|net|org|co|io|me|biz|info|app|dev)([/?:#[:space:]]|$)' then
    v_bad := true;
  end if;

  if v_text ~ '(^|[^0-9])((\+?91)[[:space:]-]*)?[6-9][0-9]([[:space:]-]*[0-9]){8}([^0-9]|$)' then
    v_bad := true;
  end if;

  if v_text ~* '(^|[^[:alnum:]_])(fuck|fucking|motherfucker|shit|bullshit|bitch|bitches|asshole|bastard|dickhead|whore|slut|cunt|madarchod|behenchod|bhosdike|chutiya|gandu|gaand|harami|randi|kamina|kamini)([^[:alnum:]_]|$)'
     or v_text ~ '(^|[[:space:][:punct:]])(मादरचोद|बहनचोद|भोसड़ी|चूतिया|गांडू|हरामी|रंडी|कमीना|कमीनी)([[:space:][:punct:]]|$)' then
    v_bad := true;
  end if;

  if v_text ~* '(send|share|give|tell)[[:space:]]+(me[[:space:]]+)?(your[[:space:]]+)?(otp|upi[[:space:]]*pin|password|bank[[:space:]]+details)'
     or v_text ~* '(double[[:space:]]+your[[:space:]]+money|guaranteed[[:space:]]+returns?|click[[:space:]]+here[[:space:]]+to[[:space:]]+claim|claim[[:space:]]+your[[:space:]]+prize|pay[[:space:]]+registration[[:space:]]+fee[[:space:]]+to[[:space:]]+win)' then
    v_bad := true;
  end if;

  if v_bad then
    if tg_table_name = 'knowledge_posts' then
      if tg_op = 'UPDATE' then
        new.moderation_hidden := true;
        return new;
      end if;
      -- Invalid new posts are rejected before publication.
      return null;
    end if;
    -- Invalid comments and author replies are silently discarded.
    return null;
  end if;

  if tg_table_name = 'knowledge_posts' then
    new.moderation_hidden := false;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_knowledge_community_content() from public, anon, authenticated;

drop trigger if exists knowledge_posts_moderation_guard on public.knowledge_posts;
create trigger knowledge_posts_moderation_guard
before insert or update of content_html, content_text, author_id
on public.knowledge_posts
for each row execute function private.guard_knowledge_community_content();

drop trigger if exists knowledge_comments_moderation_guard on public.knowledge_post_comments;
create trigger knowledge_comments_moderation_guard
before insert or update of body, author_id
on public.knowledge_post_comments
for each row execute function private.guard_knowledge_community_content();

drop trigger if exists knowledge_author_replies_moderation_guard on public.knowledge_author_replies;
create trigger knowledge_author_replies_moderation_guard
before insert or update of body, author_id
on public.knowledge_author_replies
for each row execute function private.guard_knowledge_community_content();
