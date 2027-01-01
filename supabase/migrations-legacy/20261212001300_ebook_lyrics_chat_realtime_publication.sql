-- Enable Postgres Changes notifications for private order chat messages.
alter publication supabase_realtime add table public.ebook_lyrics_order_messages;
