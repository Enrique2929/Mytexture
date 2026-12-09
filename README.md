# MyTexture

<div align="center">
  <img src="src/assets/mytexture-logo-full.webp" alt="Logotipo de MyTexture" width="240" />
  <h1>MyTexture</h1>
  <p><strong>Cuidado de piel y cabello con seguimiento y conexión con dermatólogos.</strong></p>
  <p><strong>Equipo:</strong> Enrique Ogando y Jeremy Enmanuel</p>
</div>

## Objetivo

MyTexture reúne herramientas para organizar el cuidado personal, registrar hábitos, explorar productos y solicitar orientación profesional. Se creó para que las rutinas, el progreso, las citas y las conversaciones no queden repartidos entre aplicaciones distintas.

La app ayuda a resolver el seguimiento desordenado de rutinas, la falta de un historial personal, la dificultad de encontrar profesionales y la pérdida de contexto entre citas, chats y recomendaciones. La orientación de IA y el análisis visual son informativos; no diagnostican ni reemplazan una consulta.

## Estado del proyecto

**100% del alcance obligatorio acordado está implementado en el repositorio.** El porcentaje expresa el alcance funcional del código, no una certificación de producción ni la configuración de servicios remotos.

- R59 se registra como completo según el acuerdo del equipo. Los respaldos automáticos de Supabase dependen del plan contratado y se configuran en su panel.
- R15, asistente por voz, queda opcional.
- R44, reembolsos de Stripe, queda opcional y limitado a pruebas.
- R62, borrado integral de cuenta y archivos, queda opcional; el SQL está guardado en el proyecto.
- La APK nueva se generará desde Android Studio cuando el equipo termine los requisitos. Esta entrega no genera una APK.

## Áreas por rol

**Usuario:** Inicio, asistente de texto, análisis visual con consentimiento, historial privado, rutinas, recordatorios, progreso, productos, directorio de dermatólogos, citas, solicitudes, chat y avisos.

**Dermatólogo:** Perfil, tarifas, horarios, agenda, solicitudes, pagos asociados a citas, chat aceptado, recomendaciones de productos, notas de seguimiento y respuesta a denuncias.

**Administrador:** Resumen, denuncias, pagos a profesionales, cuentas, sanciones, aprobación de profesionales, catálogo, apelaciones, supervisión IA, auditoría y políticas de conservación.

El acceso admin requiere una cuenta agregada a private.admin_members en Supabase, contraseña válida y un código OTP enviado al email. Seleccionar el rol Admin no concede permisos por sí solo.

## Tecnologías y APIs

| Tecnología | Uso |
| --- | --- |
| Angular 22.2, TypeScript 6 | Interfaz, rutas, formularios y servicios. |
| Ionic 9 | Componentes de interfaz adaptable. |
| Capacitor 8 y Android Studio | Contenedor nativo Android. |
| Supabase Auth, PostgreSQL, RLS | Cuentas, datos y permisos por usuario/rol. |
| Supabase Storage y Realtime | Imágenes y actualización de chats, citas y avisos. |
| Supabase Edge Functions con Deno | Operaciones protegidas por secretos de servidor. |
| Gemini | Asistente de texto y explicación visual cuando se configura. |
| Hugging Face Space Pro-Coder/skin_ai | Clasificación experimental de imágenes de piel. |
| MediaPipe Tasks Vision | Detección local de rostro para ayudar al encuadre. |
| Stripe Checkout | Pagos de prueba, no cobros reales. |
| OpenStreetMap | Enlaces de ubicación del directorio. |
| Vitest, Playwright, ESLint y Prettier | Herramientas disponibles de calidad y pruebas. |

Las versiones efectivas están en package.json y en [Manual técnico](docs/MANUAL_TECNICO.md).

## Requisitos previos

- Node.js compatible con Angular CLI 22.2.4. El equipo usó Node v24.15.0; revisa el campo engines de @angular/cli instalado antes de cambiar la versión.
- npm y Git.
- Un proyecto Supabase para activar los flujos conectados.
- Para Android: Android Studio, JDK 21 y Android SDK Platform 37 para compileSdk; la app tiene target SDK 36 y min SDK 24.

## Instalar y ejecutar

