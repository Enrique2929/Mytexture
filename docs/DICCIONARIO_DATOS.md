# Diccionario de datos de MyTexture

**Fuente:** 26 scripts SQL versionados en `supabase/`. La lista de ejecución está en `SUPABASE_SETUP.md`. Este documento resume las columnas visibles en el DDL fuente; cuando se modifique el esquema, vuelve a generar/revisar este inventario.

> El proyecto Supabase también mantiene `auth.users`, gestionada por Supabase Auth, y sus tablas internas de Storage/Realtime. No son tablas propias del esquema de MyTexture.

> `PK` identifica la clave primaria; `FK` la relación; `obligatorio en SQL` significa `NOT NULL`. Un campo con `default` suele poder omitirse en el `INSERT`. La interfaz o una RPC aún puede exigir reglas adicionales. `auth.users` lo gestiona Supabase Auth; no está entre las 26 tablas propias.

## Identidad y acceso

### `private.admin_members`
Lista privada de cuentas autorizadas para administrar MyTexture.

- `user_id`: `uuid` — PK; obligatorio en SQL; FK auth.users(id)
- `granted_at`: `timestamptz` — obligatorio en SQL; default now()
- `granted_by`: `uuid` — FK auth.users(id)

### `public.profiles`
Perfil de la cuenta, rol de usuario, estado y datos básicos.

- `account_status`: `text` — obligatorio en SQL; default 'active'; CHECK account_status in ('active','suspended','closed')
- `suspended_until`: `timestamptz`
- `dermatologist_status`: `text` — obligatorio en SQL; default 'pending'; CHECK dermatologist_status in ('pending','approved','rejected')
- `age`: `smallint` — CHECK age is null or age between 13 and 120
- `last_seen_at`: `timestamptz`
- `id`: `uuid` — PK; obligatorio en SQL; FK auth.users(id)
- `email`: `text`
- `full_name`: `text` — obligatorio en SQL; default ''
- `role`: `text` — obligatorio en SQL; default 'usuario'; CHECK role in ('usuario', 'dermatologo')
- `gender`: `text` — obligatorio en SQL; default 'mujer'; CHECK gender in ('hombre', 'mujer')
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()
- `avatar_path`: `text`

### `public.regular_user_signup_limits`
Contadores de límite de registros; guarda un hash y no la IP en claro.

- `ip_hash`: `text` — PK; obligatorio en SQL; CHECK ip_hash ~ '^[0-9a-f]{64}$'
- `window_started_at`: `timestamptz` — obligatorio en SQL
- `attempts`: `integer` — obligatorio en SQL; CHECK attempts > 0


## Cuidado personal

### `public.routines`
Rutinas personales, pasos, frecuencia y horario preferido.

- `reminder_weekday`: `smallint` — CHECK reminder_weekday is null or reminder_weekday between 0 and 6
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `title`: `text` — obligatorio en SQL; CHECK char_length(title) between 2 and 100
- `category`: `text` — obligatorio en SQL; default 'piel'; CHECK category in ('piel', 'cabello', 'mixta')
- `steps`: `text` — obligatorio en SQL; default ''
- `frequency`: `text` — obligatorio en SQL; default 'Diaria'
- `reminder_time`: `time`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()
- `image_path`: `text`
- `daypart`: `text` — obligatorio en SQL; default 'Ambas'; CHECK daypart in ('Mañana', 'Noche', 'Ambas')

