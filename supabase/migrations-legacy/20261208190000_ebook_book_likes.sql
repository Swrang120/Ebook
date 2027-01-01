-- Public likes for published creator books. One like per signed-in reader per book.
create table if not exists public.ebook_book_likes (
  id uuid primary key default gen_random_uuid(),
  book_id text not null references public.ebook_seller_books(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(book_id,user_id)
);
create index if not exists ebook_book_likes_book_id_idx on public.ebook_book_likes(book_id);
alter table public.ebook_book_likes enable row level security;
drop policy if exists "Anyone can read published book likes" on public.ebook_book_likes;
create policy "Anyone can read published book likes" on public.ebook_book_likes for select to anon,authenticated using (
 exists(select 1 from public.ebook_seller_books b where b.id=book_id and b.status='approved')
);
drop policy if exists "Readers can like published books" on public.ebook_book_likes;
create policy "Readers can like published books" on public.ebook_book_likes for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.ebook_seller_books b where b.id=book_id and b.status='approved')
);
drop policy if exists "Readers can remove own likes" on public.ebook_book_likes;
create policy "Readers can remove own likes" on public.ebook_book_likes for delete to authenticated using (user_id=auth.uid());
grant select on public.ebook_book_likes to anon,authenticated;
grant insert,delete on public.ebook_book_likes to authenticated;
