-- =====================================================================
-- SOURCE SCRIPT: schema.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run this script in Supabase Dashboard > SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  age smallint check (age is null or age between 13 and 120),
  role text not null default 'usuario' check (role in ('usuario', 'dermatologo')),
  gender text not null default 'mujer' check (gender in ('hombre', 'mujer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles add column if not exists last_seen_at timestamptz;

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, update on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  safe_role text := case when metadata ->> 'role' in ('usuario', 'dermatologo') then metadata ->> 'role' else 'usuario' end;
  safe_gender text := case when metadata ->> 'gender' in ('hombre', 'mujer') then metadata ->> 'gender' else 'mujer' end;
  safe_age smallint;
  safe_fee numeric(10,2);
begin
  if coalesce(metadata ->> 'age', '') ~ '^(1[3-9]|[2-9][0-9]|1[01][0-9]|120)$' then
    safe_age := (metadata ->> 'age')::smallint;
  end if;
  if coalesce(metadata ->> 'consultation_fee', '') ~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' then
    safe_fee := (metadata ->> 'consultation_fee')::numeric(10,2);
  end if;

  insert into public.profiles (id, email, full_name, age, role, gender)
  values (
    new.id,
    new.email,
    left(coalesce(metadata ->> 'full_name', ''), 80),
    safe_age,
    safe_role,
    safe_gender
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = excluded.full_name,
    age = excluded.age,
    role = excluded.role,
    gender = excluded.gender,
    updated_at = now();
  if safe_role = 'dermatologo' then
    insert into public.doctor_profiles (id, display_name, specialty, bio, consultation_fee)
    values (
      new.id,
      left(coalesce(metadata ->> 'full_name', ''), 100),
      left(coalesce(nullif(metadata ->> 'specialty', ''), 'Dermatología clínica'), 100),
      left(coalesce(metadata ->> 'bio', ''), 1200),
      safe_fee
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Backfill profiles for accounts that existed before this trigger was installed.
insert into public.profiles (id, email, full_name, age, role, gender)
select
  u.id,
  u.email,
  left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 80),
  case
    when coalesce(u.raw_user_meta_data ->> 'age', '') ~ '^(1[3-9]|[2-9][0-9]|1[01][0-9]|120)$'
    then (u.raw_user_meta_data ->> 'age')::smallint
    else null
  end,
  case when u.raw_user_meta_data ->> 'role' in ('usuario', 'dermatologo')
    then u.raw_user_meta_data ->> 'role' else 'usuario' end,
  case when u.raw_user_meta_data ->> 'gender' in ('hombre', 'mujer')
    then u.raw_user_meta_data ->> 'gender' else 'mujer' end
from auth.users u
on conflict (id) do nothing;

create or replace function public.touch_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.touch_profile_updated_at();

-- Lets a signed-in user delete only their own Supabase Auth account.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  delete from storage.objects
  where bucket_id in ('mytexture-private', 'mytexture-product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- MyTexture dashboard: all records belong to the signed-in user and are RLS protected.
create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 100),
  category text not null default 'piel' check (category in ('piel', 'cabello', 'mixta')),
  steps text not null default '',
  frequency text not null default 'Diaria',
  reminder_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.routines add column if not exists image_path text;
alter table public.routines add column if not exists daypart text not null default 'Ambas' check (daypart in ('Mañana', 'Noche', 'Ambas'));

create table if not exists public.routine_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete set null,
  title text not null,
  due_at timestamptz not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  brand text not null default '',
  category text not null default 'piel' check (category in ('piel', 'cabello', 'mixta')),
  notes text not null default '',
  photo_path text,
  ai_recommended boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.progress_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  skin_notes text not null default '',
  hair_notes text not null default '',
  skin_score smallint check (skin_score is null or skin_score between 1 and 5),
  hair_score smallint check (hair_score is null or hair_score between 1 and 5),
  photo_path text,
  entry_date date not null default current_date,
  water_glasses smallint not null default 0 check (water_glasses between 0 and 20),
  sunscreen_applied boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  specialist text not null default '',
  topic text not null,
  message text not null,
  status text not null default 'solicitada' check (status in ('solicitada', 'agendada', 'respondida', 'cancelada')),
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null,
  response text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.ai_requests add column if not exists conversation_id uuid not null default gen_random_uuid();
create index if not exists ai_requests_conversation_created on public.ai_requests (user_id, conversation_id, created_at);

-- Public dermatologist directory, private appointment requests, and bookable working hours.
create table if not exists public.doctor_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  specialty text not null default 'Dermatología clínica',
  bio text not null default '',
  consultation_fee numeric(10,2) check (consultation_fee is null or consultation_fee >= 0),
  avatar_path text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.doctor_availability (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.doctor_profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  slot_minutes smallint not null default 30 check (slot_minutes between 15 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  appointment_date date not null,
  appointment_time time not null,
  requested_duration_minutes smallint not null default 30 check (requested_duration_minutes between 15 and 180),
  reason text not null,
  status text not null default 'pendiente' check (status in ('pendiente', 'confirmada', 'completada', 'cancelada', 'rechazada')),
  payment_status text not null default 'pendiente' check (payment_status in ('pendiente', 'pagado', 'fallido', 'reembolsado')),
  payment_reference text,
  consultation_fee numeric(10,2),
  rejection_note text,
  hidden_by_patient boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.appointments add column if not exists rejection_note text;
alter table public.appointments add column if not exists hidden_by_patient boolean not null default false;

insert into public.doctor_profiles (id, display_name, specialty, bio, consultation_fee)
select
  u.id,
  left(coalesce(p.full_name, u.email, 'Dermatólogo'), 100),
  left(coalesce(nullif(u.raw_user_meta_data ->> 'specialty', ''), 'Dermatología clínica'), 100),
  left(coalesce(u.raw_user_meta_data ->> 'bio', ''), 1200),
  case
    when coalesce(u.raw_user_meta_data ->> 'consultation_fee', '') ~ '^[0-9]{1,8}(\.[0-9]{1,2})?$'
    then (u.raw_user_meta_data ->> 'consultation_fee')::numeric(10,2)
    else null
  end
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'dermatologo'
on conflict (id) do nothing;

create unique index if not exists appointments_unique_active_slot
  on public.appointments (dermatologist_id, appointment_date, appointment_time)
  where status in ('pendiente', 'confirmada');

create index if not exists appointments_patient_date on public.appointments (user_id, appointment_date desc);
create index if not exists appointments_doctor_date on public.appointments (dermatologist_id, appointment_date desc);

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

drop trigger if exists appointments_prepare_insert on public.appointments;
create trigger appointments_prepare_insert
  before insert on public.appointments
  for each row execute procedure public.prepare_new_appointment();

alter table public.routines enable row level security;
alter table public.routine_events enable row level security;
alter table public.products enable row level security;
alter table public.progress_entries enable row level security;
alter table public.consultations enable row level security;
alter table public.ai_requests enable row level security;
alter table public.doctor_profiles enable row level security;
alter table public.doctor_availability enable row level security;
alter table public.appointments enable row level security;

drop policy if exists "Users manage own routines" on public.routines;
create policy "Users manage own routines" on public.routines for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage own routine events" on public.routine_events;
create policy "Users manage own routine events" on public.routine_events for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (routine_id is null or exists (
    select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid())
  )));
drop policy if exists "Users manage own products" on public.products;
create policy "Users manage own products" on public.products for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage own progress" on public.progress_entries;
create policy "Users manage own progress" on public.progress_entries for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage own consultations" on public.consultations;
create policy "Users manage own consultations" on public.consultations for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage own AI requests" on public.ai_requests;
create policy "Users manage own AI requests" on public.ai_requests for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Directory shows available dermatologists" on public.doctor_profiles;
create policy "Directory shows available dermatologists" on public.doctor_profiles for select to anon, authenticated using (is_available = true or id = (select auth.uid()));
drop policy if exists "Dermatologists update own directory profile" on public.doctor_profiles;
create policy "Dermatologists update own directory profile" on public.doctor_profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists "Dermatologists create own directory profile" on public.doctor_profiles;
create policy "Dermatologists create own directory profile" on public.doctor_profiles for insert to authenticated with check (id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo'));

drop policy if exists "Anyone reads active dermatologist hours" on public.doctor_availability;
create policy "Anyone reads active dermatologist hours" on public.doctor_availability for select to anon, authenticated using (active or user_id = (select auth.uid()));
drop policy if exists "Dermatologists manage own hours" on public.doctor_availability;
create policy "Dermatologists manage own hours" on public.doctor_availability for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo'));

drop policy if exists "Patients and doctors read own appointments" on public.appointments;
create policy "Patients and doctors read own appointments" on public.appointments for select to authenticated using (user_id = (select auth.uid()) or dermatologist_id = (select auth.uid()));
drop policy if exists "Patients book an available doctor slot" on public.appointments;
create policy "Patients book an available doctor slot" on public.appointments for insert to authenticated with check (
  user_id = (select auth.uid())
  and status = 'pendiente'
  and payment_status = 'pendiente'
  and exists (select 1 from public.doctor_profiles d where d.id = dermatologist_id and d.is_available)
  and exists (
    select 1 from public.doctor_availability a
    where a.user_id = dermatologist_id and a.active
      and a.weekday = extract(dow from appointment_date)::smallint
      and appointment_time >= a.start_time and appointment_time < a.end_time
  )
);

create or replace function public.cancel_my_appointment(appointment_to_cancel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set status = 'cancelada'
  where id = appointment_to_cancel and user_id = auth.uid() and status = 'pendiente';
  if not found then raise exception 'No se pudo cancelar esta cita.'; end if;
end;
$$;

drop function if exists public.set_doctor_appointment_status(uuid, text);
create or replace function public.set_doctor_appointment_status(appointment_to_update uuid, next_status text, reason_text text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if next_status not in ('confirmada', 'rechazada', 'completada', 'cancelada') then raise exception 'Estado de cita no válido.'; end if;
  if reason_text is not null and char_length(reason_text) > 500 then raise exception 'El motivo no puede superar los 500 caracteres.'; end if;
  update public.appointments
  set status = next_status,
      rejection_note = case when next_status = 'rechazada' then nullif(btrim(coalesce(reason_text, '')), '') else null end
  where id = appointment_to_update and dermatologist_id = auth.uid()
    and ((status = 'pendiente' and next_status in ('confirmada', 'rechazada', 'cancelada')) or (status = 'confirmada' and next_status in ('completada', 'cancelada')));
  if not found then raise exception 'No se pudo actualizar esta cita.'; end if;
end;
$$;
create or replace function public.hide_my_appointment(appointment_to_hide uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.appointments
  set status = case when status in ('pendiente', 'confirmada') and payment_status <> 'pagado' then 'cancelada' else status end,
      hidden_by_patient = true
  where id = appointment_to_hide and user_id = auth.uid() and hidden_by_patient = false;
  if not found then raise exception 'No se pudo eliminar la cita de tu lista.'; end if;
end;
$$;
revoke all on function public.cancel_my_appointment(uuid) from public, anon;
revoke all on function public.set_doctor_appointment_status(uuid, text, text) from public, anon;
revoke all on function public.hide_my_appointment(uuid) from public, anon;
grant execute on function public.cancel_my_appointment(uuid) to authenticated;
grant execute on function public.set_doctor_appointment_status(uuid, text, text) to authenticated;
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
create index if not exists doctor_reviews_doctor_created on public.doctor_reviews (dermatologist_id, created_at desc);
alter table public.doctor_reviews enable row level security;
drop policy if exists "Patients and reviewed dermatologists read reviews" on public.doctor_reviews;
create policy "Patients and reviewed dermatologists read reviews" on public.doctor_reviews for select to authenticated using (patient_id = auth.uid() or dermatologist_id = auth.uid());
revoke all on public.doctor_reviews from anon, authenticated;
grant select on public.doctor_reviews to authenticated;

create or replace function public.submit_doctor_review(p_appointment_id uuid, p_score smallint, p_comment text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare assigned_doctor uuid;
begin
  if p_score < 1 or p_score > 5 then raise exception 'La puntuación debe estar entre 1 y 5.'; end if;
  if p_comment is not null and char_length(p_comment) > 500 then raise exception 'El comentario no puede superar los 500 caracteres.'; end if;
  select a.dermatologist_id into assigned_doctor from public.appointments a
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
language sql stable security definer set search_path = '' as $$
  select r.dermatologist_id, round(avg(r.rating)::numeric, 1), count(*)::integer
  from public.doctor_reviews r group by r.dermatologist_id;
$$;
revoke all on function public.get_doctor_ratings() from public;
grant execute on function public.get_doctor_ratings() to authenticated;

-- Private image bucket; personal images stay private, while a published doctor avatar may be read from the directory.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mytexture-private', 'mytexture-private', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880;

drop policy if exists "Users read own MyTexture photos" on storage.objects;
create policy "Users read own MyTexture photos" on storage.objects for select to authenticated using (bucket_id = 'mytexture-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users read available dermatologist profile photos" on storage.objects;
create policy "Users read available dermatologist profile photos" on storage.objects for select to authenticated using (
  bucket_id = 'mytexture-private'
  and exists (
    select 1 from public.doctor_profiles d
    where d.is_available = true
      and d.id::text = (storage.foldername(name))[1]
      and d.avatar_path = storage.objects.name
  )
);
drop policy if exists "Users upload own MyTexture photos" on storage.objects;
create policy "Users upload own MyTexture photos" on storage.objects for insert to authenticated with check (bucket_id = 'mytexture-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users update own MyTexture photos" on storage.objects;
create policy "Users update own MyTexture photos" on storage.objects for update to authenticated using (bucket_id = 'mytexture-private' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'mytexture-private' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users delete own MyTexture photos" on storage.objects;
create policy "Users delete own MyTexture photos" on storage.objects for delete to authenticated using (bucket_id = 'mytexture-private' and (storage.foldername(name))[1] = (select auth.uid())::text);

grant select, insert, update, delete on public.routines, public.routine_events, public.products, public.progress_entries, public.consultations, public.ai_requests to authenticated;
grant select on public.doctor_profiles to anon, authenticated;
grant insert, update on public.doctor_profiles to authenticated;
grant select on public.doctor_availability to anon, authenticated;
grant insert, update, delete on public.doctor_availability to authenticated;
grant select, insert on public.appointments to authenticated;

-- Dermatologist chat migration is also available separately in dermatologist-chat.sql.
-- Run this once in Supabase SQL Editor after schema.sql.
-- Adds doctor-specific consultation requests and private chat messages.

alter table public.consultations
  add column if not exists dermatologist_id uuid references public.doctor_profiles(id) on delete cascade;

alter table public.consultations alter column status set default 'solicitada';
alter table public.consultations drop constraint if exists consultations_status_check;
alter table public.consultations drop constraint if exists consultations_chat_status_check;
alter table public.consultations add constraint consultations_chat_status_check
  check (status in ('solicitada', 'aceptada', 'rechazada', 'agendada', 'respondida', 'cancelada'));

create index if not exists consultations_doctor_created
  on public.consultations (dermatologist_id, created_at desc);

create table if not exists public.consultation_messages (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists consultation_messages_thread_created
  on public.consultation_messages (consultation_id, created_at);

alter table public.consultation_messages enable row level security;

drop policy if exists "Patients read their doctor requests" on public.consultations;
drop policy if exists "Doctors read assigned requests" on public.consultations;
drop policy if exists "Patients send doctor requests" on public.consultations;
drop policy if exists "Doctors answer assigned requests" on public.consultations;
drop policy if exists "Patients delete their doctor requests" on public.consultations;
drop policy if exists "Users manage own consultations" on public.consultations;

create policy "Patients read their doctor requests" on public.consultations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Doctors read assigned requests" on public.consultations
  for select to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );
create policy "Patients send doctor requests" on public.consultations
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and dermatologist_id is not null
    and status = 'solicitada'
    and exists (select 1 from public.doctor_profiles d where d.id = dermatologist_id and d.is_available)
  );
create policy "Doctors answer assigned requests" on public.consultations
  for update to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  ) with check (
    dermatologist_id = (select auth.uid())
    and status in ('aceptada', 'rechazada', 'respondida', 'agendada', 'cancelada')
  );
create policy "Patients delete their doctor requests" on public.consultations
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Conversation members read messages" on public.consultation_messages;
drop policy if exists "Conversation members send messages" on public.consultation_messages;
create policy "Conversation members read messages" on public.consultation_messages
  for select to authenticated using (
    exists (select 1 from public.consultations c where c.id = consultation_id
      and (c.user_id = (select auth.uid()) or c.dermatologist_id = (select auth.uid())))
  );
create policy "Conversation members send messages" on public.consultation_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.consultations c where c.id = consultation_id
      and c.status in ('aceptada', 'agendada', 'respondida')
      and (c.user_id = (select auth.uid()) or c.dermatologist_id = (select auth.uid())))
  );

revoke all on public.consultation_messages from anon, authenticated;
grant select, insert on public.consultation_messages to authenticated;
revoke update on public.consultations from authenticated;
grant select, insert, delete on public.consultations to authenticated;
grant update (status) on public.consultations to authenticated;


-- =====================================================================
-- SOURCE SCRIPT: regular-user-signup-rate-limit.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: dermatologist-chat.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run this once in Supabase SQL Editor after schema.sql.
-- Adds doctor-specific consultation requests and private chat messages.

alter table public.consultations
  add column if not exists dermatologist_id uuid references public.doctor_profiles(id) on delete cascade;

alter table public.consultations alter column status set default 'solicitada';
alter table public.consultations drop constraint if exists consultations_status_check;
alter table public.consultations drop constraint if exists consultations_chat_status_check;
alter table public.consultations add constraint consultations_chat_status_check
  check (status in ('solicitada', 'aceptada', 'rechazada', 'agendada', 'respondida', 'cancelada'));

create index if not exists consultations_doctor_created
  on public.consultations (dermatologist_id, created_at desc);

create table if not exists public.consultation_messages (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists consultation_messages_thread_created
  on public.consultation_messages (consultation_id, created_at);

alter table public.consultation_messages enable row level security;

drop policy if exists "Patients read their doctor requests" on public.consultations;
drop policy if exists "Doctors read assigned requests" on public.consultations;
drop policy if exists "Patients send doctor requests" on public.consultations;
drop policy if exists "Doctors answer assigned requests" on public.consultations;
drop policy if exists "Patients delete their doctor requests" on public.consultations;
drop policy if exists "Users manage own consultations" on public.consultations;

create policy "Patients read their doctor requests" on public.consultations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Doctors read assigned requests" on public.consultations
  for select to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );
create policy "Patients send doctor requests" on public.consultations
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and dermatologist_id is not null
    and status = 'solicitada'
    and exists (select 1 from public.doctor_profiles d where d.id = dermatologist_id and d.is_available)
  );
create policy "Doctors answer assigned requests" on public.consultations
  for update to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  ) with check (
    dermatologist_id = (select auth.uid())
    and status in ('aceptada', 'rechazada', 'respondida', 'agendada', 'cancelada')
  );
create policy "Patients delete their doctor requests" on public.consultations
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Conversation members read messages" on public.consultation_messages;
drop policy if exists "Conversation members send messages" on public.consultation_messages;
create policy "Conversation members read messages" on public.consultation_messages
  for select to authenticated using (
    exists (select 1 from public.consultations c where c.id = consultation_id
      and (c.user_id = (select auth.uid()) or c.dermatologist_id = (select auth.uid())))
  );
create policy "Conversation members send messages" on public.consultation_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.consultations c where c.id = consultation_id
      and c.status not in ('rechazada', 'cancelada')
      and (c.user_id = (select auth.uid()) or c.dermatologist_id = (select auth.uid())))
  );

revoke all on public.consultation_messages from anon, authenticated;
grant select, insert on public.consultation_messages to authenticated;
revoke update on public.consultations from authenticated;
grant select, insert, delete on public.consultations to authenticated;
grant update (status) on public.consultations to authenticated;


-- =====================================================================
-- SOURCE SCRIPT: dermatologist-dashboard.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: appointments-ratings.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: progress-scheduling-chat.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: chat-enhancements.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Apply after schema.sql and dermatologist-chat.sql.
-- Adds read receipts and a safe way to load the other participant's public chat profile.

alter table public.consultation_messages
  add column if not exists read_at timestamptz;

alter table public.ai_requests
  add column if not exists conversation_id uuid not null default gen_random_uuid();
create index if not exists ai_requests_conversation_created
  on public.ai_requests (user_id, conversation_id, created_at);

create or replace function public.delete_my_ai_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ai_requests a
  where a.conversation_id = p_conversation_id
    and a.user_id = auth.uid();
  if not found then raise exception 'No existe esta conversación de IA.'; end if;
end;
$$;
revoke all on function public.delete_my_ai_conversation(uuid) from public, anon;
grant execute on function public.delete_my_ai_conversation(uuid) to authenticated;

create or replace function public.mark_consultation_messages_read(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.consultations c
    where c.id = p_consultation_id
      and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
  ) then
    raise exception 'No tienes acceso a esta conversación.';
  end if;

  update public.consultation_messages m
  set read_at = now()
  where m.consultation_id = p_consultation_id
    and m.sender_id <> auth.uid()
    and m.read_at is null;
end;
$$;
revoke all on function public.mark_consultation_messages_read(uuid) from public, anon;
grant execute on function public.mark_consultation_messages_read(uuid) to authenticated;

create or replace function public.get_consultation_peer_profile(p_consultation_id uuid)
returns table (peer_id uuid, full_name text, avatar_path text, last_seen_at timestamptz)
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
    and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
    and c.status in ('aceptada', 'agendada', 'respondida');

  if peer is null then raise exception 'No tienes acceso a esta conversación.'; end if;

  return query
    select p.id, p.full_name, p.avatar_path, p.last_seen_at
    from public.profiles p
    where p.id = peer;
end;
$$;
revoke all on function public.get_consultation_peer_profile(uuid) from public, anon;
grant execute on function public.get_consultation_peer_profile(uuid) to authenticated;

create or replace function public.get_my_consultation_peers()
returns table (consultation_id uuid, peer_id uuid, full_name text, avatar_path text, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end,
         p.full_name,
         p.avatar_path,
         p.last_seen_at
  from public.consultations c
  join public.profiles p on p.id = case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end
  where (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
    and c.status in ('aceptada', 'agendada', 'respondida');
$$;
revoke all on function public.get_my_consultation_peers() from public, anon;
grant execute on function public.get_my_consultation_peers() to authenticated;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: consultation-report-replies.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run in Supabase SQL Editor after dermatologist-dashboard.sql.
-- Lets the assigned dermatologist respond to a user's report. The response remains
-- visible only to the reporter and the dermatologist assigned to the consultation.

alter table public.consultation_reports
  add column if not exists professional_response text,
  add column if not exists responded_at timestamptz;

create or replace function public.reply_to_consultation_report(p_report_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_response is null or char_length(btrim(p_response)) < 5 or char_length(p_response) > 2000 then
    raise exception 'La explicación debe tener entre 5 y 2000 caracteres.';
  end if;

  update public.consultation_reports r
  set professional_response = btrim(p_response),
      responded_at = now()
  where r.id = p_report_id
    and r.dermatologist_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'dermatologo'
    );

  if not found then raise exception 'No se encontró una denuncia asignada a tu perfil.'; end if;
end;
$$;

revoke all on function public.reply_to_consultation_report(uuid, text) from public, anon;
grant execute on function public.reply_to_consultation_report(uuid, text) to authenticated;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: dermatologist-avatars.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run after schema.sql to allow signed reads of a dermatologist's published profile photo.
drop policy if exists "Users read available dermatologist profile photos" on storage.objects;
create policy "Users read available dermatologist profile photos" on storage.objects for select to authenticated using (
  bucket_id = 'mytexture-private'
  and exists (
    select 1 from public.doctor_profiles d
    where d.is_available = true
      and d.id::text = (storage.foldername(name))[1]
      and d.avatar_path = storage.objects.name
  )
);


-- =====================================================================
-- SOURCE SCRIPT: profile-products-reports-notifications.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run in Supabase SQL Editor after schema.sql and dermatologist-dashboard.sql.
-- Adds editable profile data, richer personal product details, private report evidence,
-- and persistent in-app notices when a doctor accepts or rejects an appointment.

-- Profile editing uses the existing RLS policy that restricts updates to auth.uid().
alter table public.profiles
  add column if not exists age smallint check (age is null or age between 13 and 120);
grant select, update on public.profiles to authenticated;

-- Product directions and warnings are user-entered notes, not medical advice.
alter table public.products
  add column if not exists usage_instructions text not null default '',
  add column if not exists warnings text not null default '';

-- A report may optionally reference a private image in the existing mytexture-private bucket.
alter table public.consultation_reports
  add column if not exists evidence_path text;
create index if not exists consultation_reports_evidence_path
  on public.consultation_reports (evidence_path)
  where evidence_path is not null;

drop policy if exists "Patients report their own consultations" on public.consultation_reports;
drop policy if exists "Consultation participants submit reports" on public.consultation_reports;
create policy "Consultation participants submit reports" on public.consultation_reports
  for insert to authenticated with check (
    reporter_id = (select auth.uid())
    and (evidence_path is null or (storage.foldername(evidence_path))[1] = (select auth.uid())::text)
    and exists (
      select 1 from public.consultations c
      where c.id = consultation_id
        and c.dermatologist_id = consultation_reports.dermatologist_id
        and c.status in ('aceptada', 'agendada', 'respondida')
        and (
          c.user_id = (select auth.uid())
          or (
            c.dermatologist_id = (select auth.uid())
            and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
          )
        )
    )
  );
drop policy if exists "Report parties read attached evidence" on storage.objects;
create policy "Report parties read attached evidence" on storage.objects
  for select to authenticated using (
    bucket_id = 'mytexture-private'
    and exists (
      select 1 from public.consultation_reports r
      where r.evidence_path = storage.objects.name
        and (r.reporter_id = (select auth.uid()) or r.dermatologist_id = (select auth.uid()))
    )
  );

-- Persistent patient notices for appointment decisions.
create table if not exists public.appointment_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  event_type text not null check (event_type in ('confirmada', 'rechazada')),
  rejection_note text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists appointment_notifications_user_created
  on public.appointment_notifications (user_id, created_at desc);
alter table public.appointment_notifications enable row level security;
drop policy if exists "Users read own appointment notifications" on public.appointment_notifications;
create policy "Users read own appointment notifications" on public.appointment_notifications
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.appointment_notifications from anon, authenticated;
grant select on public.appointment_notifications to authenticated;

create or replace function public.notify_patient_of_appointment_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and new.status in ('confirmada', 'rechazada') then
    insert into public.appointment_notifications (user_id, appointment_id, event_type, rejection_note)
    values (new.user_id, new.id, new.status, case when new.status = 'rechazada' then new.rejection_note else null end);
  end if;
  return new;
end;
$$;
revoke all on function public.notify_patient_of_appointment_decision() from public, anon, authenticated;
drop trigger if exists appointment_decision_notification on public.appointments;
create trigger appointment_decision_notification
after update of status on public.appointments
for each row execute function public.notify_patient_of_appointment_decision();

create or replace function public.mark_my_appointment_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.appointment_notifications
  set read_at = now()
  where user_id = auth.uid() and read_at is null;
$$;
revoke all on function public.mark_my_appointment_notifications_read() from public, anon;
grant execute on function public.mark_my_appointment_notifications_read() to authenticated;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: dermatologist-chat-reports.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run in Supabase SQL Editor after dermatologist-dashboard.sql and
-- profile-products-reports-notifications.sql.
-- Allows either participant to report a consultation they have accepted.

drop policy if exists "Patients report their own consultations" on public.consultation_reports;
drop policy if exists "Consultation participants submit reports" on public.consultation_reports;
create policy "Consultation participants submit reports" on public.consultation_reports
  for insert to authenticated with check (
    reporter_id = (select auth.uid())
    and (evidence_path is null or (storage.foldername(evidence_path))[1] = (select auth.uid())::text)
    and exists (
      select 1 from public.consultations c
      where c.id = consultation_id
        and c.dermatologist_id = consultation_reports.dermatologist_id
        and c.status in ('aceptada', 'agendada', 'respondida')
        and (
          c.user_id = (select auth.uid())
          or (
            c.dermatologist_id = (select auth.uid())
            and exists (
              select 1 from public.profiles p
              where p.id = (select auth.uid()) and p.role = 'dermatologo'
            )
          )
        )
    )
  );

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: requirements-r27-r35.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- MyTexture project requirements R27-R35.
-- Run after dermatologist-dashboard.sql, appointments-ratings.sql,
-- progress-scheduling-chat.sql, and profile-products-reports-notifications.sql.

-- R27: patients may move or cancel their own unpaid pending/accepted appointment.
create or replace function public.cancel_my_appointment(appointment_to_cancel uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set status = 'cancelada'
  where id = appointment_to_cancel
    and user_id = auth.uid()
    and status in ('pendiente', 'confirmada')
    and payment_status <> 'pagado';
  if not found then
    raise exception 'Solo puedes cancelar una cita pendiente o aceptada que no esté pagada.';
  end if;
end;
$$;
revoke all on function public.cancel_my_appointment(uuid) from public, anon;
grant execute on function public.cancel_my_appointment(uuid) to authenticated;

create or replace function public.reschedule_my_appointment(
  p_appointment_id uuid,
  p_date date,
  p_time time,
  p_duration smallint,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_date is null or p_date <= current_date then raise exception 'Elige una fecha futura.'; end if;
  if p_duration < 15 or p_duration > 180 then raise exception 'La duración debe estar entre 15 y 180 minutos.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 1000 then raise exception 'Escribe un motivo de consulta de 3 a 1000 caracteres.'; end if;
  update public.appointments
  set appointment_date = p_date,
      appointment_time = p_time,
      requested_duration_minutes = p_duration,
      reason = btrim(p_reason)
  where id = p_appointment_id
    and user_id = auth.uid()
    and status in ('pendiente', 'confirmada')
    and payment_status <> 'pagado';
  if not found then raise exception 'Esta cita ya no se puede reprogramar.'; end if;
end;
$$;
revoke all on function public.reschedule_my_appointment(uuid, date, time, smallint, text) from public, anon;
grant execute on function public.reschedule_my_appointment(uuid, date, time, smallint, text) to authenticated;

-- R29/R30: private visit notes are written only through the assigned doctor's RPC.
create table if not exists public.appointment_consultation_notes (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  observations text not null default '',
  recommendations text not null default '',
  updated_at timestamptz not null default now(),
  check (char_length(observations) <= 3000),
  check (char_length(recommendations) <= 3000)
);
alter table public.appointment_consultation_notes enable row level security;
drop policy if exists "Patients and assigned doctors read appointment notes" on public.appointment_consultation_notes;
create policy "Patients and assigned doctors read appointment notes"
  on public.appointment_consultation_notes for select to authenticated
  using (user_id = (select auth.uid()) or dermatologist_id = (select auth.uid()));
revoke all on public.appointment_consultation_notes from anon, authenticated;
grant select on public.appointment_consultation_notes to authenticated;

create or replace function public.save_doctor_consultation_note(
  p_appointment_id uuid,
  p_observations text,
  p_recommendations text
)
returns public.appointment_consultation_notes
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.appointment_consultation_notes;
begin
  if char_length(coalesce(p_observations, '')) > 3000 or char_length(coalesce(p_recommendations, '')) > 3000 then
    raise exception 'Las notas no pueden superar 3000 caracteres.';
  end if;
  insert into public.appointment_consultation_notes(appointment_id, dermatologist_id, user_id, observations, recommendations, updated_at)
  select a.id, a.dermatologist_id, a.user_id, btrim(coalesce(p_observations, '')), btrim(coalesce(p_recommendations, '')), now()
  from public.appointments a
  where a.id = p_appointment_id
    and a.dermatologist_id = auth.uid()
    and a.status in ('confirmada', 'completada')
  on conflict (appointment_id) do update
    set observations = excluded.observations,
        recommendations = excluded.recommendations,
        updated_at = now()
  returning * into saved;
  if not found then raise exception 'Solo puedes guardar seguimiento de una cita aceptada o completada por ti.'; end if;
  return saved;
end;
$$;
revoke all on function public.save_doctor_consultation_note(uuid, text, text) from public, anon;
grant execute on function public.save_doctor_consultation_note(uuid, text, text) to authenticated;

-- R31: persist decisions and appointment changes for both the patient and dermatologist.
alter table public.appointment_notifications drop constraint if exists appointment_notifications_event_type_check;
alter table public.appointment_notifications add constraint appointment_notifications_event_type_check
  check (event_type in ('confirmada', 'rechazada', 'reprogramada', 'cancelada'));

create or replace function public.notify_parties_of_appointment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_by uuid := auth.uid();
  event_name text;
  recipient uuid;
begin
  if new.status is distinct from old.status then
    event_name := new.status;
    if new.status in ('confirmada', 'rechazada') then
      recipient := new.user_id;
    elsif new.status = 'cancelada' then
      recipient := case when changed_by = new.dermatologist_id then new.user_id else new.dermatologist_id end;
    else
      return new;
    end if;
  elsif new.appointment_date is distinct from old.appointment_date or new.appointment_time is distinct from old.appointment_time or new.requested_duration_minutes is distinct from old.requested_duration_minutes then
    event_name := 'reprogramada';
    recipient := new.dermatologist_id;
  else
    return new;
  end if;
  insert into public.appointment_notifications(user_id, appointment_id, event_type, rejection_note)
  values (recipient, new.id, event_name, case when event_name = 'rechazada' then new.rejection_note else null end);
  return new;
end;
$$;
revoke all on function public.notify_parties_of_appointment_change() from public, anon, authenticated;
drop trigger if exists appointment_decision_notification on public.appointments;
drop trigger if exists appointment_change_notifications on public.appointments;
create trigger appointment_change_notifications
after update of status, appointment_date, appointment_time, requested_duration_minutes on public.appointments
for each row execute function public.notify_parties_of_appointment_change();

-- R33-R35: read-only shared catalog; personal saved items remain in public.products.
create table if not exists public.product_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand text not null default 'MyTexture selección',
  category text not null check (category in ('piel', 'cabello', 'mixta')),
  characteristics text[] not null default '{}',
  description text not null,
  usage_instructions text not null,
  warnings text not null,
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.product_catalog enable row level security;
drop policy if exists "Authenticated users read active product catalog" on public.product_catalog;
create policy "Authenticated users read active product catalog"
  on public.product_catalog for select to authenticated using (active);
revoke all on public.product_catalog from anon, authenticated;
grant select on public.product_catalog to authenticated;

insert into public.product_catalog(slug, name, brand, category, characteristics, description, usage_instructions, warnings, image_url) values
('limpiador-suave', 'Limpiador facial suave', 'MyTexture selección', 'piel', array['limpieza','piel sensible','sin fragancia'], 'Limpiador de uso general para retirar suciedad y residuos del día con una limpieza delicada.', 'Usa sobre la piel húmeda siguiendo el envase y enjuaga bien. Ajusta la frecuencia según tolerancia.', 'Revisa los ingredientes y prueba primero en una zona pequeña. Suspende si causa irritación; no sustituye una consulta dermatológica.', '/assets/home-cleanse.webp'),
('hidratante-ligera', 'Hidratante ligera', 'MyTexture selección', 'piel', array['hidratación','textura ligera','uso diario'], 'Crema o gel hidratante de textura ligera para acompañar una rutina cotidiana.', 'Aplica una cantidad pequeña sobre la piel limpia según las indicaciones del fabricante.', 'Verifica ingredientes y compatibilidad con tu piel. Suspende ante irritación.', '/assets/home-skin.webp'),
('crema-nutritiva', 'Crema nutritiva', 'MyTexture selección', 'piel', array['hidratación','piel seca'], 'Hidratante de textura más rica, pensada como referencia para piel que se siente seca.', 'Aplica según las indicaciones del envase y adapta la cantidad a la comodidad de la piel.', 'No es un tratamiento médico. Consulta con un profesional si hay irritación persistente.', '/assets/home-skin.webp'),
('protector-solar', 'Protector solar de amplio espectro', 'MyTexture selección', 'piel', array['protección solar','uso diario'], 'Producto de protección solar para incluir en la rutina diurna.', 'Sigue el envase para cantidad y reaplicación; reaplica después de nadar, sudar o secarte.', 'La protección depende del uso correcto. No prolongues la exposición al sol; consulta el envase para edad y advertencias.', '/assets/home-diversity.webp'),
('serum-hidratante', 'Sérum hidratante', 'MyTexture selección', 'piel', array['hidratación','textura ligera'], 'Sérum cosmético hidratante de referencia para complementar una rutina simple.', 'Usa según el orden e instrucciones indicados por el fabricante.', 'Comprueba los ingredientes y evita combinar activos si no conoces su compatibilidad.', '/assets/home-cleanse.webp'),
('champu-suave', 'Champú de limpieza suave', 'MyTexture selección', 'cabello', array['limpieza','cuero cabelludo sensible'], 'Champú cosmético de referencia para limpiar cabello y cuero cabelludo.', 'Masajea suavemente el cuero cabelludo y enjuaga siguiendo el envase.', 'Evita el contacto con los ojos. Suspende si produce irritación.', '/assets/home-hair.webp'),
('acondicionador-hidratante', 'Acondicionador hidratante', 'MyTexture selección', 'cabello', array['hidratación','desenredo'], 'Acondicionador para facilitar el desenredo y acompañar el cuidado habitual del cabello.', 'Distribuye en largos según el envase y enjuaga si así lo indican las instrucciones.', 'Evita aplicar sobre piel irritada. Revisa los ingredientes antes de usar.', '/assets/home-curls.webp'),
('mascarilla-capilar', 'Mascarilla capilar', 'MyTexture selección', 'cabello', array['hidratación','uso semanal'], 'Producto cosmético de tratamiento externo para el cuidado ocasional de largos y puntas.', 'Usa con la frecuencia y el tiempo indicados por el fabricante.', 'No sustituye evaluación de problemas del cuero cabelludo. Suspende si irrita.', '/assets/home-curls.webp'),
('limpiador-hidratante-duo', 'Limpiador e hidratante básicos', 'MyTexture selección', 'mixta', array['rutina básica','uso diario'], 'Referencia de dos pasos cosméticos sencillos para piel y cabello, personalizable según necesidad.', 'Guarda por separado en tu colección los productos que elijas y sigue las instrucciones de cada envase.', 'La selección es informativa, no un diagnóstico ni recomendación médica personalizada.', '/assets/home-cleanse.webp')
on conflict (slug) do update set name = excluded.name, brand = excluded.brand, category = excluded.category,
  characteristics = excluded.characteristics, description = excluded.description,
  usage_instructions = excluded.usage_instructions, warnings = excluded.warnings, image_url = excluded.image_url, active = true;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: payment-profile-manual.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: doctor-patient-photos.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Run after appointments/chat migrations, including doctor-payments-booking-lock.sql.
-- Exposes basic patient contact/profile details and photos only to their assigned dermatologist.

drop function if exists public.get_my_doctor_patient_profiles(uuid[]);

create or replace function public.get_my_doctor_patient_profiles(p_patient_ids uuid[])
returns table (patient_id uuid, full_name text, avatar_path text, email text, age integer, gender text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'dermatologo'
  ) then
    raise exception 'Acceso de dermatólogo requerido.';
  end if;

  return query
    select p.id, p.full_name, p.avatar_path, u.email::text, p.age, p.gender
    from public.profiles p
    left join auth.users u on u.id = p.id
    where p.id = any(coalesce(p_patient_ids, array[]::uuid[]))
      and (
        exists (
          select 1 from public.appointments a
          where a.dermatologist_id = auth.uid()
            and a.user_id = p.id
            and a.status in ('pendiente', 'confirmada', 'completada')
        )
        or exists (
          select 1 from public.consultations c
          where c.dermatologist_id = auth.uid()
            and c.user_id = p.id
            and c.status in ('solicitada', 'aceptada', 'agendada', 'respondida')
        )
      );
end;
$$;
revoke all on function public.get_my_doctor_patient_profiles(uuid[]) from public, anon;
grant execute on function public.get_my_doctor_patient_profiles(uuid[]) to authenticated;

drop policy if exists "Assigned dermatologists read patient profile photos" on storage.objects;
create policy "Assigned dermatologists read patient profile photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'mytexture-private'
    and exists (
      select 1 from public.profiles p
      where p.avatar_path = storage.objects.name
        and p.id::text = (storage.foldername(storage.objects.name))[1]
        and (
          exists (
            select 1 from public.appointments a
            where a.dermatologist_id = auth.uid()
              and a.user_id = p.id
              and a.status in ('pendiente', 'confirmada', 'completada')
          )
          or exists (
            select 1 from public.consultations c
            where c.dermatologist_id = auth.uid()
              and c.user_id = p.id
              and c.status in ('solicitada', 'aceptada', 'agendada', 'respondida')
          )
        )
    )
    and exists (
      select 1 from public.profiles me
      where me.id = auth.uid() and me.role = 'dermatologo'
    )
  );

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: skin-scans.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Private photo follow-up history for the camera-based visual analysis feature.
-- Run after schema.sql. This stores photos and capture metadata only; no AI diagnosis.

create table if not exists public.skin_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_kind text not null check (scan_kind in ('piel', 'cabello')),
  photo_path text not null,
  face_detected boolean not null default false,
  analysis_status text not null default 'pendiente_api'
    check (analysis_status in ('pendiente_api', 'completado', 'fallido')),
  result jsonb,
  created_at timestamptz not null default now()
);

create index if not exists skin_scans_user_created
  on public.skin_scans (user_id, created_at desc);

alter table public.skin_scans enable row level security;
drop policy if exists "Users read own skin scans" on public.skin_scans;
create policy "Users read own skin scans" on public.skin_scans
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users save own skin scans" on public.skin_scans;
create policy "Users save own skin scans" on public.skin_scans
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users update own skin scans" on public.skin_scans;
create policy "Users update own skin scans" on public.skin_scans
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete own skin scans" on public.skin_scans;
create policy "Users delete own skin scans" on public.skin_scans
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.skin_scans from public, anon, authenticated;
grant select, insert, update, delete on public.skin_scans to authenticated;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: doctor-products.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Dermatologist-owned products for their private recommendation catalog.
create table if not exists public.doctor_products (
  id uuid primary key default gen_random_uuid(),
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  brand text not null default '' check (char_length(brand) <= 120),
  category text not null default 'piel' check (category in ('piel', 'cabello', 'mixta')),
  description text not null default '' check (char_length(description) <= 1200),
  usage_instructions text not null default '' check (char_length(usage_instructions) <= 800),
  warnings text not null default '' check (char_length(warnings) <= 800),
  image_url text check (image_url is null or char_length(image_url) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists doctor_products_owner_created
  on public.doctor_products (dermatologist_id, created_at desc);

alter table public.doctor_products enable row level security;

drop policy if exists "Dermatologists read own products" on public.doctor_products;
create policy "Dermatologists read own products" on public.doctor_products
  for select to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists add own products" on public.doctor_products;
create policy "Dermatologists add own products" on public.doctor_products
  for insert to authenticated with check (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists update own products" on public.doctor_products;
create policy "Dermatologists update own products" on public.doctor_products
  for update to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  ) with check (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists delete own products" on public.doctor_products;
create policy "Dermatologists delete own products" on public.doctor_products
  for delete to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

revoke all on public.doctor_products from anon, authenticated;
grant select, insert, update, delete on public.doctor_products to authenticated;

notify pgrst, 'reload schema';



-- =====================================================================
-- SOURCE SCRIPT: stripe-payment-before-acceptance.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: requirements-r38-r62.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: doctor-payments-booking-lock.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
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


-- =====================================================================
-- SOURCE SCRIPT: admin-requirements-r43-r62.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- MyTexture administration: R43, R47-R56, R59, R62.
-- Run after the project schema and all existing migrations, including
-- requirements-r38-r62.sql, dermatologist-dashboard.sql and
-- profile-products-reports-notifications.sql.
-- Never put an administrator secret/service_role key in the client.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null
);
revoke all on private.admin_members from public, anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.admin_members m where m.user_id = (select auth.uid()))
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

alter table public.profiles
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active','suspended','closed')),
  add column if not exists suspended_until timestamptz,
  add column if not exists dermatologist_status text not null default 'pending'
    check (dermatologist_status in ('pending','approved','rejected'));
-- Users may edit their own basic profile, never the administrative fields.
revoke update on public.profiles from authenticated;
grant update (full_name,age,gender,avatar_path,last_seen_at) on public.profiles to authenticated;
update public.profiles set dermatologist_status='approved'
where role='dermatologo' and dermatologist_status='pending' and exists (
  select 1 from public.doctor_profiles d where d.id=profiles.id and d.is_available
);
alter table public.doctor_profiles add column if not exists admin_approved boolean not null default false;
alter table public.doctor_profiles alter column is_available set default false;
update public.doctor_profiles d set admin_approved=true
where d.is_available and exists(select 1 from public.profiles p where p.id=d.id and p.dermatologist_status='approved');
update public.doctor_profiles set is_available=false where not admin_approved;
revoke insert,update on public.doctor_profiles from authenticated;
grant update(display_name,specialty,bio,consultation_fee,avatar_path,location_label,location_address,payment_currency,payment_method,payment_instructions)
  on public.doctor_profiles to authenticated;
create or replace function public.enforce_doctor_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.admin_approved then new.is_available:=false; end if;
  return new;
end; $$;
drop trigger if exists enforce_doctor_approval on public.doctor_profiles;
create trigger enforce_doctor_approval before insert or update on public.doctor_profiles
  for each row execute function public.enforce_doctor_approval();

create table if not exists public.admin_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  admin_id uuid not null references auth.users(id) on delete restrict,
  kind text not null check(kind in ('warning','suspension','account_removal')),
  reason text not null check(char_length(reason) between 3 and 1200),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  appeal_status text not null default 'none' check(appeal_status in ('none','pending','accepted','rejected')),
  appeal_text text,
  appeal_decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists admin_sanctions_user_created on public.admin_sanctions(user_id,created_at desc);
alter table public.admin_sanctions enable row level security;
revoke all on public.admin_sanctions from public,anon,authenticated;

create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  related_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.admin_notifications enable row level security;
drop policy if exists "Users read their admin notifications" on public.admin_notifications;
create policy "Users read their admin notifications" on public.admin_notifications
  for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.admin_notifications from public,anon,authenticated;
grant select on public.admin_notifications to authenticated;

create table if not exists public.dermatologist_payouts (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  amount numeric(10,2) not null check(amount >= 0),
  currency text not null default 'USD' check(currency ~ '^[A-Z]{3}$'),
  status text not null default 'due' check(status in ('due','paid','void')),
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dermatologist_payouts_status_created on public.dermatologist_payouts(status,created_at desc);
alter table public.dermatologist_payouts enable row level security;
revoke all on public.dermatologist_payouts from public,anon,authenticated;

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created on public.admin_audit_log(created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from public,anon,authenticated;

create table if not exists public.admin_retention_policies (
  data_category text primary key,
  retention_days integer,
  deletion_method text not null,
  enabled boolean not null default true,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  check(retention_days is null or retention_days between 1 and 36500)
);
insert into public.admin_retention_policies(data_category,retention_days,deletion_method) values
 ('failed_ai_requests',30,'Automático mediante purge_expired_failed_ai_requests() y pg_cron.'),
 ('user_profiles_and_activity',null,'Mientras la cuenta permanezca activa; eliminación por solicitud/cierre de cuenta.'),
 ('photos_and_scans',null,'Hasta que la persona elimine el archivo o cierre la cuenta.'),
 ('complaints_and_sanctions',null,'Mientras sean necesarios para resolver la denuncia y revisar una sanción; evaluar plazo legal antes de producción.'),
 ('payment_references',null,'Se conserva solo referencia/estado de la cita; nunca números de tarjeta.'),
 ('database_backups',7,'Retención gestionada por el plan y la configuración de copias de Supabase; revisar en Dashboard.')
on conflict(data_category) do nothing;

create or replace function public.purge_expired_failed_ai_requests()
returns bigint language plpgsql security definer set search_path = '' as $$
declare purge_days integer; removed_count bigint;
begin
  select coalesce(retention_days,30) into purge_days from public.admin_retention_policies
    where data_category='failed_ai_requests' and enabled;
  if not found then return 0; end if;
  update public.profiles set account_status='active',suspended_until=null
    where account_status='suspended' and suspended_until is not null and suspended_until<=now();
  delete from public.ai_requests where status in ('failed','pending') and created_at < now()-make_interval(days=>purge_days);
  get diagnostics removed_count=row_count;
  return removed_count;
end; $$;
revoke all on function public.purge_expired_failed_ai_requests() from public,anon,authenticated;
grant execute on function public.purge_expired_failed_ai_requests() to service_role;
alter table public.admin_retention_policies enable row level security;
revoke all on public.admin_retention_policies from public,anon,authenticated;

create or replace function public.request_sanction_review(p_sanction_id uuid,p_text text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para solicitar una revisión.'; end if;
  if char_length(btrim(coalesce(p_text,''))) not between 10 and 1500 then raise exception 'La explicación debe tener entre 10 y 1500 caracteres.'; end if;
  update public.admin_sanctions set appeal_status='pending',appeal_text=btrim(p_text)
  where id=p_sanction_id and user_id=auth.uid() and kind in ('warning','suspension') and appeal_status in ('none','rejected');
  if not found then raise exception 'No se pudo enviar la solicitud de revisión.'; end if;
end; $$;
revoke all on function public.request_sanction_review(uuid,text) from public,anon;
grant execute on function public.request_sanction_review(uuid,text) to authenticated;

create or replace function public.my_admin_cases()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return jsonb_build_object(
    'notifications',(select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc),'[]'::jsonb) from public.admin_notifications n where n.user_id=auth.uid()),
    'sanctions',(select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc),'[]'::jsonb) from public.admin_sanctions s where s.user_id=auth.uid())
  );
end; $$;
revoke all on function public.my_admin_cases() from public,anon;
grant execute on function public.my_admin_cases() to authenticated;

drop policy if exists "Platform admins read report evidence" on storage.objects;
create policy "Platform admins read report evidence" on storage.objects
  for select to authenticated using(bucket_id='mytexture-private' and public.is_platform_admin());

create or replace function public.admin_dashboard_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  return jsonb_build_object(
    'reports',(select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object(
        'reporter_name',rp.full_name,
        'reporter_role',rp.role,
        'doctor_name',dp.display_name,
        'patient_name',patient.full_name,
        'reported_person_name',case when r.reporter_id=r.dermatologist_id then patient.full_name else dp.display_name end,
        'reported_person_role',case when r.reporter_id=r.dermatologist_id then 'usuario' else 'dermatologo' end
      )), '[]'::jsonb)
      from public.consultation_reports r
      left join public.profiles rp on rp.id=r.reporter_id
      left join public.doctor_profiles dp on dp.id=r.dermatologist_id
      left join public.consultations c on c.id=r.consultation_id
      left join public.profiles patient on patient.id=c.user_id),
    'payouts',(select coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('doctor_name',d.display_name,'appointment_date',a.appointment_date)), '[]'::jsonb)
      from public.dermatologist_payouts x join public.doctor_profiles d on d.id=x.dermatologist_id join public.appointments a on a.id=x.appointment_id),
    'appointments',(select coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object('doctor_name',d.display_name,'patient_name',p.full_name)), '[]'::jsonb)
      from public.appointments a join public.doctor_profiles d on d.id=a.dermatologist_id join public.profiles p on p.id=a.user_id
      where a.status='completada' and a.payment_status='pagado' and not exists(select 1 from public.dermatologist_payouts x where x.appointment_id=a.id)),
    'users',(select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc), '[]'::jsonb) from public.profiles p),
    'doctors',(select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('display_name',d.display_name,'specialty',d.specialty,'is_available',d.is_available)), '[]'::jsonb)
      from public.profiles p join public.doctor_profiles d on d.id=p.id where p.role='dermatologo'),
    'sanctions',(select coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('full_name',p.full_name,'email',p.email)), '[]'::jsonb)
      from public.admin_sanctions s join public.profiles p on p.id=s.user_id),
    'appeals',(select coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('full_name',p.full_name,'email',p.email)), '[]'::jsonb)
      from public.admin_sanctions s join public.profiles p on p.id=s.user_id where s.appeal_status='pending'),
    'products',(select coalesce(jsonb_agg(to_jsonb(pc)), '[]'::jsonb) from public.product_catalog pc),
    'ai',(select jsonb_build_object('total',count(*),'pending',count(*) filter(where status='pending'),'failed',count(*) filter(where status='failed'),'completed',count(*) filter(where status='completed')) from public.ai_requests),
    'metrics',(select jsonb_build_object('users',(select count(*) from public.profiles),'doctors',(select count(*) from public.doctor_profiles),'reports',(select count(*) from public.consultation_reports),'appointments',(select count(*) from public.appointments),'products',(select count(*) from public.product_catalog),'payout_due',(select coalesce(sum(amount),0) from public.dermatologist_payouts where status='due'))),
    'audit',(select coalesce(jsonb_agg(to_jsonb(l)||jsonb_build_object('admin_email',u.email)), '[]'::jsonb) from (select * from public.admin_audit_log order by created_at desc limit 100) l join auth.users u on u.id=l.admin_id),
    'retention',(select coalesce(jsonb_agg(to_jsonb(x) order by data_category), '[]'::jsonb) from public.admin_retention_policies x)
  );