### `public.routine_events`
Eventos o recordatorios individuales de una rutina.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `routine_id`: `uuid` — FK public.routines(id)
- `title`: `text` — obligatorio en SQL
- `due_at`: `timestamptz` — obligatorio en SQL
- `completed`: `boolean` — obligatorio en SQL; default false
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.products`
Colección privada de productos guardados por una persona.

- `catalog_image_url`: `text`
- `usage_instructions`: `text` — obligatorio en SQL; default ''
- `warnings`: `text` — obligatorio en SQL; default ''
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `name`: `text` — obligatorio en SQL
- `brand`: `text` — obligatorio en SQL; default ''
- `category`: `text` — obligatorio en SQL; default 'piel'; CHECK category in ('piel', 'cabello', 'mixta')
- `notes`: `text` — obligatorio en SQL; default ''
- `photo_path`: `text`
- `ai_recommended`: `boolean` — obligatorio en SQL; default false
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.product_catalog`
Catálogo compartido que administra la plataforma.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `slug`: `text` — obligatorio en SQL; único
- `name`: `text` — obligatorio en SQL
- `brand`: `text` — obligatorio en SQL; default 'MyTexture selección'
- `category`: `text` — obligatorio en SQL; CHECK category in ('piel', 'cabello', 'mixta')
- `characteristics`: `text[]` — obligatorio en SQL; default '{}'
- `description`: `text` — obligatorio en SQL
- `usage_instructions`: `text` — obligatorio en SQL
- `warnings`: `text` — obligatorio en SQL
- `image_url`: `text`
- `active`: `boolean` — obligatorio en SQL; default true
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.progress_entries`
Registros diarios de hábitos y evolución personal.

- `water_glasses`: `smallint` — obligatorio en SQL; default 0; CHECK water_glasses between 0 and 20
- `sunscreen_applied`: `boolean` — obligatorio en SQL; default false
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `skin_notes`: `text` — obligatorio en SQL; default ''
- `hair_notes`: `text` — obligatorio en SQL; default ''
- `skin_score`: `smallint` — CHECK skin_score is null or skin_score between 1 and 5
- `hair_score`: `smallint` — CHECK hair_score is null or hair_score between 1 and 5
- `photo_path`: `text`
- `entry_date`: `date` — obligatorio en SQL; default current_date
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.skin_scans`
Análisis visual consentido con referencia privada de la foto y resultado.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `scan_kind`: `text` — obligatorio en SQL; CHECK scan_kind in ('piel', 'cabello')
- `photo_path`: `text` — obligatorio en SQL
- `face_detected`: `boolean` — obligatorio en SQL; default false
- `analysis_status`: `text` — obligatorio en SQL; default 'pendiente_api'; CHECK analysis_status in ('pendiente_api', 'completado', 'fallido')
- `result`: `jsonb`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.ai_requests`
Preguntas y respuestas de IA asociadas al usuario y a una conversación.

- `conversation_id`: `uuid` — obligatorio en SQL; default gen_random_uuid()
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `prompt`: `text` — obligatorio en SQL
- `response`: `text`
- `status`: `text` — obligatorio en SQL; default 'pending'; CHECK status in ('pending', 'completed', 'failed')
- `read_at`: `timestamptz`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()


## Profesionales y consultas

### `public.doctor_profiles`
Ficha pública/profesional, ubicación, tarifas y disponibilidad del dermatólogo.

- `admin_approved`: `boolean` — obligatorio en SQL; default false
- `location_label`: `text` — obligatorio en SQL; default ''
- `location_address`: `text` — obligatorio en SQL; default ''
- `payment_currency`: `text` — obligatorio en SQL; default 'DOP'
- `payment_method`: `text`
- `payment_instructions`: `text` — obligatorio en SQL; default ''
- `id`: `uuid` — PK; obligatorio en SQL; FK auth.users(id)
- `display_name`: `text` — obligatorio en SQL
- `specialty`: `text` — obligatorio en SQL; default 'Dermatología clínica'
- `bio`: `text` — obligatorio en SQL; default ''
- `consultation_fee`: `numeric(10,2)` — CHECK consultation_fee is null or consultation_fee >= 0
- `avatar_path`: `text`
- `is_available`: `boolean` — obligatorio en SQL; default true
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.doctor_availability`
Días y horas que un dermatólogo publica para reservar.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `weekday`: `smallint` — obligatorio en SQL; CHECK weekday between 0 and 6
- `start_time`: `time` — obligatorio en SQL
- `end_time`: `time` — obligatorio en SQL
- `slot_minutes`: `smallint` — obligatorio en SQL; default 30; CHECK slot_minutes between 15 and 120
- `active`: `boolean` — obligatorio en SQL; default true
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.appointments`
Reservas, estado de la atención y datos de pago de cada cita.

- `rejection_note`: `text`
- `hidden_by_patient`: `boolean` — obligatorio en SQL; default false
- `hidden_by_doctor`: `boolean` — obligatorio en SQL; default false
- `payment_currency`: `text` — obligatorio en SQL; default 'DOP'
- `payment_method`: `text`
- `payment_instructions`: `text` — obligatorio en SQL; default ''
- `requested_duration_minutes`: `smallint` — obligatorio en SQL; default 30; CHECK requested_duration_minutes between 15 and 180
- `paid_at`: `timestamptz`
- `refund_status`: `text` — obligatorio en SQL; default 'none'; CHECK refund_status in ('none', 'processing', 'pending', 'succeeded', 'failed')
- `refunded_at`: `timestamptz`
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `appointment_date`: `date` — obligatorio en SQL
- `appointment_time`: `time` — obligatorio en SQL
- `reason`: `text` — obligatorio en SQL
- `status`: `text` — obligatorio en SQL; default 'pendiente'; CHECK status in ('pendiente', 'confirmada', 'completada', 'cancelada', 'rechazada')
- `payment_status`: `text` — obligatorio en SQL; default 'pendiente'; CHECK payment_status in ('pendiente', 'pagado', 'fallido', 'reembolsado')
- `payment_reference`: `text`
- `consultation_fee`: `numeric(10,2)`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.consultations`
Solicitudes de contacto y conversaciones entre usuario y profesional.

