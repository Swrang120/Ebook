create table if not exists public.ebook_support_tickets (
 id uuid primary key default gen_random_uuid(),
 ticket_number text not null unique,
 user_id uuid null references auth.users(id) on delete set null,
 customer_name text not null,
 customer_email text not null,
 category text not null check (category in ('Payment / Order','Book Access','Seller Account','Technical Bug','Other')),
 subject text not null,
 message text not null,
 attachment_path text null,
 status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
 created_at timestamptz not null default now()
);
create index if not exists ebook_support_tickets_created_at_idx on public.ebook_support_tickets(created_at desc);
alter table public.ebook_support_tickets enable row level security;
revoke all on public.ebook_support_tickets from anon, authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('ebook-support-attachments','ebook-support-attachments',false,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=3145728,allowed_mime_types=array['image/jpeg','image/png','image/webp'];