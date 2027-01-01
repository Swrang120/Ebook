-- Require a general content-rights declaration on every new seller listing.
alter table public.ebook_seller_books
 add column if not exists content_rights_accepted boolean not null default false,
 add column if not exists content_rights_version text,
 add column if not exists content_rights_accepted_at timestamptz;

create or replace function public.ebook_require_content_rights_declaration()
returns trigger
language plpgsql
set search_path=''
as $$
begin
 if new.content_rights_accepted is distinct from true
    or new.content_rights_version is distinct from 'content-rights-v1'
    or new.content_rights_accepted_at is null then
   raise exception 'Please accept the EBOOK LEARN Content Rights and Copyright Declaration before submitting a listing.';
 end if;
 return new;
end;
$$;

drop trigger if exists ebook_require_content_rights_declaration on public.ebook_seller_books;
create trigger ebook_require_content_rights_declaration
before insert on public.ebook_seller_books
for each row execute function public.ebook_require_content_rights_declaration();

revoke all on function public.ebook_require_content_rights_declaration() from public,anon,authenticated;