end; $$;
revoke all on function public.admin_dashboard_data() from public,anon;
grant execute on function public.admin_dashboard_data() to authenticated;

-- Messages are available only through this admin-checked, audited RPC.
create or replace function public.admin_ai_requests(p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare page_size integer:=greatest(1,least(coalesce(p_limit,50),100)); page_offset integer:=greatest(coalesce(p_offset,0),0); rows_json jsonb; total_rows bigint;
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  select count(*) into total_rows from public.ai_requests;
  select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc),'[]'::jsonb) into rows_json
  from (
    select a.id,a.user_id,p.full_name,p.email,a.conversation_id,a.prompt,a.response,a.status,a.created_at
    from public.ai_requests a left join public.profiles p on p.id=a.user_id
    order by a.created_at desc,a.id desc limit page_size offset page_offset
  ) page;
  insert into public.admin_audit_log(admin_id,action,entity_type,details)
  values(auth.uid(),'view_ai_messages','ai_requests',jsonb_build_object('records_returned',jsonb_array_length(rows_json),'offset',page_offset));
  return jsonb_build_object('items',rows_json,'total',total_rows,'limit',page_size,'offset',page_offset);
end; $$;
revoke all on function public.admin_ai_requests(integer,integer) from public,anon;
grant execute on function public.admin_ai_requests(integer,integer) to authenticated;

