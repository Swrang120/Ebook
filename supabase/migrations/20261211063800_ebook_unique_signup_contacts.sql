
create table if not exists public.ebook_user_contacts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  mobile_number text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists ebook_user_contacts_email_unique
  on public.ebook_user_contacts (lower(email));
create unique index if not exists ebook_user_contacts_mobile_unique
  on public.ebook_user_contacts (mobile_number);

alter table public.ebook_user_contacts enable row level security;
revoke all on table public.ebook_user_contacts from anon, authenticated;
grant all on table public.ebook_user_contacts to service_role;

insert into public.ebook_user_contacts (user_id, email, mobile_number)
select
  u.id,
  lower(u.email),
  case
    when length(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g')) = 10
      then '91' || regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g')
    when length(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g')) = 11
         and left(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g'), 1) = '0'
      then '91' || right(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g'), 10)
    else regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g')
  end
from auth.users u
where u.email is not null
  and length(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile', u.phone, ''), '\D', '', 'g')) between 10 and 15
on conflict (user_id) do update
set email = excluded.email, mobile_number = excluded.mobile_number;
