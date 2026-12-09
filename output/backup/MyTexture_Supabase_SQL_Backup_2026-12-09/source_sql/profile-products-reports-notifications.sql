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
