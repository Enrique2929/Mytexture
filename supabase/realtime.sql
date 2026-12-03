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
