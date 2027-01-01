
create schema if not exists private;

create table if not exists public.knowledge_moderation_status (
  user_id uuid primary key references auth.users(id) on delete cascade,
  warning_count integer not null default 0 check (warning_count >= 0),
  posting_disabled boolean not null default false,
  last_violation_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.knowledge_moderation_status enable row level security;
revoke all on public.knowledge_moderation_status from anon, authenticated;
grant select on public.knowledge_moderation_status to authenticated;
drop policy if exists "Users read own community moderation status" on public.knowledge_moderation_status;
create policy "Users read own community moderation status"
on public.knowledge_moderation_status for select to authenticated
using ((select auth.uid()) = user_id);

create or replace function private.guard_knowledge_community_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_text text;
  v_status public.knowledge_moderation_status%rowtype;
  v_bad boolean := false;
begin
  v_user_id := auth.uid();

  if v_user_id is null or v_user_id <> new.author_id then
    raise exception 'Community author authentication mismatch.' using errcode = '42501';
  end if;

  insert into public.knowledge_moderation_status(user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select * into v_status
  from public.knowledge_moderation_status
  where user_id = v_user_id
  for update;

  if v_status.posting_disabled then
    return null;
  end if;

  if tg_table_name = 'knowledge_posts' then
    v_text := coalesce(new.content_text, '') || ' ' || coalesce(new.content_html, '');
  else
    v_text := coalesce(new.body, '');
  end if;

  v_text := lower(regexp_replace(coalesce(v_text, ''), '<[^>]*>', ' ', 'g'));
  v_text := regexp_replace(v_text, '[[:cntrl:]]+', ' ', 'g');

  -- External URLs and domain-style links are not allowed in community content.
  if v_text ~* '(^|[^[:alnum:]_])(https?://|www[.])'
     or v_text ~* '(^|[^[:alnum:]_])[[:alnum:]-]+[.](com|in|net|org|co|io|me|biz|info|app|dev)([/?:#[:space:]]|$)' then
    v_bad := true;
  end if;

  -- Indian mobile numbers (including +91 and common separators) are blocked to reduce off-platform fraud.
  if v_text ~ '(^|[^0-9])((\+?91)[[:space:]-]*)?[6-9][0-9]([[:space:]-]*[0-9]){8}([^0-9]|$)' then
    v_bad := true;
  end if;

  -- Common English/Hinglish and Devanagari abusive terms. Word-boundary checks reduce false matches.
  if v_text ~* '(^|[^[:alnum:]_])(fuck|fucking|motherfucker|shit|bullshit|bitch|bitches|asshole|bastard|dickhead|whore|slut|cunt|madarchod|behenchod|bhosdike|chutiya|gandu|gaand|harami|randi|kamina|kamini)([^[:alnum:]_]|$)'
     or v_text ~ '(^|[[:space:][:punct:]])(मादरचोद|बहनचोद|भोसड़ी|चूतिया|गांडू|हरामी|रंडी|कमीना|कमीनी)([[:space:][:punct:]]|$)' then
    v_bad := true;
  end if;

  -- High-risk solicitation patterns, rather than blocking educational use of words like "fraud" or "scam".
  if v_text ~* '(send|share|give|tell)[[:space:]]+(me[[:space:]]+)?(your[[:space:]]+)?(otp|upi[[:space:]]*pin|password|bank[[:space:]]+details)'
     or v_text ~* '(double[[:space:]]+your[[:space:]]+money|guaranteed[[:space:]]+returns?|click[[:space:]]+here[[:space:]]+to[[:space:]]+claim|claim[[:space:]]+your[[:space:]]+prize|pay[[:space:]]+registration[[:space:]]+fee[[:space:]]+to[[:space:]]+win)' then
    v_bad := true;
  end if;

  if v_bad then
    update public.knowledge_moderation_status
       set warning_count = warning_count + 1,
           posting_disabled = (warning_count + 1 >= 3),
           last_violation_at = now(),
           updated_at = now()
     where user_id = v_user_id;
    return null;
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
