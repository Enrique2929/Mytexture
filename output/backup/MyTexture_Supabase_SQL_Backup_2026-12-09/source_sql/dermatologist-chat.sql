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
