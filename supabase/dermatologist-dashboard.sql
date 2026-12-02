-- Run this once in Supabase SQL Editor after schema.sql and dermatologist-chat.sql.
-- Adds clinic location, patient reports, doctor appointment decisions, and manual payment confirmation.

alter table public.doctor_profiles
  add column if not exists location_label text not null default '',
  add column if not exists location_address text not null default '';

alter table public.appointments drop constraint if exists appointments_status_check;
alter table public.appointments add constraint appointments_status_check
  check (status in ('pendiente', 'confirmada', 'completada', 'cancelada', 'rechazada'));
alter table public.appointments add column if not exists rejection_note text;
alter table public.appointments add column if not exists hidden_by_patient boolean not null default false;

create table if not exists public.consultation_reports (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete cascade,
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 120),
  details text not null check (char_length(details) between 10 and 2000),
  status text not null default 'pendiente' check (status in ('pendiente', 'revisada', 'resuelta')),
  created_at timestamptz not null default now()
);

create index if not exists consultation_reports_doctor_created
  on public.consultation_reports (dermatologist_id, created_at desc);

alter table public.consultation_reports enable row level security;
drop policy if exists "Reporters and assigned dermatologists read reports" on public.consultation_reports;
create policy "Reporters and assigned dermatologists read reports" on public.consultation_reports
  for select to authenticated using (
    reporter_id = (select auth.uid())
    or (dermatologist_id = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo'
    ))
  );
drop policy if exists "Patients report their own consultations" on public.consultation_reports;
create policy "Patients report their own consultations" on public.consultation_reports
  for insert to authenticated with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.consultations c
      where c.id = consultation_id
        and c.user_id = (select auth.uid())
        and c.dermatologist_id = consultation_reports.dermatologist_id
    )
  );
revoke all on public.consultation_reports from anon, authenticated;
grant select, insert on public.consultation_reports to authenticated;

drop function if exists public.set_doctor_appointment_status(uuid, text);
create or replace function public.set_doctor_appointment_status(appointment_to_update uuid, next_status text, reason_text text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if next_status not in ('confirmada', 'rechazada', 'completada', 'cancelada') then
    raise exception 'Estado de cita no válido.';
  end if;
  if reason_text is not null and char_length(reason_text) > 500 then
    raise exception 'El motivo no puede superar los 500 caracteres.';
  end if;
  update public.appointments
  set status = next_status,
      rejection_note = case when next_status = 'rechazada' then nullif(btrim(coalesce(reason_text, '')), '') else null end
  where id = appointment_to_update
    and dermatologist_id = auth.uid()
    and ((status = 'pendiente' and next_status in ('confirmada', 'rechazada', 'cancelada')) or (status = 'confirmada' and next_status in ('completada', 'cancelada')));
  if not found then raise exception 'No se pudo actualizar esta cita o ya cambió de estado.'; end if;
end;
$$;
revoke all on function public.set_doctor_appointment_status(uuid, text, text) from public, anon;
grant execute on function public.set_doctor_appointment_status(uuid, text, text) to authenticated;

create or replace function public.confirm_doctor_appointment_payment(appointment_to_update uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set payment_status = 'pagado'
  where id = appointment_to_update
    and dermatologist_id = auth.uid()
    and status in ('confirmada', 'completada')
    and payment_status = 'pendiente';
  if not found then raise exception 'No se pudo confirmar el pago. Verifica que la cita esté confirmada y el pago pendiente.'; end if;
end;
$$;
revoke all on function public.confirm_doctor_appointment_payment(uuid) from public, anon;
grant execute on function public.confirm_doctor_appointment_payment(uuid) to authenticated;