- `dermatologist_id`: `uuid` — FK public.doctor_profiles(id)
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `specialist`: `text` — obligatorio en SQL; default ''
- `topic`: `text` — obligatorio en SQL
- `message`: `text` — obligatorio en SQL
- `status`: `text` — obligatorio en SQL; default 'solicitada'; CHECK status in ('solicitada', 'agendada', 'respondida', 'cancelada')
- `scheduled_at`: `timestamptz`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.consultation_messages`
Mensajes de una conversación aceptada entre paciente y dermatólogo.

- `read_at`: `timestamptz`
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `consultation_id`: `uuid` — obligatorio en SQL; FK public.consultations(id)
- `sender_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `body`: `text` — obligatorio en SQL; CHECK char_length(body) between 1 and 5000
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.consultation_reports`
Denuncias sobre conversaciones, evidencia y respuestas profesionales.

- `professional_response`: `text`
- `responded_at`: `timestamptz`
- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `consultation_id`: `uuid` — obligatorio en SQL; FK public.consultations(id)
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `reporter_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `reason`: `text` — obligatorio en SQL; CHECK char_length(reason) between 3 and 120
- `details`: `text` — obligatorio en SQL; CHECK char_length(details) between 10 and 2000
- `status`: `text` — obligatorio en SQL; default 'pendiente'; CHECK status in ('pendiente', 'revisada', 'resuelta')
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `evidence_path`: `text`

