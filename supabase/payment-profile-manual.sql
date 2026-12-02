-- Payment preferences for dermatologists; Stripe card test support is finalized by
-- stripe-payment-before-acceptance.sql.
-- Run after schema.sql and dermatologist-dashboard.sql in Supabase SQL Editor.

alter table public.doctor_profiles
  add column if not exists payment_currency text not null default 'DOP',
  add column if not exists payment_method text,
  add column if not exists payment_instructions text not null default '';

alter table public.doctor_profiles
  drop constraint if exists doctor_profiles_payment_currency_check,
  add constraint doctor_profiles_payment_currency_check
    check (payment_currency in ('DOP', 'USD')),
  drop constraint if exists doctor_profiles_payment_method_check,
  add constraint doctor_profiles_payment_method_check
    check (payment_method is null or payment_method in ('tarjeta', 'transferencia', 'efectivo', 'pago_movil', 'otro')),
  drop constraint if exists doctor_profiles_payment_instructions_length_check,
  add constraint doctor_profiles_payment_instructions_length_check
    check (char_length(payment_instructions) <= 800);

alter table public.appointments
  add column if not exists payment_currency text not null default 'DOP',
  add column if not exists payment_method text,
  add column if not exists payment_instructions text not null default '';

alter table public.appointments
  drop constraint if exists appointments_payment_currency_check,
  add constraint appointments_payment_currency_check
    check (payment_currency in ('DOP', 'USD')),
  drop constraint if exists appointments_payment_method_check,
  add constraint appointments_payment_method_check
    check (payment_method is null or payment_method in ('tarjeta', 'transferencia', 'efectivo', 'pago_movil', 'otro')),
  drop constraint if exists appointments_payment_instructions_length_check,
  add constraint appointments_payment_instructions_length_check
    check (char_length(payment_instructions) <= 800);

-- Save a snapshot on each new appointment so later profile edits do not change
-- the payment terms the patient saw when requesting that appointment.
create or replace function public.snapshot_doctor_payment_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select d.payment_currency, d.payment_method, d.payment_instructions
    into new.payment_currency, new.payment_method, new.payment_instructions
  from public.doctor_profiles d
  where d.id = new.dermatologist_id and d.is_available;

  if not found then
    raise exception 'Este especialista no está disponible.';
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_payment_snapshot on public.appointments;
create trigger appointments_payment_snapshot
  before insert on public.appointments
  for each row execute procedure public.snapshot_doctor_payment_details();

revoke all on function public.snapshot_doctor_payment_details() from public, anon, authenticated;

notify pgrst, 'reload schema';
