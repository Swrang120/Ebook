create table if not exists public.ebook_signup_verifications (
  email text primary key,
  full_name text not null,
  mobile text not null,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.ebook_signup_verifications enable row level security;
revoke all on public.ebook_signup_verifications from anon, authenticated;
grant all on public.ebook_signup_verifications to service_role;
create index if not exists ebook_signup_verifications_expires_at_idx
  on public.ebook_signup_verifications (expires_at);