create or replace function public.admin_perform(p_action text,p_id text default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid; v_sanction uuid; v_message text; v_name text;
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  v_id:=nullif(p_id,'')::uuid;
  case p_action
  when 'resolve_report' then
    update public.consultation_reports set status=coalesce(p_data->>'status','revisada') where id=v_id and coalesce(p_data->>'status','revisada') in ('revisada','resuelta') returning reporter_id into v_user;
    if not found then raise exception 'Denuncia no encontrada.'; end if;
    v_message:=left(coalesce(p_data->>'message','La administración actualizó el estado de tu denuncia.'),1000);
    insert into public.admin_notifications(user_id,title,body,related_id) values(v_user,'Actualización de denuncia',v_message,v_id);
    insert into public.admin_notifications(user_id,title,body,related_id)
      select case when r.reporter_id=r.dermatologist_id then c.user_id else r.dermatologist_id end,
        'Actualización de denuncia','La administración actualizó el estado de una denuncia relacionada contigo.',v_id
      from public.consultation_reports r
      join public.consultations c on c.id=r.consultation_id
      where r.id=v_id
        and case when r.reporter_id=r.dermatologist_id then c.user_id else r.dermatologist_id end <> v_user;
  when 'record_payout' then
    insert into public.dermatologist_payouts(appointment_id,dermatologist_id,amount,currency)
    select a.id,a.dermatologist_id,a.consultation_fee,coalesce(a.payment_currency,'USD') from public.appointments a
    where a.id=v_id and a.status='completada' and a.payment_status='pagado'
    on conflict(appointment_id) do nothing;
    if not found then raise exception 'Solo se registra el pago de una cita completada y pagada, o ya fue registrada.'; end if;
  when 'pay_payout' then
    update public.dermatologist_payouts set status='paid',paid_at=now(),payment_reference=left(nullif(p_data->>'reference',''),160),updated_at=now()
    where id=v_id and status='due';
    if not found then raise exception 'Pago pendiente no encontrado.'; end if;
  when 'sanction' then
    v_user:=nullif(p_data->>'user_id','')::uuid;
    if p_data->>'kind' not in ('warning','suspension','account_removal') then raise exception 'Tipo de medida inválido.'; end if;
    v_message:=btrim(coalesce(p_data->>'reason',''));
    if char_length(v_message) not between 3 and 1200 then raise exception 'Escribe el motivo (3-1200 caracteres).'; end if;
    insert into public.admin_sanctions(user_id,admin_id,kind,reason,ends_at) values(v_user,auth.uid(),p_data->>'kind',v_message,nullif(p_data->>'ends_at','')::timestamptz) returning id into v_sanction;
    update public.profiles set account_status=case when p_data->>'kind'='account_removal' then 'closed' when p_data->>'kind'='suspension' then 'suspended' else account_status end,
      suspended_until=case when p_data->>'kind'='suspension' then nullif(p_data->>'ends_at','')::timestamptz else suspended_until end where id=v_user;
    if p_data->>'kind'='suspension' then
      update auth.users set banned_until=coalesce(nullif(p_data->>'ends_at','')::timestamptz,now()+interval '100 years') where id=v_user;
    elsif p_data->>'kind'='account_removal' then
      update auth.users set banned_until=now()+interval '100 years' where id=v_user;
    end if;
    insert into public.admin_notifications(user_id,title,body,related_id) values(v_user,'Decisión administrativa',v_message,v_sanction);
  when 'decide_appeal' then
    update public.admin_sanctions set appeal_status=p_data->>'decision',appeal_decided_at=now()
    where id=v_id and appeal_status='pending' and p_data->>'decision' in ('accepted','rejected') returning user_id into v_user;
    if not found then raise exception 'Solicitud de revisión no encontrada.'; end if;
    if p_data->>'decision'='accepted' then
      update public.profiles p set account_status='active',suspended_until=null where p.id=v_user and exists(select 1 from public.admin_sanctions s where s.id=v_id and s.kind='suspension');
      update auth.users set banned_until=null where id=v_user;
    end if;
    insert into public.admin_notifications(user_id,title,body,related_id) values(v_user,'Revisión de sanción',case when p_data->>'decision'='accepted' then 'Tu solicitud de revisión fue aceptada.' else 'Tu solicitud de revisión fue revisada y la medida se mantiene.' end,v_id);
  when 'review_doctor' then
    if p_data->>'decision' not in ('approved','rejected') then raise exception 'Decisión inválida.'; end if;
    update public.profiles set dermatologist_status=p_data->>'decision' where id=v_id and role='dermatologo';
    if not found then raise exception 'Perfil profesional no encontrado.'; end if;
    update public.doctor_profiles set admin_approved=(p_data->>'decision'='approved'),is_available=(p_data->>'decision'='approved') where id=v_id;
    insert into public.admin_notifications(user_id,title,body,related_id) values(v_id,'Revisión de perfil profesional',case when p_data->>'decision'='approved' then 'Tu perfil profesional fue aprobado.' else 'Tu perfil profesional no fue aprobado. Puedes actualizar la información y contactar al equipo.' end,v_id);
  when 'set_product' then
    update public.product_catalog set active=(p_data->>'active')::boolean where id=v_id;
    if not found then raise exception 'Producto no encontrado.'; end if;
  when 'edit_product' then
    update public.product_catalog set description=left(coalesce(p_data->>'description',description),2000),
      usage_instructions=left(coalesce(p_data->>'usage_instructions',usage_instructions),1200),
      warnings=left(coalesce(p_data->>'warnings',warnings),1200)
    where id=v_id;
    if not found then raise exception 'Producto no encontrado.'; end if;
  when 'set_account' then
    if p_data->>'status' not in ('active','suspended','closed') then raise exception 'Estado inválido.'; end if;
    update public.profiles set account_status=p_data->>'status',suspended_until=nullif(p_data->>'ends_at','')::timestamptz where id=v_id;
    if not found then raise exception 'Cuenta no encontrada.'; end if;
    if p_data->>'status'='active' then update auth.users set banned_until=null where id=v_id;
    elsif p_data->>'status' in ('suspended','closed') then update auth.users set banned_until=coalesce(nullif(p_data->>'ends_at','')::timestamptz,now()+interval '100 years') where id=v_id; end if;
  when 'purge_failed_ai' then
    perform public.purge_expired_failed_ai_requests();
  when 'update_retention' then
    if p_id<>'failed_ai_requests' then raise exception 'Este panel solo ajusta el borrado automático de solicitudes de IA. Los demás plazos siguen las reglas documentadas por categoría.'; end if;
    if p_id='failed_ai_requests' and p_data->>'enabled'='true' and coalesce(nullif(p_data->>'retention_days','')::integer,0)<1 then
      raise exception 'Define un plazo de al menos un día para borrar solicitudes de IA.';
    end if;
    update public.admin_retention_policies set retention_days=nullif(p_data->>'retention_days','')::integer,enabled=(p_data->>'enabled')::boolean,updated_by=auth.uid(),updated_at=now()
    where data_category=p_id;
    if not found then raise exception 'Política no encontrada.'; end if;
  else raise exception 'Acción administrativa desconocida.';
  end case;
  insert into public.admin_audit_log(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),p_action,coalesce(p_data->>'entity_type',p_action),p_id,coalesce(p_data,'{}'::jsonb));
  return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.admin_perform(text,text,jsonb) from public,anon;
