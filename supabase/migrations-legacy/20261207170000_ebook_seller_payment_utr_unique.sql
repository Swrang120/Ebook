-- Enforce one-time use of seller registration payment UTRs (case/space insensitive).
create unique index if not exists ebook_seller_applications_payment_utr_unique
on public.ebook_seller_applications (upper(regexp_replace(payment_utr, '\\s', '', 'g')))
where nullif(trim(payment_utr), '') is not null;
