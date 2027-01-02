
create table if not exists public.user_notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null,
 message text not null,
 type text not null default 'info' check (type in ('success','warning','error','info','gold')),
 is_read boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_created_idx on public.user_notifications(user_id, created_at desc);
create index if not exists user_notifications_unread_idx on public.user_notifications(user_id) where is_read = false;
alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from anon, public;
grant select on public.user_notifications to authenticated;
grant update(is_read) on public.user_notifications to authenticated;
drop policy if exists "Users read own notifications" on public.user_notifications;
create policy "Users read own notifications" on public.user_notifications for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users mark own notifications read" on public.user_notifications;
create policy "Users mark own notifications read" on public.user_notifications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create or replace function public.ebook_notify_user(p_user_id uuid,p_title text,p_message text,p_type text default 'info')
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if p_user_id is null or coalesce(trim(p_message),'') = '' then return; end if;
 insert into public.user_notifications(user_id,title,message,type)
 values(p_user_id,left(coalesce(nullif(trim(p_title),''),'EBOOK LEARN Update'),120),left(p_message,3000),
 case when p_type in ('success','warning','error','info','gold') then p_type else 'info' end);
end;
$$;
revoke all on function public.ebook_notify_user(uuid,text,text,text) from public, anon, authenticated;

create or replace function public.ebook_notify_book_status_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_title text; v_reason text;
begin
 if new.status is not distinct from old.status then return new; end if;
 select sp.user_id into v_user from public.ebook_seller_profiles sp where sp.id=new.seller_id;
 v_title := coalesce(nullif(new.title,''),'your book');
 v_reason := coalesce(nullif(trim(new.review_note),''),'No additional reason was provided.');
 if new.status='approved' then
  perform public.ebook_notify_user(v_user,'Book Approved','🎉 Congratulations! आपकी किताब '''||v_title||''' अप्रूव हो गई है और अब EBOOK LEARN स्टोर पर लाइव है।','success');
 elsif new.status='rejected' then
  perform public.ebook_notify_user(v_user,'Book Rejected','⚠️ आपकी किताब '''||v_title||''' को रिव्यू के बाद रिजेक्ट / टेक-डाउन कर दिया गया है। कारण: '||v_reason,'warning');
 elsif new.status='suspended' then
  perform public.ebook_notify_user(v_user,'Book Taken Down','⚠️ आपकी किताब '''||v_title||''' को रिव्यू के बाद रिजेक्ट / टेक-डाउन कर दिया गया है। कारण: '||v_reason,'warning');
 end if;
 return new;
end;
$$;
drop trigger if exists ebook_notify_book_status_change on public.ebook_seller_books;
create trigger ebook_notify_book_status_change after update of status on public.ebook_seller_books for each row execute function public.ebook_notify_book_status_change();

create or replace function public.ebook_notify_withdrawal_status_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_note text;
begin
 if new.status is not distinct from old.status then return new; end if;
 select sp.user_id into v_user from public.ebook_seller_profiles sp where sp.id=new.seller_id;
 v_note := coalesce(nullif(trim(new.admin_note),''),'No additional reason was provided.');
 if new.status='approved' then
  perform public.ebook_notify_user(v_user,'Withdrawal Successful','💰 Withdrawal Successful! आपकी ₹'||to_char(new.amount,'FM999999990.00')||' की विथड्रॉल रिक्वेस्ट अप्रूव कर दी गई है और राशि आपके बैंक खाते में भेज दी गई है।','success');
 elsif new.status='rejected' then
  perform public.ebook_notify_user(v_user,'Withdrawal Rejected','❌ आपकी ₹'||to_char(new.amount,'FM999999990.00')||' की विथड्रॉल रिक्वेस्ट रिजेक्ट कर दी गई है। कारण: '||v_note,'error');
 end if;
 return new;
end;
$$;
drop trigger if exists ebook_notify_withdrawal_status_change on public.ebook_seller_withdrawals;
create trigger ebook_notify_withdrawal_status_change after update of status on public.ebook_seller_withdrawals for each row execute function public.ebook_notify_withdrawal_status_change();

create or replace function public.ebook_notify_seller_status_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 if new.status is distinct from old.status then
  if new.status='suspended' then
   perform public.ebook_notify_user(new.user_id,'Seller Account Suspended','🚫 आपका Seller Account अस्थायी रूप से सस्पेंड कर दिया गया है। अधिक जानकारी के लिए Help & Support से संपर्क करें।','error');
  elsif new.status='active' and old.status='suspended' then
   perform public.ebook_notify_user(new.user_id,'Seller Account Restored','✨ आपका Seller Account फिर से एक्टिवेट (Restore) कर दिया गया है।','success');
  end if;
 end if;
 return new;
end;
$$;
drop trigger if exists ebook_notify_seller_status_change on public.ebook_seller_profiles;
create trigger ebook_notify_seller_status_change after update of status on public.ebook_seller_profiles for each row execute function public.ebook_notify_seller_status_change();

create or replace function public.ebook_notify_seller_application_approval()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 if new.application_status='approved' and old.application_status is distinct from new.application_status then
  perform public.ebook_notify_user(new.user_id,'Seller Account Approved','✅ Congratulations! आपका Seller Account अप्रूव हो गया है। अब आप अपनी किताबें पब्लिश कर सकते हैं और 70% रॉयल्टी कमा सकते हैं।','success');
 end if;
 return new;
end;
$$;
drop trigger if exists ebook_notify_seller_application_approval on public.ebook_seller_applications;
create trigger ebook_notify_seller_application_approval after update of application_status on public.ebook_seller_applications for each row execute function public.ebook_notify_seller_application_approval();

create or replace function public.ebook_notify_payment_verified()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_title text;
begin
 if new.status='verified' and old.status is distinct from new.status then
  select title into v_title from public.ebook_seller_books where id=new.book_id limit 1;
  perform public.ebook_notify_user(new.user_id,'Book Purchase Approved','📚 आपका पेमेंट वेरिफाई हो गया है! '''||coalesce(v_title,new.book_id,'your book')||''' अब आपकी लाइब्रेरी में अनलॉक कर दी गई है।','success');
 end if;
 return new;
end;
$$;
drop trigger if exists ebook_notify_payment_verified on public.ebook_payments;
create trigger ebook_notify_payment_verified after update of status on public.ebook_payments for each row execute function public.ebook_notify_payment_verified();

revoke all on function public.ebook_notify_book_status_change() from public, anon, authenticated;
revoke all on function public.ebook_notify_payment_verified() from public, anon, authenticated;
revoke all on function public.ebook_notify_seller_application_approval() from public, anon, authenticated;
revoke all on function public.ebook_notify_seller_status_change() from public, anon, authenticated;
revoke all on function public.ebook_notify_withdrawal_status_change() from public, anon, authenticated;

do $
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_notifications') then
  alter publication supabase_realtime add table public.user_notifications;
 end if;
end;
$$;