grant execute on function public.admin_perform(text,text,jsonb) to authenticated;

-- R62: execute via Supabase Cron if pg_cron is enabled (daily, see setup guide).
notify pgrst,'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: requirements-r38-r42-r49-r53-completion.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Completa recibos, avisos administrativos y CRUD del catálogo.
-- Ejecutar después de requirements-r27-r35.sql,
-- profile-products-reports-notifications.sql y admin-requirements-r43-r62.sql.

begin;

-- R42: guardar el momento en que se confirma cada pago.
alter table public.appointments
  add column if not exists paid_at timestamptz;

create or replace function public.set_appointment_paid_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_status = 'pagado'
    and (tg_op = 'INSERT' or old.payment_status is distinct from 'pagado') then
    new.paid_at := coalesce(new.paid_at, now());
  end if;
  return new;
end;
$$;

revoke all on function public.set_appointment_paid_at() from public, anon, authenticated;
drop trigger if exists set_appointment_paid_at on public.appointments;
create trigger set_appointment_paid_at
before insert or update on public.appointments
for each row execute function public.set_appointment_paid_at();

-- R49: las personas pueden marcar como leídos solo sus propios avisos.
create or replace function public.mark_my_admin_notifications_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para actualizar tus avisos.'; end if;
  update public.admin_notifications
    set read_at = now()
    where user_id = auth.uid() and read_at is null;
