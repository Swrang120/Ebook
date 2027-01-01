create table if not exists public.ebook_guardian_consent (
    guardian_user_id uuid primary key references auth.users(id) on delete cascade,
    consent_version text not null default 'guardian-consent-v1',
    relationship text not null check (relationship in ('parent_authorized_adult')),
    consented_at timestamptz not null default now()
  );
  alter table public.ebook_guardian_consent enable row level security;
  grant select, insert on public.ebook_guardian_consent to authenticated;
  create policy "Guardian can read own consent" on public.ebook_guardian_consent
    for select to authenticated using ((select auth.uid()) = guardian_user_id);
  create policy "Guardian can submit own consent once" on public.ebook_guardian_consent
    for insert to authenticated with check ((select auth.uid()) = guardian_user_id);
  comment on table public.ebook_guardian_consent is 'Self-attested guardian consent acknowledgment only; not identity verification and grants no admin or financial permissions.';