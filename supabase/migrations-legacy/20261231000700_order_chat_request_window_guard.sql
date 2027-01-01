-- Enforce the same 48-hour post-completion window for creating buyer requests.
create or replace function public.ebook_create_order_chat_request(
 p_order_id uuid,p_request_type text,p_details text default ''
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_request_id uuid; v_payment public.ebook_payments%rowtype; v_text text;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
 if p_request_type not in ('remove_from_store','revision') then raise exception 'Invalid request type'; end if;
 v_text:=lower(trim(coalesce(p_details,'')));
 if length(v_text)>1500 then raise exception 'Request details are too long.'; end if;
 if v_text ~ '[0-9][0-9 .()+-]{7,}[0-9]'
    or v_text ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or v_text ~ '(^|[[:space:]])@[a-z0-9_.]{2,30}'
    or v_text ~ '(https?://|www\.|wa\.me|whatsapp|telegram|t\.me|instagram|instagr\.am|facebook|fb\.com|messenger|snapchat|discord\.gg|twitter\.com|x\.com|youtube\.com|tiktok\.com)'
    or v_text ~ '(^|[[:space:]])([a-z0-9-]+\.)+(com|net|org|in|io|co|me|app|dev|xyz)(/[^[:space:]]*)?([[:space:]]|$)' then
  raise exception 'Phone, email, social handles and external links are blocked in order requests.';
 end if;
 select * into v_payment from public.ebook_payments where id=p_order_id for share;
 if not found or v_payment.user_id<>(select auth.uid())
    or v_payment.status not in ('verified','completed')
    or (v_payment.completed_at is not null and now()>=v_payment.completed_at+interval '48 hours') then
  raise exception 'Only the buyer can create a request during the verified order chat window.';
 end if;
 insert into public.ebook_order_chat_requests(order_id,requester_id,request_type,details)
 values(p_order_id,(select auth.uid()),p_request_type,v_text)
 returning id into v_request_id;
 return v_request_id;
end;
$$;
revoke all on function public.ebook_create_order_chat_request(uuid,text,text) from public,anon;
grant execute on function public.ebook_create_order_chat_request(uuid,text,text) to authenticated;