end;
$$;

revoke all on function public.mark_my_admin_notifications_read() from public, anon;
grant execute on function public.mark_my_admin_notifications_read() to authenticated;

-- Los administradores también deben recibir los cambios del catálogo privado/inactivo.
drop policy if exists "Platform admins read all catalog products" on public.product_catalog;
create policy "Platform admins read all catalog products"
  on public.product_catalog for select to authenticated
  using (public.is_platform_admin());

-- R53: crear y actualizar el catálogo exclusivamente por RPC administrativo.
create or replace function public.admin_save_product(p_id uuid, p_product jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p_product->>'name', ''));
  v_brand text := btrim(coalesce(p_product->>'brand', 'MyTexture selección'));
  v_category text := lower(btrim(coalesce(p_product->>'category', '')));
  v_slug text;
  v_characteristics text[];
  v_action text;
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  if char_length(v_name) not between 2 and 160 then raise exception 'El nombre debe tener entre 2 y 160 caracteres.'; end if;
  if char_length(v_brand) not between 1 and 120 then raise exception 'La marca debe tener entre 1 y 120 caracteres.'; end if;
  if v_category not in ('piel','cabello','mixta') then raise exception 'La categoría debe ser piel, cabello o mixta.'; end if;
  if char_length(btrim(coalesce(p_product->>'description',''))) not between 3 and 2000 then raise exception 'La descripción debe tener entre 3 y 2000 caracteres.'; end if;
  if char_length(btrim(coalesce(p_product->>'usage_instructions',''))) not between 3 and 1200 then raise exception 'Las instrucciones deben tener entre 3 y 1200 caracteres.'; end if;
  if char_length(coalesce(p_product->>'warnings','')) > 1200 then raise exception 'Las advertencias no pueden superar 1200 caracteres.'; end if;
  if jsonb_typeof(coalesce(p_product->'characteristics','[]'::jsonb)) <> 'array' then raise exception 'Las características deben ser una lista.'; end if;

  v_slug := trim(both '-' from regexp_replace(lower(coalesce(nullif(p_product->>'slug',''),v_name)), '[^a-z0-9]+', '-', 'g'));
  if char_length(v_slug) < 2 then raise exception 'El nombre no genera un identificador válido.'; end if;
  v_characteristics := array(
    select left(btrim(item),80)
    from jsonb_array_elements_text(coalesce(p_product->'characteristics','[]'::jsonb)) as chars(item)
    where btrim(item) <> ''
    limit 12
  );

  if p_id is null then
    if exists(select 1 from public.product_catalog c where c.slug=v_slug) then
      v_slug := left(v_slug,100) || '-' || left(gen_random_uuid()::text,8);
    end if;
    insert into public.product_catalog(slug,name,brand,category,characteristics,description,usage_instructions,warnings,image_url,active)
    values(v_slug,v_name,v_brand,v_category,v_characteristics,btrim(p_product->>'description'),btrim(p_product->>'usage_instructions'),
      btrim(coalesce(p_product->>'warnings','')),nullif(btrim(coalesce(p_product->>'image_url','')),''),coalesce((p_product->>'active')::boolean,true))
    returning id into v_id;
    v_action := 'create_product';
  else
    if exists(select 1 from public.product_catalog c where c.slug=v_slug and c.id<>p_id) then
      v_slug := left(v_slug,100) || '-' || left(gen_random_uuid()::text,8);
    end if;
    update public.product_catalog set slug=v_slug,name=v_name,brand=v_brand,category=v_category,characteristics=v_characteristics,
      description=btrim(p_product->>'description'),usage_instructions=btrim(p_product->>'usage_instructions'),
      warnings=btrim(coalesce(p_product->>'warnings','')),image_url=nullif(btrim(coalesce(p_product->>'image_url','')),''),
      active=coalesce((p_product->>'active')::boolean,active)
    where id=p_id returning id into v_id;
    if not found then raise exception 'Producto no encontrado.'; end if;
    v_action := 'update_product';
  end if;

  insert into public.admin_audit_log(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),v_action,'product_catalog',v_id::text,jsonb_build_object('name',v_name,'slug',v_slug));
  return v_id;
