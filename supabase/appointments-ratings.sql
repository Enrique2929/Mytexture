-- Run after schema.sql and dermatologist-dashboard.sql.
-- Adds patient-side appointment hiding, optional rejection notes, and verified reviews.

alter table public.appointments
  add column if not exists rejection_note text,
  add column if not exists hidden_by_patient boolean not null default false;

create or replace function public.prepare_new_appointment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select d.consultation_fee into new.consultation_fee
  from public.doctor_profiles d
  where d.id = new.dermatologist_id and d.is_available;
  if not found then raise exception 'Este especialista no está disponible.'; end if;
  new.user_id := auth.uid();
  new.status := 'pendiente';
  new.payment_status := 'pendiente';
  new.payment_reference := null;
  new.rejection_note := null;
  new.hidden_by_patient := false;
  return new;
end;
$$;

drop function if exists public.set_doctor_appointment_status(uuid, text);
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
    and (
      (status = 'pendiente' and next_status in ('confirmada', 'rechazada', 'cancelada'))
      or (status = 'confirmada' and next_status in ('completada', 'cancelada'))
    );
  if not found then raise exception 'No se pudo actualizar esta cita o ya cambió de estado.'; end if;
end;
$$;
revoke all on function public.set_doctor_appointment_status(uuid, text, text) from public, anon;
grant execute on function public.set_doctor_appointment_status(uuid, text, text) to authenticated;

create or replace function public.hide_my_appointment(appointment_to_hide uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set status = case when status in ('pendiente', 'confirmada') and payment_status <> 'pagado' then 'cancelada' else status end,
      hidden_by_patient = true
  where id = appointment_to_hide and user_id = auth.uid() and hidden_by_patient = false;
  if not found then raise exception 'No se pudo eliminar la cita de tu lista.'; end if;
end;
$$;
revoke all on function public.hide_my_appointment(uuid) from public, anon;
grant execute on function public.hide_my_appointment(uuid) to authenticated;

create table if not exists public.doctor_reviews (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  patient_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists doctor_reviews_doctor_created
  on public.doctor_reviews (dermatologist_id, created_at desc);

alter table public.doctor_reviews enable row level security;
drop policy if exists "Patients and reviewed dermatologists read reviews" on public.doctor_reviews;
create policy "Patients and reviewed dermatologists read reviews" on public.doctor_reviews
  for select to authenticated using (patient_id = auth.uid() or dermatologist_id = auth.uid());
revoke all on public.doctor_reviews from anon, authenticated;
grant select on public.doctor_reviews to authenticated;

create or replace function public.submit_doctor_review(p_appointment_id uuid, p_score smallint, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_doctor uuid;
begin
  if p_score < 1 or p_score > 5 then raise exception 'La puntuación debe estar entre 1 y 5.'; end if;
  if p_comment is not null and char_length(p_comment) > 500 then raise exception 'El comentario no puede superar los 500 caracteres.'; end if;

  select a.dermatologist_id into assigned_doctor
  from public.appointments a
  where a.id = p_appointment_id and a.user_id = auth.uid() and a.status = 'completada';
  if assigned_doctor is null then raise exception 'Solo puedes valorar citas completadas.'; end if;

  insert into public.doctor_reviews (appointment_id, dermatologist_id, patient_id, rating, comment)
  values (p_appointment_id, assigned_doctor, auth.uid(), p_score, nullif(btrim(coalesce(p_comment, '')), ''));
end;
$$;
revoke all on function public.submit_doctor_review(uuid, smallint, text) from public, anon;
grant execute on function public.submit_doctor_review(uuid, smallint, text) to authenticated;

create or replace function public.get_doctor_ratings()
returns table (dermatologist_id uuid, average_rating numeric, review_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.dermatologist_id, round(avg(r.rating)::numeric, 1), count(*)::integer
  from public.doctor_reviews r
  group by r.dermatologist_id;
$$;
revoke all on function public.get_doctor_ratings() from public;
grant execute on function public.get_doctor_ratings() to authenticated;

notify pgrst, 'reload schema';
