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
