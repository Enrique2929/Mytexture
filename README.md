<div align="center">
  <img src="src/assets/mytexture-logo-full.png" alt="Logotipo oficial de MyTexture" width="220" />
  <h1>MyTexture</h1>
  <img src="https://readme-typing-svg.demolab.com?font=DM+Sans&amp;weight=600&amp;size=19&amp;pause=1200&amp;color=55A9C6&amp;center=true&amp;vCenter=true&amp;width=760&amp;lines=Rutinas%2C+progreso+y+orientaci%C3%B3n;Piel+y+cabello+con+seguimiento;Conexi%C3%B3n+con+dermat%C3%B3logos" alt="Animación: rutinas, progreso y orientación para piel y cabello" />
  <p><strong>Bienestar de piel y cabello, seguimiento personal y conexión con dermatólogos.</strong></p>
  <p><strong>Creador:</strong> Enrique Ogando &nbsp; · &nbsp; <strong>Colaborador:</strong> Jeremy Enmanuel</p>
</div>

<details open>
<summary><strong>🧭 Menú de navegación</strong></summary>
<p align="center">
  <a href="#sobre-mytexture">Sobre MyTexture</a> ·
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#tecnologias">Tecnologías</a> ·
  <a href="#estructura-del-proyecto">Estructura</a> ·
  <a href="#clonar-y-ejecutar">Clonar y ejecutar</a> ·
  <a href="#configurar-supabase">Supabase</a> ·
  <a href="#base-de-datos">Base de datos</a> ·
  <a href="#storage-y-archivos">Storage</a> ·
  <a href="#edge-functions">Edge Functions</a> ·
  <a href="#android">Android</a> ·
  <a href="#seguridad-y-privacidad">Seguridad</a> ·
  <a href="#manual-de-usuario">Manual de usuario</a>
</p>
</details>

> GitHub permite que este menú se despliegue y que sus enlaces salten a cada sección. La vista de README no permite ejecutar animaciones CSS o JavaScript personalizadas.

## Objetivo

MyTexture reúne herramientas para organizar el cuidado personal, registrar hábitos, explorar productos y solicitar orientación profesional. Se creó para que las rutinas, el progreso, las citas y las conversaciones no queden repartidos entre aplicaciones distintas.

La app ayuda a resolver el seguimiento desordenado de rutinas, la falta de un historial personal, la dificultad de encontrar profesionales y la pérdida de contexto entre citas, chats y recomendaciones. La orientación de IA y el análisis visual son informativos; no diagnostican ni reemplazan una consulta.

## Sobre MyTexture

**El repositorio reúne el 100% del alcance acordado para el proyecto.** Esto describe las funciones incluidas en el código; el despliegue todavía necesita la configuración del proyecto Supabase, los proveedores externos y las credenciales propias del equipo.

La aplicación se desarrolla como una app web adaptable y puede empaquetarse para Android con Capacitor. La APK se genera en Android Studio al preparar una versión para instalar o compartir.

## Funcionalidades

### Usuario

Inicio, asistente de texto, análisis visual con consentimiento, historial privado, rutinas y recordatorios, progreso, productos, directorio de dermatólogos, citas, solicitudes, chat, avisos y perfil.

### Dermatólogo

Perfil profesional, especialidad, tarifas, horarios, agenda, solicitudes, pagos asociados a citas, chat aceptado, recomendaciones de productos, notas de seguimiento y respuestas a denuncias.

### Administrador

Resumen de actividad, denuncias, pagos a profesionales, cuentas, sanciones, aprobación de profesionales, catálogo, revisiones, supervisión de IA, auditoría y políticas de conservación.

La cuenta administrativa se autoriza desde Supabase en `private.admin_members`. El acceso requiere credenciales válidas, un código OTP enviado al correo y una nueva comprobación de autorización en el servidor. Elegir el rol “Admin” no concede privilegios.

## Tecnologías

