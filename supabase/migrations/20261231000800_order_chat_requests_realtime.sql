-- Enable realtime request updates; table RLS still filters rows to the two order participants.
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(select 1 from pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public'
        and tablename='ebook_order_chat_requests') then
  alter publication supabase_realtime add table public.ebook_order_chat_requests;
 end if;
end $$;
