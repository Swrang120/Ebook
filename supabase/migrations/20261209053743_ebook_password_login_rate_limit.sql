-- EBOOK LEARN: lock password sign-in after 5 failed attempts for 15 minutes.
create table if not exists public.ebook_password_login_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.ebook_password_login_attempts enable row level security;
revoke all on table public.ebook_password_login_attempts from public, anon, authenticated, authenticator;
grant usage on schema public to supabase_auth_admin;

create or replace function public.ebook_password_verification_hook(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_valid boolean;
  v_attempts integer;
  v_window_started timestamptz;
  v_locked_until timestamptz;
begin
  v_user_id := nullif(event->>'user_id', '')::uuid;
  v_valid := coalesce((event->>'valid')::boolean, false);

  if v_user_id is null then
    return jsonb_build_object('decision', 'continue');
  end if;

  insert into public.ebook_password_login_attempts(user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select failed_attempts, window_started_at, locked_until
    into v_attempts, v_window_started, v_locked_until
  from public.ebook_password_login_attempts
  where user_id = v_user_id
  for update;

  if v_locked_until is not null and v_locked_until > now() then
    return jsonb_build_object(
      'decision', 'reject',
      'message', 'Too many failed login attempts. Please try again after 15 minutes.',
      'should_logout_user', false
    );
  end if;

  if v_valid then
    delete from public.ebook_password_login_attempts where user_id = v_user_id;
    return jsonb_build_object('decision', 'continue');
  end if;

  if v_window_started <= now() - interval '15 minutes' then
    v_attempts := 0;
  end if;

  v_attempts := v_attempts + 1;

  update public.ebook_password_login_attempts
  set failed_attempts = v_attempts,
      window_started_at = case
        when v_window_started <= now() - interval '15 minutes' then now()
        else v_window_started
      end,
      locked_until = case when v_attempts >= 5 then now() + interval '15 minutes' else null end,
      updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object('decision', 'continue');
end;
$$;

revoke all on function public.ebook_password_verification_hook(jsonb) from public, anon, authenticated, authenticator;
grant execute on function public.ebook_password_verification_hook(jsonb) to supabase_auth_admin;