<p align="center">
  <a href="https://angular.dev"><img alt="Angular" src="https://img.shields.io/badge/Angular-DD0031?style=for-the-badge&logo=angular&logoColor=white"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white"></a>
  <a href="https://ionicframework.com"><img alt="Ionic" src="https://img.shields.io/badge/Ionic-3880FF?style=for-the-badge&logo=ionic&logoColor=white"></a>
  <a href="https://capacitorjs.com"><img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-119EFF?style=for-the-badge&logo=capacitor&logoColor=white"></a>
  <a href="https://supabase.com"><img alt="Supabase" src="https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white"></a>
  <a href="https://deno.com"><img alt="Deno" src="https://img.shields.io/badge/Deno-000000?style=for-the-badge&logo=deno&logoColor=white"></a>
  <a href="https://ai.google.dev/gemini-api"><img alt="Gemini" src="https://img.shields.io/badge/Gemini-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white"></a>
  <a href="https://huggingface.co"><img alt="Hugging Face" src="https://img.shields.io/badge/Hugging%20Face-FFD21E?style=for-the-badge&logo=huggingface&logoColor=black"></a>
  <a href="https://ai.google.dev/edge/mediapipe/solutions/vision"><img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-0097A7?style=for-the-badge&logo=mediapipe&logoColor=white"></a>
  <a href="https://stripe.com"><img alt="Stripe" src="https://img.shields.io/badge/Stripe-635BFF?style=for-the-badge&logo=stripe&logoColor=white"></a>
  <a href="https://www.openstreetmap.org"><img alt="OpenStreetMap" src="https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=for-the-badge&logo=openstreetmap&logoColor=white"></a>
  <a href="https://developer.android.com/studio"><img alt="Android Studio" src="https://img.shields.io/badge/Android%20Studio-3DDC84?style=for-the-badge&logo=androidstudio&logoColor=white"></a>
  <a href="https://nodejs.org"><img alt="Node.js" src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white"></a>
  <a href="https://www.postgresql.org"><img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white"></a>
  <a href="https://rxjs.dev"><img alt="RxJS" src="https://img.shields.io/badge/RxJS-B7178C?style=for-the-badge&logo=reactivex&logoColor=white"></a>
  <a href="https://vitest.dev"><img alt="Vitest" src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white"></a>
  <a href="https://playwright.dev"><img alt="Playwright" src="https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white"></a>
  <a href="https://eslint.org"><img alt="ESLint" src="https://img.shields.io/badge/ESLint-4B32C3?style=for-the-badge&logo=eslint&logoColor=white"></a>
  <a href="https://prettier.io"><img alt="Prettier" src="https://img.shields.io/badge/Prettier-F7B93E?style=for-the-badge&logo=prettier&logoColor=black"></a>
</p>

| Tecnología | Versión o servicio | Uso en el proyecto |
| --- | --- | --- |
| Angular | 22.2.x | Componentes, páginas, rutas, formularios y servicios. |
| TypeScript | 6.0.x | Lenguaje principal del cliente. |
| Ionic Angular | 9.0.x | Componentes adaptables para web y móvil. |
| Capacitor | 8.6.x | Empaquetado y puente nativo Android. |
| Supabase | Auth, PostgreSQL, RLS, Storage y Realtime | Autenticación, datos, permisos, fotos y eventos. |
| Deno Edge Runtime | Edge Functions | Operaciones de servidor y uso seguro de secretos. |
| Gemini | API generativa | Asistente informativo de texto e imagen. |
| Hugging Face | Space `Pro-Coder/skin_ai` | Estimación visual experimental de piel. |
| MediaPipe Tasks Vision | 1.2.x | Detección local de rostro para ayudar al encuadre. |
| Stripe Checkout | Sandbox | Flujo de pago con tarjeta en modo de prueba. |
| OpenStreetMap | Enlaces de mapa | Ubicación de profesionales. |
| Vitest, Playwright, ESLint, Prettier | Herramientas de desarrollo | Pruebas y estilo de código disponibles en el repositorio. |

Las versiones instaladas se fijan en `package-lock.json`; las versiones declaradas y los comandos se encuentran en `package.json`.

## Arquitectura general

```mermaid
flowchart LR
  U[Usuario] --> UI[Angular + Ionic]
  D[Dermatólogo] --> UI
  A[Administrador autorizado] --> UI
  UI --> CAP[Capacitor / Android]
  UI --> AUTH[Supabase Auth]
  UI --> DB[(PostgreSQL + RLS)]
  UI --> ST[Supabase Storage]
  UI --> RT[Supabase Realtime]
  UI --> EF[Edge Functions]
  EF --> AI[Gemini / Hugging Face]
  EF --> PAY[Stripe Sandbox]
```

## Estructura del proyecto