end;
$$;
revoke all on function public.admin_save_product(uuid,jsonb) from public, anon;
grant execute on function public.admin_save_product(uuid,jsonb) to authenticated;

create or replace function public.admin_delete_product(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_name text;
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  delete from public.product_catalog where id=p_id returning name into v_name;
  if not found then raise exception 'Producto no encontrado.'; end if;
  insert into public.admin_audit_log(admin_id,action,entity_type,entity_id,details)
  values(auth.uid(),'delete_product','product_catalog',p_id::text,jsonb_build_object('name',v_name));
end;
$$;
revoke all on function public.admin_delete_product(uuid) from public, anon;
grant execute on function public.admin_delete_product(uuid) to authenticated;

-- R49: transmitir nuevos avisos administrativos en tiempo real cuando Realtime está activo.
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='admin_notifications') then
    alter publication supabase_realtime add table public.admin_notifications;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;


-- =====================================================================
-- SOURCE SCRIPT: catalog-product-images.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Preserve the shared catalog image when a user saves a product to their collection.
alter table public.products
  add column if not exists catalog_image_url text;

alter table public.products
  drop constraint if exists products_catalog_image_url_length;
alter table public.products
  add constraint products_catalog_image_url_length
  check (catalog_image_url is null or char_length(catalog_image_url) <= 1000);

