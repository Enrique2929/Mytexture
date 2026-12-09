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