```text
MyTexture/
├── src/                         # App Angular/Ionic, rutas, estilos y recursos visuales
│   ├── app/                     # Pantallas y servicios por rol
│   ├── assets/                  # Logotipo MyTexture e imágenes de la app
│   └── environments/            # Plantillas de configuración Supabase
├── supabase/
│   ├── functions/               # Edge Functions Deno
│   └── *.sql                    # Esquema, políticas y migraciones PostgreSQL
├── android/                     # Proyecto nativo generado y mantenido por Capacitor
├── public/                      # Recursos públicos y cabeceras de despliegue
├── output/pdf/                  # Manual de usuario ilustrado
├── capacitor.config.ts          # Identificador y nombre de app móvil
├── package.json                 # Scripts y dependencias
└── README.md                    # Esta guía
```

## Requisitos previos

- Git.
- Node.js `^22.22.3`, `^24.15.0` o `>=26.0.0`, según el rango configurado por Angular CLI en este proyecto.
- npm `8+`.
- Un proyecto Supabase para activar los flujos conectados.
- Para Android: Android Studio, JDK 21 y Android SDK Platform 37. La app usa `targetSdk 36` y `minSdk 24`.

## Clonar y ejecutar

```powershell
git clone https://github.com/Enrique2929/MyTexture.git
Set-Location MyTexture
npm ci
```

### Crear los archivos de entorno

Las plantillas están en `src/environments/`. Copia cada una y configura únicamente la URL y la clave pública de tu propio proyecto Supabase:

```powershell
Copy-Item src/environments/environment.example.ts src/environments/environment.ts
Copy-Item src/environments/environment.prod.example.ts src/environments/environment.prod.ts
```

Edita los dos archivos y asigna `supabaseUrl` y `supabaseAnonKey` (clave `anon` o `publishable`). No pongas `service_role`, claves de Gemini ni claves privadas de Stripe en Angular.

Inicia la app web:

```powershell
npm start
```

Abre `http://localhost:4200`. Para compilar la versión web optimizada, usa `npm run build`; los recursos de Capacitor se generan en `www/`.

### Comandos disponibles

| Comando | Acción |
| --- | --- |
| `npm start` | Inicia Angular en modo desarrollo. |
| `npm run build` | Compila el cliente web. |
| `npm run android:sync` | Compila la web y sincroniza los recursos Android con Capacitor. |
| `npm run android:open` | Abre el proyecto nativo en Android Studio. |
| `npm run lint` | Ejecuta ESLint, el chequeo configurado para E2E y Prettier en modo revisión. |
| `npm run test:unit` | Ejecuta las pruebas unitarias configuradas. |
| `npm run test:e2e` | Ejecuta los recorridos Playwright configurados. |

## Android

Cuando los cambios estén listos:

    npm ci
    npm run android:sync
    npm run android:open

En Android Studio, espera Gradle Sync. Para instalar en un teléfono, abre Build > Generate Signed App Bundle or APK, selecciona APK, variante release y tu keystore. Pulsa Locate al terminar; la salida suele quedar en android/app/release/app-release.apk.

Copia el APK al teléfono, ábrelo desde Archivos y permite temporalmente la instalación para esa aplicación de origen. Para Google Play se suele generar AAB y entregar desde Play Console. La edición de código no actualiza una APK ya instalada; hace falta sincronizar y volver a generar el paquete.

En equipos Windows con poca memoria, antes de sincronizar:

    $env:NODE_OPTIONS="--max-old-space-size=4096"
    npm run android:sync

Cierra programas pesados mientras compila. Este repositorio contiene el proyecto Android y los recursos sincronizados; la APK se debe generar en Android Studio.

## Configurar Supabase

1. Crea un proyecto Supabase y copia su **Project URL** y **publishable/anon key** a los dos archivos de entorno.
2. En el **SQL Editor** del nuevo proyecto, aplica los scripts de la lista en el orden indicado. No los ejecutes alfabéticamente. Si una consulta da error, detente y resuelve el error antes de ejecutar la siguiente.
3. En **Authentication → URL Configuration**, añade la URL local `http://localhost:4200` y las URL reales de publicación.
4. En **Authentication → Sign In / Providers → Email**, habilita la confirmación por correo. En las plantillas de confirmación y Magic Link usa `{{ .Token }}` para enviar un código OTP.
5. Configura SMTP para que Supabase pueda enviar códigos a las cuentas de correo de los usuarios. Configura límites de envío razonables y conserva las claves SMTP solo en Supabase.
6. Despliega las Edge Functions y guarda las claves de Gemini y Stripe como secretos del proyecto, nunca dentro del código Angular.
7. Crea y verifica cuentas de prueba para usuario, dermatólogo y administrador; valida sus permisos antes de publicar.

