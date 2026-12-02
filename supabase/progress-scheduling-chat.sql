-- Run after schema.sql, dermatologist-dashboard.sql, and appointments-ratings.sql.
-- Appointment length comes from the patient's request. Doctor schedules only publish availability windows.

alter table public.appointments
  add column if not exists requested_duration_minutes smallint not null default 30
    check (requested_duration_minutes between 15 and 180);

alter table public.progress_entries
  add column if not exists water_glasses smallint not null default 0
    check (water_glasses between 0 and 20),
  add column if not exists sunscreen_applied boolean not null default false;

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

-- Enforce the published schedule and prevent overlapping appointments even if two users book at once.
create or replace function public.validate_appointment_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_end time;
begin
  if new.requested_duration_minutes < 15 or new.requested_duration_minutes > 180 then
    raise exception 'La duración debe estar entre 15 y 180 minutos.';
  end if;

  -- Serialize new bookings per dermatologist before checking for overlaps.
  perform 1 from public.doctor_profiles d where d.id = new.dermatologist_id for update;
  requested_end := new.appointment_time + make_interval(mins => new.requested_duration_minutes);

  if not exists (
    select 1 from public.doctor_availability a
    where a.user_id = new.dermatologist_id
      and a.weekday = extract(dow from new.appointment_date)::smallint
      and a.active
      and a.start_time <= new.appointment_time
      and a.end_time >= requested_end
  ) then
    raise exception 'La fecha, hora o duración no cabe dentro del horario publicado por el dermatólogo.';
  end if;

  if exists (
    select 1 from public.appointments a
    where a.dermatologist_id = new.dermatologist_id
      and a.appointment_date = new.appointment_date
      and a.id is distinct from new.id
      and a.status in ('pendiente', 'confirmada')
      and new.appointment_time < a.appointment_time + make_interval(mins => coalesce(a.requested_duration_minutes, 30))
      and requested_end > a.appointment_time
  ) then
    raise exception 'Ese horario se acaba de reservar. Elige otro.';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_appointment_schedule() from public, anon, authenticated;

drop trigger if exists validate_appointment_schedule on public.appointments;
create trigger validate_appointment_schedule
before insert or update of dermatologist_id, appointment_date, appointment_time, requested_duration_minutes
on public.appointments
for each row execute function public.validate_appointment_schedule();

-- Delete a conversation and its messages for either member of the conversation.
create or replace function public.delete_my_consultation_thread(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.consultations c
  where c.id = p_consultation_id
    and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid());

  if not found then
    raise exception 'No tienes permiso para eliminar esta conversación o ya no existe.';
  end if;
end;
$$;

revoke all on function public.delete_my_consultation_thread(uuid) from public, anon;
grant execute on function public.delete_my_consultation_thread(uuid) to authenticated;

-- Let each participant remove only their own chat messages.
create or replace function public.delete_my_consultation_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.consultation_messages m
  using public.consultations c
  where m.id = p_message_id
    and m.sender_id = auth.uid()
    and c.id = m.consultation_id
    and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid());

  if not found then
    raise exception 'Solo puedes eliminar tus mensajes de una conversación a la que perteneces.';
  end if;
end;
$$;
revoke all on function public.delete_my_consultation_message(uuid) from public, anon;
grant execute on function public.delete_my_consultation_message(uuid) to authenticated;

-- Return only the other member's last-seen value to members of that consultation.
create or replace function public.get_consultation_presence(p_consultation_id uuid)
returns table (peer_id uuid, last_seen_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  peer uuid;
begin
  select case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end
  into peer
  from public.consultations c
  where c.id = p_consultation_id
    and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid());

  if peer is null then raise exception 'No tienes acceso al estado de esta conversación.'; end if;
  return query select p.id, p.last_seen_at from public.profiles p where p.id = peer;
end;
$$;
revoke all on function public.get_consultation_presence(uuid) from public, anon;
grant execute on function public.get_consultation_presence(uuid) to authenticated;

-- A conversation is writable only after the professional accepts it.
drop policy if exists "Conversation members send messages" on public.consultation_messages;
create policy "Conversation members send messages" on public.consultation_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.consultations c
      where c.id = consultation_id
        and c.status in ('aceptada', 'agendada', 'respondida')
        and (c.user_id = (select auth.uid()) or c.dermatologist_id = (select auth.uid()))
    )
  );

notify pgrst, 'reload schema';
