create table if not exists public.ebook_email_otps (
  email text not null,
  purpose text not null check (purpose in ('signup','reset')),
  code_hash text not null,
  payload_ciphertext text,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (email, purpose)
);
alter table public.ebook_email_otps enable row level security;
revoke all on table public.ebook_email_otps from anon, authenticated;
grant all on table public.ebook_email_otps to service_role;
