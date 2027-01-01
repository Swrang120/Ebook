-- Reader annotations are private to their owner and deletable from every device.
alter table public.ebook_annotations enable row level security;
drop policy if exists "Users read own ebook annotations" on public.ebook_annotations;
drop policy if exists "Users insert own ebook annotations" on public.ebook_annotations;
drop policy if exists "Users update own ebook annotations" on public.ebook_annotations;
drop policy if exists "Users delete own ebook annotations" on public.ebook_annotations;
revoke all on table public.ebook_annotations from anon;
grant select, insert, update, delete on table public.ebook_annotations to authenticated;
create policy "Users read own ebook annotations" on public.ebook_annotations for select to authenticated using (user_id = (select auth.uid()));
create policy "Users insert own ebook annotations" on public.ebook_annotations for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users update own ebook annotations" on public.ebook_annotations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete own ebook annotations" on public.ebook_annotations for delete to authenticated using (user_id = (select auth.uid()));
