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