En PowerShell:

    git clone https://github.com/Enrique2929/MyTexture.git
    Set-Location MyTexture
    npm ci
    Copy-Item src/environments/environment.example.ts src/environments/environment.ts
    Copy-Item src/environments/environment.prod.example.ts src/environments/environment.prod.ts

Edita los dos archivos de entorno y asigna la URL Supabase y la clave pública anon/publishable. No guardes service_role ni claves privadas en Angular.

Aplica las migraciones indicadas en [SUPABASE_SETUP.md](SUPABASE_SETUP.md) y ejecuta:

    npm start

Abre http://localhost:4200. La compilación de producción se escribe en www.

## Android y APK

Cuando los cambios estén listos:

    npm ci
    npm run android:sync
    npm run android:open

En Android Studio, espera Gradle Sync. Para instalar en un teléfono, abre Build > Generate Signed App Bundle or APK, selecciona APK, variante release y tu keystore. Pulsa Locate al terminar; la salida suele quedar en android/app/release/app-release.apk.

Copia el APK al teléfono, ábrelo desde Archivos y permite temporalmente la instalación para esa aplicación de origen. Para Google Play se suele generar AAB y entregar desde Play Console. La edición de código no actualiza una APK ya instalada; hace falta sincronizar y volver a generar el paquete.

En equipos Windows con poca memoria, antes de sincronizar:

    $env:NODE_OPTIONS="--max-old-space-size=4096"
    npm run android:sync

Cierra programas pesados mientras compila. Esta entrega no genera el APK.

## Base de datos, buckets y Edge Functions

La carpeta activa `supabase/` contiene **26 scripts SQL**. Aplica cada migración en el orden de [SUPABASE_SETUP.md](SUPABASE_SETUP.md); no las ejecutes alfabéticamente ni ejecutes el bundle además de los archivos individuales. El ZIP incluye las fuentes SQL, no registros, contraseñas, fotos almacenadas ni una copia PITR.

**Ejecutar SQL no basta para que otra persona tenga la app funcionando.** También debe crear su proyecto Supabase, configurar URL y clave pública en los archivos de entorno, Auth/SMTP y URLs permitidas, desplegar las Edge Functions necesarias, guardar secretos en Supabase, y conectar los proveedores que use. Después debe validar RLS, Storage, Realtime y los flujos con sus propias cuentas. El código está en el repositorio; el ZIP de respaldo es solo de esquema SQL.

`auth.users` pertenece a Supabase Auth y no se crea desde estas tablas. Las 26 tablas propias y **todos sus campos, tipos, claves y restricciones de columna** están en el inventario plegable. Los nombres y reglas se derivan del SQL activo; las políticas RLS y los RPC también pueden restringir quién escribe y qué flujo debe usarse.

> `PK` identifica la clave primaria; `FK` la relación; `obligatorio en SQL` significa `NOT NULL`. Un campo con `default` suele poder omitirse en el `INSERT`. La interfaz o una RPC aún puede exigir reglas adicionales. `auth.users` lo gestiona Supabase Auth; no está entre las 26 tablas propias.

<details>
<summary>Identidad y acceso</summary>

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

</details>


<details>
<summary>Cuidado personal</summary>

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

</details>


<details>
<summary>Profesionales y consultas</summary>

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

</details>


<details>
<summary>Administración y pagos</summary>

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

</details>


### Buckets de Storage

| Bucket | Visibilidad | Contenido/reglas |
| --- | --- | --- |
| `mytexture-private` | Privado | Fotos personales, análisis, evidencias y rutas de perfil. Límite configurado: 5 MB; JPG, PNG y WebP. RLS limita acceso a la cuenta y a relaciones autorizadas; la foto profesional publicada tiene una política de lectura específica. |
| `mytexture-product-images` | Público | Imágenes de productos recomendados por dermatólogos. Límite 5 MB; lectura pública; escritura/edición/borrado solo para dermatólogos en su propia carpeta. |

### Edge Functions versionadas

