alter table public.ebook_seller_applications
 add column if not exists payment_utr text,
 add column if not exists payment_transaction_at timestamptz,
 add column if not exists payment_screenshot_path text,
 add column if not exists payment_upi_app text,
 add column if not exists payment_receiver_upi_id text;
create unique index if not exists ebook_seller_applications_payment_utr_uidx on public.ebook_seller_applications(payment_utr) where payment_utr is not null;
