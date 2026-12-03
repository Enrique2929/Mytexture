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
