-- Run in Supabase SQL Editor after the appointment and payment profile migrations.
-- A dermatologist may accept an appointment only after its exact configured fee is paid.

alter table public.doctor_profiles
  drop constraint if exists doctor_profiles_payment_method_check,
  add constraint doctor_profiles_payment_method_check
    check (payment_method is null or payment_method in ('tarjeta', 'transferencia', 'efectivo', 'pago_movil', 'otro'));

alter table public.appointments
  drop constraint if exists appointments_payment_method_check,
  add constraint appointments_payment_method_check
    check (payment_method is null or payment_method in ('tarjeta', 'transferencia', 'efectivo', 'pago_movil', 'otro'));

alter table public.doctor_profiles
  drop constraint if exists doctor_profiles_card_payment_configuration_check,
  add constraint doctor_profiles_card_payment_configuration_check
    check (payment_method is distinct from 'tarjeta' or (payment_currency = 'USD' and consultation_fee is not null and consultation_fee >= 0.50));

create or replace function public.prepare_new_appointment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_payment_method text;
begin
  select d.consultation_fee, d.payment_currency, d.payment_method, d.payment_instructions
    into new.consultation_fee, new.payment_currency, saved_payment_method, new.payment_instructions
  from public.doctor_profiles d
  where d.id = new.dermatologist_id and d.is_available;
  if not found then raise exception 'Este especialista no está disponible.'; end if;
  if new.consultation_fee is null or new.consultation_fee <= 0 then
    raise exception 'El dermatólogo todavía no configuró un precio válido para la consulta.';
  end if;
  if saved_payment_method is null then raise exception 'El dermatólogo todavía no configuró un medio de pago.'; end if;
  if saved_payment_method = 'tarjeta' and (new.payment_currency <> 'USD' or new.consultation_fee < 0.50) then
    raise exception 'El pago con tarjeta requiere USD y una tarifa mínima de 0.50 USD.';
  end if;
  new.payment_method := saved_payment_method;
  new.user_id := auth.uid();
  new.status := 'pendiente';
  new.payment_status := 'pendiente';
  new.payment_reference := null;
  new.rejection_note := null;
  new.hidden_by_patient := false;
  return new;
end;
$$;
drop trigger if exists appointments_payment_snapshot on public.appointments;
revoke all on function public.prepare_new_appointment() from public, anon, authenticated;

create or replace function public.set_doctor_appointment_status(
  appointment_to_update uuid,
  next_status text,
  reason_text text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
  current_payment_status text;
begin
  if next_status not in ('confirmada', 'rechazada', 'completada', 'cancelada') then
    raise exception 'Estado de cita no válido.';
  end if;
  if reason_text is not null and char_length(reason_text) > 500 then
    raise exception 'El motivo no puede superar los 500 caracteres.';
  end if;

  select a.status, a.payment_status
    into current_status, current_payment_status
  from public.appointments a
  where a.id = appointment_to_update and a.dermatologist_id = auth.uid()
  for update;
  if not found then raise exception 'No se encontró esta cita en tu agenda.'; end if;

  if next_status = 'confirmada' and current_payment_status <> 'pagado' then
    raise exception 'El paciente debe pagar el precio configurado antes de que aceptes la cita.';
  end if;
  if next_status = 'rechazada' and current_payment_status = 'pagado' then
    raise exception 'Esta cita ya está pagada y no se puede rechazar desde el panel.';
  end if;

  if not (
    (current_status = 'pendiente' and next_status in ('confirmada', 'rechazada', 'cancelada'))
    or (current_status = 'confirmada' and next_status in ('completada', 'cancelada'))
  ) then
    raise exception 'No se pudo actualizar esta cita o ya cambió de estado.';
  end if;

  update public.appointments
  set status = next_status,
      rejection_note = case when next_status = 'rechazada' then nullif(btrim(coalesce(reason_text, '')), '') else null end
  where id = appointment_to_update and dermatologist_id = auth.uid();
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
    and status = 'pendiente'
    and payment_method is distinct from 'tarjeta'
    and payment_status in ('pendiente', 'fallido');
  if not found then
    raise exception 'No se pudo confirmar. Verifica la cita, el importe y el medio de pago; los pagos con tarjeta se confirman automáticamente con Stripe.';
  end if;
end;
$$;
revoke all on function public.confirm_doctor_appointment_payment(uuid) from public, anon;
grant execute on function public.confirm_doctor_appointment_payment(uuid) to authenticated;

notify pgrst, 'reload schema';