notify pgrst, 'reload schema';

-- Repair legacy catalog images: the original SQL referenced JPG names that
-- are not deployed; the app ships the matching WebP assets instead.
update public.product_catalog
set image_url = case slug
  when 'limpiador-suave' then '/assets/home-cleanse.webp'
  when 'hidratante-ligera' then '/assets/home-skin.webp'
  when 'crema-nutritiva' then '/assets/home-skin.webp'
  when 'protector-solar' then '/assets/home-diversity.webp'
  when 'serum-hidratante' then '/assets/home-cleanse.webp'
  when 'champu-suave' then '/assets/home-hair.webp'
  when 'acondicionador-hidratante' then '/assets/home-curls.webp'
  when 'mascarilla-capilar' then '/assets/home-curls.webp'
  when 'limpiador-hidratante-duo' then '/assets/home-cleanse.webp'
  else image_url
end
where slug in ('limpiador-suave','hidratante-ligera','crema-nutritiva','protector-solar','serum-hidratante','champu-suave','acondicionador-hidratante','mascarilla-capilar','limpiador-hidratante-duo');

-- Saved copies inherit the fixed catalog image and remain independent records.
update public.products saved
set catalog_image_url = catalog.image_url
from public.product_catalog catalog
where saved.name = catalog.name
  and saved.brand = catalog.brand
  and (saved.catalog_image_url is null or saved.catalog_image_url like '/assets/%.jpg');

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: doctor-product-images.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Product images are public catalog assets, while writes remain limited to
-- authenticated dermatologists in their own storage folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mytexture-product-images', 'mytexture-product-images', true, 5242880, null)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = null;

drop policy if exists "Anyone can view MyTexture product images" on storage.objects;
create policy "Anyone can view MyTexture product images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'mytexture-product-images');

drop policy if exists "Dermatologists upload own product images" on storage.objects;
create policy "Dermatologists upload own product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

