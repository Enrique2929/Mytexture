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
