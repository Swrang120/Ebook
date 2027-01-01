create or replace function public.ebook_available_tokens(p_user_id uuid)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'Not authorized to view this token balance' using errcode='42501';
  end if;
  return greatest(
    coalesce((select sum(case when l.entry_type='credit' then l.amount else -l.amount end)
      from public.ebook_earning_token_ledger l where l.user_id=p_user_id),0)
    - coalesce((select sum(r.amount) from public.ebook_token_reservations r
      where r.user_id=p_user_id and r.state='reserved'),0), 0
  )::numeric(12,2);
end;
$$;
revoke all on function public.ebook_available_tokens(uuid) from public;
grant execute on function public.ebook_available_tokens(uuid) to authenticated;