drop policy if exists "Dermatologists update own product images" on storage.objects;
create policy "Dermatologists update own product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  )
  with check (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

drop policy if exists "Dermatologists delete own product images" on storage.objects;
create policy "Dermatologists delete own product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: requirements-r62-data-erasure.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- R62: complete account erasure for all MyTexture-owned storage assets and
-- allow the account that initiated an administrative action to be deleted
-- without losing the non-identifying audit/sanction history.

alter table public.admin_sanctions
  alter column admin_id drop not null;
alter table public.admin_sanctions
  drop constraint if exists admin_sanctions_admin_id_fkey;
alter table public.admin_sanctions
  add constraint admin_sanctions_admin_id_fkey
  foreign key (admin_id) references auth.users(id) on delete set null;

alter table public.admin_audit_log
  alter column admin_id drop not null;
alter table public.admin_audit_log
  drop constraint if exists admin_audit_log_admin_id_fkey;
alter table public.admin_audit_log
  add constraint admin_audit_log_admin_id_fkey
  foreign key (admin_id) references auth.users(id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Authentication required';
  end if;

  -- Storage objects are not removed by auth.users foreign-key cascades.
  -- Both buckets use the account UUID as the first folder segment.
  delete from storage.objects
  where bucket_id in ('mytexture-private', 'mytexture-product-images')
    and (storage.foldername(name))[1] = account_id::text;

  -- Preserve action history while removing its direct administrator link.
  update public.admin_audit_log
    set entity_id = null,
        details = case
          when entity_id = account_id::text
            then jsonb_build_object('account_erased', true)
          else details - 'user_id' - 'profile_id' - 'account_id'
        end
    where entity_id = account_id::text
       or details->>'user_id' = account_id::text
       or details->>'profile_id' = account_id::text
       or details->>'account_id' = account_id::text;

  delete from auth.users where id = account_id;
  if not found then
    raise exception 'Account not found';
  end if;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';


-- =====================================================================
-- SOURCE SCRIPT: realtime.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Enable row-level secured Realtime updates for the CRUD tables used by MyTexture.
-- Run after the feature migrations that create optional tables.

grant select on
  public.profiles,
  public.routines,
  public.routine_events,
  public.products,
  public.progress_entries,
  public.consultations,
  public.ai_requests,
  public.doctor_profiles,
  public.doctor_availability,
  public.appointments,
  public.doctor_reviews
to authenticated;

do $$
declare
  table_name text;
  required_tables text[] := array[
    'profiles', 'routines', 'routine_events', 'products', 'progress_entries', 'consultations',
    'ai_requests', 'doctor_profiles', 'doctor_availability', 'appointments', 'doctor_reviews',
    'consultation_messages', 'consultation_reports', 'appointment_consultation_notes',
    'appointment_notifications', 'admin_notifications', 'product_catalog', 'skin_scans'
  ];
  relation_oid regclass;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'The supabase_realtime publication is missing. Enable Realtime in Supabase first.';
  end if;

  foreach table_name in array required_tables loop
    relation_oid := to_regclass(format('public.%I', table_name));
    if relation_oid is null then
      continue;
    end if;

    if not (select relrowsecurity from pg_class where oid = relation_oid) then
      raise exception 'RLS must be enabled on public.% before publishing it to Realtime.', table_name;
    end if;

    execute format('grant select on public.%I to authenticated', table_name);
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;

-- Broadcast deletes only through private, owner-scoped topics. Supabase does not
-- apply table RLS to Postgres Changes DELETE payloads.
-- Supabase already enables RLS on realtime.messages; do not ALTER this
-- managed table because the project SQL role is not its owner.
grant select on realtime.messages to authenticated;
drop policy if exists "MyTexture private row change topics" on realtime.messages;
create policy "MyTexture private row change topics"
  on realtime.messages for select to authenticated
  using (
    realtime.topic() = 'mytexture:user:' || (select auth.uid())::text
    or realtime.topic() = 'mytexture:directory'
  );

create or replace function public.broadcast_mytexture_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb;
  v_recipient_id uuid;
  recipients uuid[] := '{}'::uuid[];
  related_users uuid[] := '{}'::uuid[];
  directory_visible boolean := false;
begin
  row_data := to_jsonb(old);
  if row_data ? 'user_id' and nullif(row_data ->> 'user_id', '') is not null then
    recipients := array_append(recipients, (row_data ->> 'user_id')::uuid);
  end if;
  if row_data ? 'id' and tg_table_name in ('profiles', 'doctor_profiles') then
    recipients := array_append(recipients, (row_data ->> 'id')::uuid);
  end if;
  if row_data ? 'patient_id' and nullif(row_data ->> 'patient_id', '') is not null then
    recipients := array_append(recipients, (row_data ->> 'patient_id')::uuid);
  end if;
  if row_data ? 'reporter_id' and nullif(row_data ->> 'reporter_id', '') is not null then
    recipients := array_append(recipients, (row_data ->> 'reporter_id')::uuid);
  end if;
  if row_data ? 'dermatologist_id' and nullif(row_data ->> 'dermatologist_id', '') is not null then
    recipients := array_append(recipients, (row_data ->> 'dermatologist_id')::uuid);
  end if;

  if tg_table_name = 'consultation_messages' then
    select array[c.user_id, c.dermatologist_id] into related_users
    from public.consultations c where c.id = (row_data ->> 'consultation_id')::uuid;
    recipients := recipients || coalesce(related_users, '{}'::uuid[]);
  elsif tg_table_name = 'appointment_consultation_notes' then
    select array[a.user_id, a.dermatologist_id] into related_users
    from public.appointments a where a.id = (row_data ->> 'appointment_id')::uuid;
    recipients := recipients || coalesce(related_users, '{}'::uuid[]);
  end if;

  for v_recipient_id in
    select distinct recipient_uuid
    from unnest(recipients) as recipients_list(recipient_uuid)
    where recipient_uuid is not null
  loop
    perform realtime.broadcast_changes(
      'mytexture:user:' || v_recipient_id::text,
      tg_op, tg_op, tg_table_name, tg_table_schema, new, old
    );
  end loop;

  if tg_table_name = 'doctor_profiles' then
    directory_visible := coalesce((row_data ->> 'is_available')::boolean, false);
  elsif tg_table_name = 'doctor_availability' then
    directory_visible := coalesce((row_data ->> 'active')::boolean, false);
  elsif tg_table_name = 'product_catalog' then
    directory_visible := coalesce((row_data ->> 'active')::boolean, false);
  end if;

  if directory_visible then
    perform realtime.broadcast_changes(
      'mytexture:directory', tg_op, tg_op, tg_table_name, tg_table_schema, new, old
    );
  end if;
  return null;
end;
$$;

do $$
declare
  table_name text;
  delete_tables text[] := array[
    'profiles', 'routines', 'routine_events', 'products', 'progress_entries', 'consultations',
    'ai_requests', 'doctor_profiles', 'doctor_availability', 'appointments', 'doctor_reviews',
    'consultation_messages', 'consultation_reports', 'appointment_consultation_notes',
    'appointment_notifications', 'admin_notifications', 'product_catalog', 'skin_scans'
  ];
begin
  foreach table_name in array delete_tables loop
    if to_regclass(format('public.%I', table_name)) is null then
      continue;
    end if;
    execute format('drop trigger if exists mytexture_broadcast_delete on public.%I', table_name);
    execute format(
      'create trigger mytexture_broadcast_delete after delete on public.%I for each row execute function public.broadcast_mytexture_delete()',
      table_name
    );
  end loop;
end;
$$;

revoke all on function public.broadcast_mytexture_delete() from public, anon, authenticated;


-- =====================================================================
-- SOURCE SCRIPT: admin-inspection-realtime.sql
-- Apply scripts in this documented order to a fresh/compatible project.
-- =====================================================================
-- Detailed dermatologist/patient inspection and private admin realtime updates.
-- Run after supabase/admin-requirements-r43-r62.sql and supabase/realtime.sql.

create or replace function public.admin_doctor_details(p_doctor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acceso administrativo requerido.';
  end if;

  select jsonb_build_object(
    'profile', to_jsonb(p),
    'doctor_profile', to_jsonb(d),
    'hours', coalesce((
      select jsonb_agg(to_jsonb(schedule) order by schedule.weekday, schedule.start_time)
      from public.doctor_availability schedule where schedule.user_id = p_doctor_id
    ), '[]'::jsonb),
    'patients', coalesce((
      select jsonb_agg(to_jsonb(patient) || jsonb_build_object(
        'consultations_count', activity.consultations_count,
        'appointments_count', activity.appointments_count,
        'last_activity_at', activity.last_activity_at
      ) order by activity.last_activity_at desc nulls last)
      from public.profiles patient
      join (
        select interactions.patient_id,
          count(*) filter (where interactions.kind = 'consultation')::integer as consultations_count,
          count(*) filter (where interactions.kind = 'appointment')::integer as appointments_count,
          max(interactions.created_at) as last_activity_at
        from (
          select c.user_id as patient_id, c.created_at, 'consultation'::text as kind
          from public.consultations c where c.dermatologist_id = p_doctor_id
          union all
          select a.user_id as patient_id, a.created_at, 'appointment'::text as kind
          from public.appointments a where a.dermatologist_id = p_doctor_id
        ) interactions
        group by interactions.patient_id
      ) activity on activity.patient_id = patient.id
    ), '[]'::jsonb)
  ) into result
  from public.profiles p
  join public.doctor_profiles d on d.id = p.id
  where p.id = p_doctor_id and p.role = 'dermatologo';

  if result is null then raise exception 'No se encontró el perfil del dermatólogo.'; end if;
  insert into public.admin_audit_log(admin_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'view_doctor_details', 'doctor_profiles', p_doctor_id, jsonb_build_object('patients_returned', jsonb_array_length(result->'patients')));
  return result;
end;
$$;
revoke all on function public.admin_doctor_details(uuid) from public, anon;
grant execute on function public.admin_doctor_details(uuid) to authenticated;

create or replace function public.admin_ai_requests(p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  page_size integer := greatest(1, least(coalesce(p_limit, 50), 100));
  page_offset integer := greatest(coalesce(p_offset, 0), 0);
  rows_json jsonb;
  total_rows bigint;
begin
  if not public.is_platform_admin() then raise exception 'Acceso administrativo requerido.'; end if;
  select count(*) into total_rows from public.ai_requests;
  select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc), '[]'::jsonb) into rows_json
  from (
    select a.id, a.user_id, p.full_name, p.email, p.age, p.gender, p.role, p.account_status,
      p.created_at as profile_created_at, p.avatar_path, a.conversation_id, a.prompt, a.response, a.status, a.created_at
    from public.ai_requests a
    left join public.profiles p on p.id = a.user_id
    order by a.created_at desc, a.id desc limit page_size offset page_offset
  ) page;
  insert into public.admin_audit_log(admin_id, action, entity_type, details)
  values (auth.uid(), 'view_ai_messages', 'ai_requests', jsonb_build_object('records_returned', jsonb_array_length(rows_json), 'offset', page_offset));
  return jsonb_build_object('items', rows_json, 'total', total_rows, 'limit', page_size, 'offset', page_offset);
end;
$$;
revoke all on function public.admin_ai_requests(integer, integer) from public, anon;
grant execute on function public.admin_ai_requests(integer, integer) to authenticated;

grant select on realtime.messages to authenticated;
drop policy if exists "MyTexture admin realtime topic" on realtime.messages;
create policy "MyTexture admin realtime topic"
  on realtime.messages for select to authenticated
  using (realtime.topic() = 'mytexture:admins' and public.is_platform_admin());

create or replace function public.broadcast_admin_data_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and tg_table_name = 'profiles'
    and (to_jsonb(new) - 'last_seen_at') = (to_jsonb(old) - 'last_seen_at') then
    return new;
  end if;
  begin
    perform realtime.send(
      jsonb_build_object('table', tg_table_name, 'operation', tg_op),
      'ADMIN_DATA_CHANGED',
      'mytexture:admins',
      true
    );
  exception when others then
    raise warning 'Admin Realtime notification failed for %.%: %', tg_table_schema, tg_table_name, sqlerrm;
  end;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.broadcast_admin_data_change() from public, anon, authenticated;

do $$
declare
  table_name text;
  watched_tables text[] := array[
    'profiles', 'doctor_profiles', 'doctor_availability', 'appointments', 'consultations',
    'ai_requests', 'consultation_reports', 'dermatologist_payouts', 'product_catalog',
    'admin_sanctions', 'admin_notifications', 'admin_retention_policies', 'doctor_products'
  ];
begin
  foreach table_name in array watched_tables loop
    if to_regclass(format('public.%I', table_name)) is null then continue; end if;
    execute format('drop trigger if exists mytexture_admin_data_change on public.%I', table_name);
    execute format(
      'create trigger mytexture_admin_data_change after insert or update or delete on public.%I for each row execute function public.broadcast_admin_data_change()',
      table_name
    );
  end loop;
end;
$$;