| Función | Para qué sirve |
| --- | --- |
| `register-regular-user` | Registro de usuario normal con límite por IP hasheada y creación de cuenta en el servidor. |
| `mytexture-assistant` | Asistente Gemini de texto/imagen; valida sesión y guarda la conversación. Requiere `GEMINI_API_KEY`. |
| `rapid-responder` | Análisis experimental de piel con el Space `Pro-Coder/skin_ai`; requiere sesión y consentimiento de foto. |
| `create-stripe-checkout` | Crea Checkout de Stripe para cita en modo de prueba; tarjeta configurada en USD. |
| `verify-stripe-payment` | Verifica la sesión de pago con Stripe y confirma el estado de la cita. |
| `stripe-webhook` | Valida firma del webhook y sincroniza eventos de pago. |
| `refund-appointment` | Reembolso total de una cita pagada con tarjeta, solo Sandbox y cuentas autorizadas; alcance opcional. |

`SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SERVICE_ROLE_KEY` se configuran o proveen en el entorno de funciones según Supabase. Añade `STRIPE_SECRET_KEY` de prueba y `STRIPE_WEBHOOK_SECRET` para pagos, `GEMINI_API_KEY` para el asistente, y `APP_URL` para enlaces/cors. `GEMINI_MODEL` y `MYTEXTURE_AI_SYSTEM_PROMPT` son opcionales; `STRIPE_REFUND_ADMIN_USER_IDS` se usa solo con la función opcional de reembolsos. **Nunca pongas claves secretas en Angular, el README o GitHub.** Consulta [SUPABASE_SETUP.md](SUPABASE_SETUP.md) y [supabase/STRIPE_TEST_SETUP.md](supabase/STRIPE_TEST_SETUP.md).

Para leer todos los campos en forma independiente, abre [docs/DICCIONARIO_DATOS.md](docs/DICCIONARIO_DATOS.md). El [diagrama lógico](docs/DIAGRAMA_BASE_DATOS.md) y el [PDF](output/pdf/MyTexture_Diagrama_Base_Datos.pdf) ilustran las relaciones; el [ZIP](output/backup/MyTexture_Supabase_SQL_Backup_2026-12-09.zip) conserva los SQL fuente.

## Guías

- [Manual de usuario Markdown](docs/MANUAL_USUARIO.md)
- [Manual de usuario PDF](output/pdf/MyTexture_Manual_Usuario_Completo.pdf)
- [Manual técnico](docs/MANUAL_TECNICO.md)
- [Manual técnico PDF](output/pdf/MyTexture_Manual_Tecnico_Completo.pdf)
- [Informe R01–R62 actualizado](output/pdf/MyTexture_Manual_R01-R62_Capturas_100.pdf)
- [Diccionario completo: 26 tablas y 242 campos](docs/DICCIONARIO_DATOS.md)
- [Diagrama de base de datos PDF](output/pdf/MyTexture_Diagrama_Base_Datos.pdf)
- [Configuración de Supabase](SUPABASE_SETUP.md)
- [Requisitos del panel admin](docs/ADMIN_REQUIREMENTS.md)
- [Compatibilidad](docs/COMPATIBILITY.md)
- [Prueba de Stripe](supabase/STRIPE_TEST_SETUP.md)
- [Presentación PowerPoint](output/presentation/MyTexture_Presentacion_Proyecto.pptx)
- [Respaldo SQL ZIP](output/backup/MyTexture_Supabase_SQL_Backup_2026-12-09.zip)

## Comandos

| Comando | Uso |
| --- | --- |
| npm ci | Instala dependencias del lockfile. |
| npm start | Servidor local. |
| npm run build | Compila recursos en www. |
| npm run android:sync | Compila y sincroniza con Capacitor. |
| npm run android:open | Abre Android Studio. |
| npm run lint | ESLint, tipos E2E y formato. |
| npm run test:unit | Pruebas unitarias configuradas. |
| npm run test:e2e | Recorridos Playwright configurados. |

## Rutas

| Ruta | Función |
| --- | --- |
| /home | Inicio público. |
| /choose | Selección de rol. |
| /register | Registro. |
| /login | Inicio de sesión de usuario, dermatólogo o admin. |
| /dashboard | Panel autenticado. |
| /admin | Panel para cuentas admin autorizadas. |
| /revision-sanciones | Consulta o apelación de medidas. |
| /reset-password | Recuperación de contraseña. |

## Seguridad

Las claves privadas deben estar en Supabase Edge Functions Secrets. La clave pública del cliente requiere RLS. Las fotos se envían a proveedores solo con consentimiento. La IA y los análisis no ofrecen diagnóstico médico. No publiques archivos de entorno, keystores, tokens, contraseñas ni datos reales de prueba.

