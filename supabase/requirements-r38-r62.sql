-- MyTexture: routine reminders, refund audit, security hardening and retention.
-- Run after schema.sql and stripe-payment-before-acceptance.sql.

-- R44: keep a private, auditable record of Stripe refund attempts.
alter table public.appointments
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'processing', 'pending', 'succeeded', 'failed')),
  add column if not exists refunded_at timestamptz;

alter table public.appointments
  drop constraint if exists appointments_payment_status_check,
  add constraint appointments_payment_status_check
    check (payment_status in ('pendiente', 'pagado', 'fallido', 'reembolsado'));

alter table public.routines
  add column if not exists reminder_weekday smallint
    check (reminder_weekday is null or reminder_weekday between 0 and 6);

create table if not exists public.appointment_refund_attempts (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('processing', 'pending', 'succeeded', 'failed')),
  stripe_refund_id text unique,
  amount_cents integer not null check (amount_cents > 0),
  reason text not null check (reason in ('requested_by_customer', 'duplicate', 'fraudulent')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists appointment_refund_attempts_appointment_created
  on public.appointment_refund_attempts (appointment_id, created_at desc);
create unique index if not exists appointment_refund_attempts_one_active
  on public.appointment_refund_attempts (appointment_id)
  where status in ('processing', 'pending', 'succeeded');

alter table public.appointment_refund_attempts enable row level security;
revoke all on public.appointment_refund_attempts from public, anon, authenticated;
grant select, insert, update on public.appointment_refund_attempts to service_role;

-- R58: enforce private image storage and the app's existing 5 MB image limit.
update storage.buckets
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'mytexture-private';

-- R62: failed or abandoned AI requests are not useful and are removed after 30 days.
-- Completed conversations and user-owned records remain until the user deletes them
-- or closes their account. Account deletion already removes the user's private files.
create or replace function public.purge_expired_failed_ai_requests()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed_count bigint;
begin
  delete from public.ai_requests
  where status in ('failed', 'pending')
    and created_at < now() - interval '30 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end;
$$;

revoke all on function public.purge_expired_failed_ai_requests() from public, anon, authenticated;
grant execute on function public.purge_expired_failed_ai_requests() to service_role;

notify pgrst, 'reload schema';
