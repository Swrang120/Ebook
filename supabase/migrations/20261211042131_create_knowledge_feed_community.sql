
create table if not exists public.knowledge_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Reader',
  content_html text not null,
  content_text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists knowledge_posts_created_at_idx on public.knowledge_posts (created_at desc);
create index if not exists knowledge_posts_author_idx on public.knowledge_posts (author_id, created_at desc);

create table if not exists public.knowledge_post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.knowledge_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint knowledge_post_likes_post_user_key unique (post_id, user_id)
);
create index if not exists knowledge_post_likes_post_idx on public.knowledge_post_likes(post_id);

create table if not exists public.knowledge_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.knowledge_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Reader',
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists knowledge_post_comments_post_idx on public.knowledge_post_comments(post_id, created_at);

create table if not exists public.knowledge_author_replies (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null unique references public.knowledge_post_comments(id) on delete cascade,
  post_id uuid not null references public.knowledge_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists knowledge_author_replies_post_idx on public.knowledge_author_replies(post_id);

alter table public.knowledge_posts enable row level security;
alter table public.knowledge_post_likes enable row level security;
alter table public.knowledge_post_comments enable row level security;
alter table public.knowledge_author_replies enable row level security;

drop policy if exists "Knowledge posts are public to read" on public.knowledge_posts;
create policy "Knowledge posts are public to read" on public.knowledge_posts for select to anon, authenticated using (true);
drop policy if exists "Signed-in users create their own knowledge posts" on public.knowledge_posts;
create policy "Signed-in users create their own knowledge posts" on public.knowledge_posts for insert to authenticated with check ((select auth.uid()) = author_id);
drop policy if exists "Authors update their own knowledge posts" on public.knowledge_posts;
create policy "Authors update their own knowledge posts" on public.knowledge_posts for update to authenticated using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id);
drop policy if exists "Authors delete their own knowledge posts" on public.knowledge_posts;
create policy "Authors delete their own knowledge posts" on public.knowledge_posts for delete to authenticated using ((select auth.uid()) = author_id);

drop policy if exists "Knowledge likes are public to read" on public.knowledge_post_likes;
create policy "Knowledge likes are public to read" on public.knowledge_post_likes for select to anon, authenticated using (true);
drop policy if exists "Signed-in users like as themselves" on public.knowledge_post_likes;
create policy "Signed-in users like as themselves" on public.knowledge_post_likes for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users remove their own knowledge likes" on public.knowledge_post_likes;
create policy "Users remove their own knowledge likes" on public.knowledge_post_likes for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Knowledge comments are public to read" on public.knowledge_post_comments;
create policy "Knowledge comments are public to read" on public.knowledge_post_comments for select to anon, authenticated using (true);
drop policy if exists "Signed-in users create comments as themselves" on public.knowledge_post_comments;
create policy "Signed-in users create comments as themselves" on public.knowledge_post_comments for insert to authenticated with check ((select auth.uid()) = author_id);

drop policy if exists "Author replies are public to read" on public.knowledge_author_replies;
create policy "Author replies are public to read" on public.knowledge_author_replies for select to anon, authenticated using (true);
drop policy if exists "Only post authors can reply to comments" on public.knowledge_author_replies;
create policy "Only post authors can reply to comments" on public.knowledge_author_replies for insert to authenticated
with check (
  (select auth.uid()) = author_id
  and exists (
    select 1 from public.knowledge_posts p
    join public.knowledge_post_comments c on c.post_id = p.id
    where p.id = knowledge_author_replies.post_id
      and c.id = knowledge_author_replies.comment_id
      and p.author_id = (select auth.uid())
  )
);

grant select on public.knowledge_posts, public.knowledge_post_likes, public.knowledge_post_comments, public.knowledge_author_replies to anon, authenticated;
grant insert, update, delete on public.knowledge_posts to authenticated;
grant insert, delete on public.knowledge_post_likes to authenticated;
grant insert on public.knowledge_post_comments, public.knowledge_author_replies to authenticated;
