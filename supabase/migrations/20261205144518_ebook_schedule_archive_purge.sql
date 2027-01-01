
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule(
  'ebook-library-archive-purge',
  '15 0 * * *',
  'select public.ebook_purge_expired_entitlements();'
);
