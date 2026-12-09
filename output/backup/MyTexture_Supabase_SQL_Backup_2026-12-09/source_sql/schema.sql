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
