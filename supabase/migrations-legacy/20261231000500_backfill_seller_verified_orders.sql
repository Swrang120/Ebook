-- Backfill seller ownership for historical verified seller-book purchases.
-- The seller id is the seller-profile primary key used by existing order-ledger rows.
update public.ebook_payments p
set seller_id=b.seller_id
from public.ebook_seller_books b
where p.book_id=b.id
  and p.seller_id is null
  and p.status in ('verified','completed');

create index if not exists ebook_payments_seller_status_created_idx
 on public.ebook_payments(seller_id,status,created_at desc);