<details>
<summary>Orden de las migraciones SQL del proyecto</summary>

1. `schema.sql`
2. `regular-user-signup-rate-limit.sql`
3. `dermatologist-chat.sql`
4. `dermatologist-dashboard.sql`
5. `appointments-ratings.sql`
6. `progress-scheduling-chat.sql`
7. `chat-enhancements.sql`
8. `consultation-report-replies.sql`
9. `dermatologist-avatars.sql`
10. `profile-products-reports-notifications.sql`
11. `dermatologist-chat-reports.sql`
12. `requirements-r27-r35.sql`
13. `payment-profile-manual.sql`
14. `doctor-patient-photos.sql`
15. `skin-scans.sql`
16. `doctor-products.sql`
17. `stripe-payment-before-acceptance.sql`
18. `requirements-r38-r62.sql`
19. `doctor-payments-booking-lock.sql`
20. `admin-requirements-r43-r62.sql`
21. `requirements-r38-r42-r49-r53-completion.sql`
22. `catalog-product-images.sql`
23. `doctor-product-images.sql`
24. `realtime.sql`
25. `admin-inspection-realtime.sql`

</details>

**Ejecutar el SQL no basta para iniciar la aplicación completa.** Cada equipo necesita su propio proyecto Supabase, variables de entorno, SMTP, URLs permitidas, funciones desplegadas, secretos de los proveedores y políticas RLS/Storage/Realtime vigentes. El código fuente no incluye cuentas ni datos reales de Supabase.

## Base de datos

El repositorio contiene **26 tablas propias y 242 campos** derivados del SQL versionado. La tabla de autenticación `auth.users` es administrada por Supabase y se referencia desde varias tablas, pero no forma parte de esas 26. El inventario que sigue muestra cada campo, tipo SQL, clave, nulabilidad, valor por defecto y las restricciones expresadas en el DDL.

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
Historial de intentos de reembolso Stripe para citas pagadas con tarjeta.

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


## Storage y archivos

| Bucket | Visibilidad | Contenido/reglas |
| --- | --- | --- |
| `mytexture-private` | Privado | Fotos personales, análisis, evidencias y rutas de perfil. Límite configurado: 5 MB; JPG, PNG y WebP. RLS limita acceso a la cuenta y a relaciones autorizadas; la foto profesional publicada tiene una política de lectura específica. |
| `mytexture-product-images` | Público | Imágenes de productos recomendados por dermatólogos. Límite 5 MB; lectura pública; escritura/edición/borrado solo para dermatólogos en su propia carpeta. |

## Edge Functions

| Función | Para qué sirve |
| --- | --- |
| `register-regular-user` | Registro de usuario normal con límite por IP hasheada y creación de cuenta en el servidor. |
| `mytexture-assistant` | Asistente Gemini de texto/imagen; valida sesión y guarda la conversación. Requiere `GEMINI_API_KEY`. |
| `rapid-responder` | Análisis experimental de piel con el Space `Pro-Coder/skin_ai`; requiere sesión y consentimiento de foto. |
| `create-stripe-checkout` | Crea Checkout de Stripe para cita en modo de prueba; tarjeta configurada en USD. |
| `verify-stripe-payment` | Verifica la sesión de pago con Stripe y confirma el estado de la cita. |
| `stripe-webhook` | Valida firma del webhook y sincroniza eventos de pago. |
| `refund-appointment` | Procesa solicitudes de reembolso total de tarjeta pagada en Sandbox para cuentas administrativas autorizadas. |

### Desplegar las funciones

Desde la raíz del proyecto, inicia sesión en Supabase CLI y enlaza el proyecto:

```powershell
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
```

Despliega cada función según el proyecto y su configuración en `supabase/config.toml`:

```powershell
npx supabase functions deploy register-regular-user --no-verify-jwt
npx supabase functions deploy mytexture-assistant --no-verify-jwt
npx supabase functions deploy rapid-responder
npx supabase functions deploy create-stripe-checkout --no-verify-jwt
npx supabase functions deploy verify-stripe-payment --no-verify-jwt
npx supabase functions deploy stripe-webhook --no-verify-jwt
npx supabase functions deploy refund-appointment --no-verify-jwt
```

La función `rapid-responder` valida el JWT en el gateway y requiere encabezado de autorización. Las funciones que aceptan preflight sin JWT verifican identidad, firma o permisos dentro de su código según el flujo.

