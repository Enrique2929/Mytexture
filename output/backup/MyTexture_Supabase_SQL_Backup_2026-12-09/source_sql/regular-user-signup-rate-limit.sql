-- Run this once in Supabase SQL Editor before deploying register-regular-user.
create table if not exists public.regular_user_signup_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);

create index if not exists regular_user_signup_limits_window_idx
  on public.regular_user_signup_limits (window_started_at);

alter table public.regular_user_signup_limits enable row level security;
revoke all on public.regular_user_signup_limits from anon, authenticated;

create or replace function public.consume_regular_user_signup_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_time_utc timestamptz := clock_timestamp();
  started_at timestamptz;
  attempt_count integer;
begin
  if p_ip_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  insert into public.regular_user_signup_limits (ip_hash, window_started_at, attempts)
  values (p_ip_hash, current_time_utc, 1)
  on conflict (ip_hash) do nothing;

  select limits.window_started_at, limits.attempts
    into started_at, attempt_count
    from public.regular_user_signup_limits as limits
    where limits.ip_hash = p_ip_hash
    for update;

  if started_at <= current_time_utc - interval '1 hour' then
    update public.regular_user_signup_limits
      set window_started_at = current_time_utc, attempts = 1
      where ip_hash = p_ip_hash;
  elsif attempt_count >= 5 then
    return false;
  else
    update public.regular_user_signup_limits
      set attempts = attempts + 1
      where ip_hash = p_ip_hash;
  end if;

  delete from public.regular_user_signup_limits
    where window_started_at < current_time_utc - interval '2 days';

  return true;
end;
$$;

revoke all on function public.consume_regular_user_signup_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_regular_user_signup_attempt(text) to service_role;