### `public.appointment_consultation_notes`
Notas privadas de seguimiento asociadas a una cita.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `appointment_id`: `uuid` — obligatorio en SQL; FK public.appointments(id); único
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `observations`: `text` — obligatorio en SQL; default ''
- `recommendations`: `text` — obligatorio en SQL; default ''
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.doctor_reviews`
Valoraciones vinculadas a citas completadas.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `appointment_id`: `uuid` — obligatorio en SQL; FK public.appointments(id); único
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `patient_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `rating`: `smallint` — obligatorio en SQL; CHECK rating between 1 and 5
- `comment`: `text` — CHECK comment is null or char_length(comment) <= 500
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.doctor_products`
Productos que un dermatólogo comparte como recomendación.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `name`: `text` — obligatorio en SQL; CHECK char_length(name) between 2 and 120
- `brand`: `text` — obligatorio en SQL; default ''; CHECK char_length(brand) <= 120
- `category`: `text` — obligatorio en SQL; default 'piel'; CHECK category in ('piel', 'cabello', 'mixta')
- `description`: `text` — obligatorio en SQL; default ''; CHECK char_length(description) <= 1200
- `usage_instructions`: `text` — obligatorio en SQL; default ''; CHECK char_length(usage_instructions) <= 800
- `warnings`: `text` — obligatorio en SQL; default ''; CHECK char_length(warnings) <= 800
- `image_url`: `text` — CHECK image_url is null or char_length(image_url) <= 1000
- `active`: `boolean` — obligatorio en SQL; default true
- `created_at`: `timestamptz` — obligatorio en SQL; default now()


## Administración y pagos

### `public.appointment_notifications`
Avisos de cambios de estado de una cita.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `appointment_id`: `uuid` — obligatorio en SQL; FK public.appointments(id)
- `event_type`: `text` — obligatorio en SQL; CHECK event_type in ('confirmada', 'rechazada')
- `rejection_note`: `text`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `read_at`: `timestamptz`

### `public.appointment_refund_attempts`
Historial de intentos de reembolso Stripe; función opcional y de pruebas.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `appointment_id`: `uuid` — obligatorio en SQL; FK public.appointments(id)
- `requested_by`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `status`: `text` — obligatorio en SQL; CHECK status in ('processing', 'pending', 'succeeded', 'failed')
- `stripe_refund_id`: `text` — único
- `amount_cents`: `integer` — obligatorio en SQL; CHECK amount_cents > 0
- `reason`: `text` — obligatorio en SQL; CHECK reason in ('requested_by_customer', 'duplicate', 'fraudulent')
- `error_message`: `text`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.dermatologist_payouts`
Seguimiento administrativo de importes debidos o pagados al profesional.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `appointment_id`: `uuid` — obligatorio en SQL; FK public.appointments(id); único
- `dermatologist_id`: `uuid` — obligatorio en SQL; FK public.doctor_profiles(id)
- `amount`: `numeric(10,2)` — obligatorio en SQL; CHECK amount >= 0
- `currency`: `text` — obligatorio en SQL; default 'USD'; CHECK currency ~ '^[A-Z]{3}$'
- `status`: `text` — obligatorio en SQL; default 'due'; CHECK status in ('due','paid','void')
- `paid_at`: `timestamptz`
- `payment_reference`: `text`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.admin_sanctions`
Advertencias, suspensiones y decisiones de revisión de cuentas.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `admin_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `kind`: `text` — obligatorio en SQL; CHECK kind in ('warning','suspension','account_removal')
- `reason`: `text` — obligatorio en SQL; CHECK char_length(reason) between 3 and 1200
- `starts_at`: `timestamptz` — obligatorio en SQL; default now()
- `ends_at`: `timestamptz`
- `appeal_status`: `text` — obligatorio en SQL; default 'none'; CHECK appeal_status in ('none','pending','accepted','rejected')
- `appeal_text`: `text`
- `appeal_decided_at`: `timestamptz`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.admin_notifications`
Avisos persistentes asociados a una cuenta.

- `id`: `uuid` — PK; obligatorio en SQL; default gen_random_uuid()
- `user_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `title`: `text` — obligatorio en SQL
- `body`: `text` — obligatorio en SQL
- `related_id`: `uuid`
- `read_at`: `timestamptz`
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.admin_audit_log`
Registro de acciones administrativas para trazabilidad.

- `id`: `bigint` — PK; obligatorio en SQL
- `admin_id`: `uuid` — obligatorio en SQL; FK auth.users(id)
- `action`: `text` — obligatorio en SQL
- `entity_type`: `text` — obligatorio en SQL
- `entity_id`: `text`
- `details`: `jsonb` — obligatorio en SQL; default '{}'::jsonb
- `created_at`: `timestamptz` — obligatorio en SQL; default now()

### `public.admin_retention_policies`
Reglas administrativas de conservación de datos.

- `data_category`: `text` — PK; obligatorio en SQL
- `retention_days`: `integer`
- `deletion_method`: `text` — obligatorio en SQL
- `enabled`: `boolean` — obligatorio en SQL; default true
- `updated_by`: `uuid` — FK auth.users(id)
- `updated_at`: `timestamptz` — obligatorio en SQL; default now()