### Secretos de servidor

Configúralos en **Supabase → Edge Functions → Secrets** o con `npx supabase secrets set NOMBRE=VALOR`:

- `GEMINI_API_KEY`: asistente IA.
- `GEMINI_MODEL`: modelo Gemini configurado para el proyecto.
- `MYTEXTURE_AI_SYSTEM_PROMPT`: personalización del asistente.
- `STRIPE_SECRET_KEY`: clave secreta de Stripe Sandbox con prefijo `sk_test_`.
- `STRIPE_WEBHOOK_SECRET`: firma del webhook de Stripe.
- `APP_URL`: URL pública de la aplicación para retornos de Checkout y CORS.
- `STRIPE_REFUND_ADMIN_USER_IDS`: UUID autorizados para operaciones de reembolso.

Supabase proporciona las variables del proyecto que usan las Edge Functions. La `service_role` es privilegiada y solo se usa en servidor; nunca la pongas en el cliente, README, issues o commits.

### Autorizar una cuenta administradora

Primero crea o confirma la cuenta en **Supabase → Authentication → Users**. Después agrega su UUID desde el SQL Editor:

```sql
insert into private.admin_members (user_id)
values ('UUID-DE-LA-CUENTA'::uuid)
on conflict (user_id) do nothing;
```

La persona inicia sesión con su correo y contraseña; el sistema valida la lista privada y solicita el OTP enviado al correo.

## Rutas principales

| Ruta | Área |
| --- | --- |
| `/home` | Inicio público. |
| `/choose` | Selección de rol. |
| `/register` | Registro. |
| `/login` | Acceso por rol. |
| `/dashboard` | Panel de usuario o dermatólogo autenticado. |
| `/admin` | Panel de administración con cuenta autorizada. |
| `/revision-sanciones` | Consulta de una medida o revisión. |
| `/reset-password` | Recuperación de contraseña. |

## Seguridad y privacidad

- RLS se mantiene activa para que las cuentas solo accedan a los registros permitidos por sus políticas y relaciones.
- Las claves públicas de Supabase pueden estar en la configuración del cliente; las claves privadas deben permanecer en secretos del servidor.
- Las imágenes personales se almacenan en bucket privado y se envían a proveedores externos solo tras el consentimiento correspondiente.
- Stripe está configurado para pruebas; utiliza `sk_test_` y no procesa cobros reales.
- Los análisis y respuestas de IA son informativos. No diagnostican enfermedades ni reemplazan a un profesional.
- No publiques archivos de entorno con valores reales, contraseñas, tokens, keystores ni registros personales.

## Manual de usuario

El manual explica registro, acceso y los apartados de usuario, dermatólogo y administración con capturas ilustrativas:

- [Manual de usuario en PDF](output/pdf/MyTexture_Manual_Usuario_Completo.pdf)

## Solución de problemas

| Síntoma | Qué revisar |
| --- | --- |
| La app no conecta con Supabase | URL, clave `anon`/`publishable`, variables de entorno y disponibilidad del proyecto. |
| No llega el código de acceso | SMTP, plantilla OTP con `{{ .Token }}`, carpeta de spam y límites de envío de Supabase. |
| Rutinas o citas no se guardan | Migraciones aplicadas, sesión activa, permisos RLS, valores permitidos y disponibilidad publicada. |
| La IA no responde | Edge Function desplegada, `GEMINI_API_KEY`, modelo, conexión y cuota del proveedor. |
| El análisis visual falla | Consentimiento, permiso de cámara, tamaño/tipo de imagen, bucket y función desplegada. |
| Stripe no confirma la cita | Clave `sk_test_`, webhook y secreto de firma, moneda USD y sesión de Checkout correcta. |
| El APK no trae los cambios web recientes | Ejecuta `npm run android:sync`, espera Gradle Sync en Android Studio y vuelve a generar el paquete. |
| Node o Gradle se quedan sin memoria en Windows | Cierra procesos pesados, revisa RAM disponible y usa el tamaño de heap recomendado en la sección Android. |

## Conclusión

MyTexture fue creado por **Enrique Ogando**, con la colaboración de **Jeremy Enmanuel**, para reunir el cuidado personal de piel y cabello, el seguimiento de rutinas y la conexión con dermatólogos en una sola aplicación. El repositorio contiene la guía para instalarla, configurar sus servicios y generar la versión Android desde Android Studio.
