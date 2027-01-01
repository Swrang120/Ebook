
create table if not exists public.ebook_book_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  status text not null default 'active' check (status in ('active','revoked')),
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (user_id, book_id)
);
alter table public.ebook_book_entitlements enable row level security;
drop policy if exists "Users can view their own active book access" on public.ebook_book_entitlements;
create policy "Users can view their own active book access"
on public.ebook_book_entitlements for select to authenticated
using (user_id = (select auth.uid()));
revoke insert, update, delete on public.ebook_book_entitlements from anon, authenticated;
grant select on public.ebook_book_entitlements to authenticated;

create table if not exists public.ebook_annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  kind text not null check (kind in ('highlight','bookmark')),
  page_number integer not null check (page_number >= 1),
  quote text not null default '',
  prefix text not null default '',
  suffix text not null default '',
  color text not null default 'yellow' check (color in ('yellow','purple','blue','green','pink')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ebook_annotations_user_book_page_idx
on public.ebook_annotations(user_id, book_id, page_number);
alter table public.ebook_annotations enable row level security;
drop policy if exists "Active book owners can read annotations" on public.ebook_annotations;
drop policy if exists "Active book owners can add annotations" on public.ebook_annotations;
drop policy if exists "Active book owners can edit annotations" on public.ebook_annotations;
drop policy if exists "Active book owners can delete annotations" on public.ebook_annotations;
create policy "Active book owners can read annotations"
on public.ebook_annotations for select to authenticated
using (
 user_id = (select auth.uid()) and exists (
  select 1 from public.ebook_book_entitlements e
  where e.user_id = (select auth.uid()) and e.book_id = ebook_annotations.book_id
   and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
 )
);
create policy "Active book owners can add annotations"
on public.ebook_annotations for insert to authenticated
with check (
 user_id = (select auth.uid()) and exists (
  select 1 from public.ebook_book_entitlements e
  where e.user_id = (select auth.uid()) and e.book_id = ebook_annotations.book_id
   and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
 )
);
create policy "Active book owners can edit annotations"
on public.ebook_annotations for update to authenticated
using (
 user_id = (select auth.uid()) and exists (
  select 1 from public.ebook_book_entitlements e
  where e.user_id = (select auth.uid()) and e.book_id = ebook_annotations.book_id
   and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
 )
)
with check (
 user_id = (select auth.uid()) and exists (
  select 1 from public.ebook_book_entitlements e
  where e.user_id = (select auth.uid()) and e.book_id = ebook_annotations.book_id
   and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
 )
);
create policy "Active book owners can delete annotations"
on public.ebook_annotations for delete to authenticated
using (
 user_id = (select auth.uid()) and exists (
  select 1 from public.ebook_book_entitlements e
  where e.user_id = (select auth.uid()) and e.book_id = ebook_annotations.book_id
   and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
 )
);
grant select, insert, update, delete on public.ebook_annotations to authenticated;
