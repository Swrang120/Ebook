-- Allow a comment's author or the verified EBOOK LEARN owner to remove comments.
grant delete on table public.knowledge_post_comments to authenticated;

drop policy if exists "Comment authors or owner can delete comments" on public.knowledge_post_comments;
create policy "Comment authors or owner can delete comments"
on public.knowledge_post_comments
for delete
to authenticated
using (
  author_id = (select auth.uid())
  or public.ebook_is_owner()
);
