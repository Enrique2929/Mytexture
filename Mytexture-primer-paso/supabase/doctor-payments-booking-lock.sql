-- Preserve appointment/payment history when a dermatologist removes a visit from their agenda.
-- Also enforce one active appointment per patient and dermatologist, even for direct API calls.

alter table public.appointments
  add column if not exists hidden_by_doctor boolean not null default false;

create or replace function public.prevent_duplicate_active_doctor_appointment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    raise exception 'No se pudo identificar al usuario que solicita la cita.';
  end if;

  -- Serialize bookings for this dermatologist before checking the patient's active appointment.
  perform 1
  from public.doctor_profiles d
  where d.id = new.dermatologist_id
  for update;

  if new.status in ('pendiente', 'confirmada') and exists (
    select 1
    from public.appointments a
    where a.user_id = new.user_id
      and a.dermatologist_id = new.dermatologist_id
      and a.id is distinct from new.id
      and a.status in ('pendiente', 'confirmada')
  ) then
    raise exception 'Ya tienes una cita pendiente o aceptada con este dermatólogo. No puedes agendar otra hasta que esa cita termine o se cancele.';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_duplicate_active_doctor_appointment() from public, anon, authenticated;

drop trigger if exists prevent_duplicate_active_doctor_appointment on public.appointments;
create trigger prevent_duplicate_active_doctor_appointment
before insert on public.appointments
for each row execute function public.prevent_duplicate_active_doctor_appointment();

create or replace function public.archive_doctor_appointment(appointment_to_archive uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set status = case
        when status in ('pendiente', 'confirmada')
          and not (payment_method = 'tarjeta' and payment_status = 'pendiente')
          then 'cancelada'
        else status
      end,
      hidden_by_doctor = true
  where id = appointment_to_archive
    and dermatologist_id = auth.uid()
    and hidden_by_doctor = false;
  if not found then
    raise exception 'No se pudo archivar la cita o no pertenece a tu agenda.';
  end if;
end;
$$;
revoke all on function public.archive_doctor_appointment(uuid) from public, anon;
grant execute on function public.archive_doctor_appointment(uuid) to authenticated;

notify pgrst, 'reload schema';
