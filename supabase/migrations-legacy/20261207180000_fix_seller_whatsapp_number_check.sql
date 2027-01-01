-- Fix the WhatsApp number check: the old pattern was double-escaped and
-- incorrectly required a literal backslash before an optional plus sign.
alter table public.ebook_seller_applications
  drop constraint if exists ebook_seller_applications_whatsapp_number_check;

alter table public.ebook_seller_applications
  add constraint ebook_seller_applications_whatsapp_number_check
  check (whatsapp_number ~ $re$^\+?[0-9]{10,15}$re$);
