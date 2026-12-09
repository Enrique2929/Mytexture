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
