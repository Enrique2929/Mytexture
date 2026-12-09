# Configuración de Supabase para MyTexture
## Aplicación en un proyecto Supabase nuevo

Los 26 scripts activos de supabase son migraciones incrementales. Antes de ejecutar, respalda el proyecto y compara su estado con el código. En un proyecto nuevo, aplica los archivos en este orden desde SQL Editor; algunos son idempotentes, pero una base existente puede requerir una actualización selectiva.

1. schema.sql
2. regular-user-signup-rate-limit.sql
3. dermatologist-chat.sql
4. dermatologist-dashboard.sql
5. appointments-ratings.sql
6. progress-scheduling-chat.sql
7. chat-enhancements.sql
8. consultation-report-replies.sql
9. dermatologist-avatars.sql
10. profile-products-reports-notifications.sql
11. dermatologist-chat-reports.sql
12. requirements-r27-r35.sql
13. payment-profile-manual.sql
14. doctor-patient-photos.sql
15. skin-scans.sql
16. doctor-products.sql
17. stripe-payment-before-acceptance.sql
18. requirements-r38-r62.sql
19. doctor-payments-booking-lock.sql
20. admin-requirements-r43-r62.sql
21. requirements-r38-r42-r49-r53-completion.sql
22. catalog-product-images.sql
23. doctor-product-images.sql
24. requirements-r62-data-erasure.sql
25. realtime.sql
26. admin-inspection-realtime.sql

Al terminar, configura Auth/SMTP, URL allowlist, Storage, secretos y Edge Functions según esta guía. El script requirements-r62-data-erasure.sql corresponde a la opción R62 y puede omitirse si no se implementará ese flujo. Los scripts de Stripe son para el entorno Sandbox. Conserva los errores de SQL y detente ante el primer error para revisar prerequisitos; no ejecutes otra migración posterior como intento de ocultarlo.

El archivo output/backup/MyTexture_Supabase_SQL_Backup_2026-12-09.zip contiene las 26 fuentes, manifiesto SHA-256, orden y bundle consolidado. Es una copia del código del esquema, no un respaldo de filas, archivos Storage ni una instancia Supabase.

1. Crea un proyecto en Supabase y copia la **Project URL** y la **publishable/anon key** del proyecto.
2. Pega esos valores en `src/environments/environment.ts` para desarrollo y en `src/environments/environment.prod.ts` para producción:

   ```ts
   supabaseUrl: 'https://TU-PROYECTO.supabase.co',
   supabaseAnonKey: 'TU_CLAVE_PUBLICA',
   ```

3. En Supabase, abre **SQL Editor**, pega `supabase/schema.sql` y ejecútalo. El trigger crea `public.profiles` al registrar una cuenta, usando nombre, edad, rol y género enviados como metadatos de Supabase Auth. La función `delete_my_account` permite que un usuario autenticado borre su propia cuenta; vuelve a ejecutar el archivo para instalarla.
   Para que el registro de usuarios normales cree la cuenta sin pedir confirmación por email, ejecuta también `supabase/regular-user-signup-rate-limit.sql` y despliega `supabase/functions/register-regular-user` con `npx supabase functions deploy register-regular-user --project-ref TU_PROJECT_REF`. La función usa la clave administrativa de Supabase solo en el servidor y confirma las cuentas normales al crearlas.
   El mismo script crea las tablas CRUD de rutinas, recordatorios, productos, progreso, consultas y preguntas a la IA, con políticas RLS por cuenta, además del bucket privado para fotografías. También añade `profiles.avatar_path`, directorio `doctor_profiles`, horarios `doctor_availability` y solicitudes `appointments`, con políticas para pacientes y especialistas. Si ya ejecutaste una versión anterior, vuelve a ejecutar el script actualizado para crear las tablas y políticas nuevas.
   Para el panel ampliado del dermatólogo, ejecuta `supabase/dermatologist-chat.sql` y después `supabase/dermatologist-dashboard.sql`. Luego ejecuta `supabase/appointments-ratings.sql`: añade el motivo opcional de rechazo, permite quitar citas de la lista del paciente y guardar valoraciones verificadas de citas completadas. Después ejecuta `supabase/progress-scheduling-chat.sql`: añade los campos diarios de agua/protector solar, la duración solicitada por el paciente, valida cada reserva contra el horario publicado, separa las solicitudes de los chats aceptados, guarda la última conexión y habilita eliminar conversaciones y mensajes propios. Finalmente ejecuta `supabase/chat-enhancements.sql` para agregar recibos de lectura, mostrar el nombre y la foto del contacto y guardar los chats de IA por conversación. Ejecuta `supabase/consultation-report-replies.sql` después de `supabase/dermatologist-dashboard.sql` para que el profesional pueda enviar una explicación privada sobre una denuncia; el usuario denunciante podrá verla desde ese chat. Ejecuta también `supabase/dermatologist-avatars.sql` para que la foto profesional aparezca en el directorio. Ejecuta `supabase/profile-products-reports-notifications.sql` para activar la edición de edad y nombre, los campos de uso y advertencias de productos, la evidencia privada en denuncias y las notificaciones persistentes de citas. Ejecuta después `supabase/dermatologist-chat-reports.sql` para permitir que el dermatólogo también denuncie una conversación aceptada desde el chat. **Después ejecuta `supabase/requirements-r27-r35.sql`**: habilita reprogramar/cancelar citas sin pagar, seguimiento profesional privado, avisos al paciente y dermatólogo, recordatorio en la app de citas próximas y el catálogo de productos con búsqueda, filtros, detalle y guardado en la colección. Las ubicaciones del directorio abren OpenStreetMap, sin clave de API ni configuración de facturación. Ejecuta también `supabase/payment-profile-manual.sql` para que los dermatólogos configuren precio, moneda, medio e instrucciones de pago, y para que esos datos queden guardados como copia en cada nueva cita. Ejecuta `supabase/doctor-patient-photos.sql` después de las migraciones de citas y chat para que el dermatólogo asignado pueda ver las fotos de perfil de sus pacientes en citas, solicitudes y conversaciones.
4. Para confirmar el correo antes del primer acceso, activa **Confirm email** en **Authentication > Sign In / Providers > Email**. Al registrarse, MyTexture muestra una pantalla para ingresar el código y reenviarlo; tras verificarlo, inicia la sesión. Supabase aplica esta confirmación a todas las cuentas que se registren con email (no solo dermatólogos). En **Authentication > Email Templates > Confirm signup**, usa `{{ .Token }}` en el mensaje para enviar el código numérico. Los dermatólogos también inician sesión con un código OTP cada vez; en **Authentication > Email Templates > Magic Link**, usa `{{ .Token }}` para que Supabase envíe el código que la pantalla de acceso solicita. Configura un servidor SMTP en los ajustes de email de Supabase para que los códigos puedan llegar a cuentas Gmail normales. El límite mínimo entre correos al mismo usuario es 60 segundos y el límite por hora depende de **Authentication > Rate Limits**. También configura en **Authentication > URL Configuration** la URL local y las URL publicadas. La clave SMTP se guarda solo en Supabase, nunca en Angular ni en Git.
5. Arranca la aplicación con `npm start`.

### Historial privado de fotos de seguimiento

**Importante:** vuelve a ejecutar `supabase/skin-scans.sql` en SQL Editor. La versión actual también habilita `UPDATE` bajo RLS, necesario para que Gemini agregue su explicación al registro. En la cámara, activa “guardar en mi historial privado” antes del análisis para guardar automáticamente foto y resultado. El análisis visual usa el Space público `Pro-Coder/skin_ai` para devolver una clasificación experimental de piel. No confirma enfermedades ni sustituye la valoración de un profesional.

Ejecuta `supabase/skin-scans.sql` en Supabase SQL Editor después de `supabase/schema.sql`. La tabla guarda el tipo de foto y su ruta privada; solo la cuenta propietaria puede consultarla o eliminarla. La foto se envía solo después del consentimiento explícito. `rapid-responder` usa el Space público `Pro-Coder/skin_ai` para la clasificación experimental de enfermedades de piel. Para cabello, `mytexture-assistant` envía la imagen a Gemini y le pide estimar el patrón visible (liso, ondulado, rizado o muy rizado; puede sugerir subtipos 2A–4C solo cuando la foto permite distinguirlos). Gemini requiere el secreto `GEMINI_API_KEY` descrito abajo. No necesitas crear un Space, configurar `HF_TYPES_SPACE` ni añadir `HF_TOKEN`. Los resultados de cabello son estimaciones visuales; la clasificación de piel no confirma diagnósticos. Despliega la función de enfermedades así:

   ```powershell
   npx supabase functions deploy rapid-responder --project-ref TU_PROJECT_REF
   ```

La función `supabase/functions/mytexture-assistant` requiere el secreto `GEMINI_API_KEY` y se despliega con el comando de la siguiente sección. Para analizar cabello, el consentimiento autoriza enviar la foto a Gemini. Para analizar enfermedades de piel, Hugging Face recibe la foto y Gemini solo recibe el texto del resultado para explicarlo. Se pueden hacer preguntas posteriores en el chat del análisis.


## Asistente IA gratuita y personalizable

La función segura `supabase/functions/mytexture-assistant` usa Gemini. Google AI Studio ofrece un nivel gratuito sujeto a cuotas y disponibilidad; al alcanzar el límite, la función muestra un aviso para intentarlo más tarde. En el nivel gratuito, Google puede usar solicitudes para mejorar sus productos, así que evita enviar fotos identificables o información sensible.

1. Crea una clave nueva de Gemini en [Google AI Studio](https://aistudio.google.com/app/apikey). No reutilices una clave que ya compartiste en un chat.
2. En Supabase, abre tu proyecto **TU_PROJECT_REF** y ve a **Edge Functions → Secrets**. Añade `GEMINI_API_KEY` con la clave y `GEMINI_MODEL` con `gemini-3.5-flash-lite`. Guarda los secretos; la clave no va en Angular ni en el repositorio.
3. Despliega la función desde la terminal del proyecto:

   ```sh
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   npx supabase functions deploy mytexture-assistant --no-verify-jwt
   ```

   El preflight CORS del navegador no incluye el JWT de sesión y por eso el gateway de Supabase debe dejar pasar `OPTIONS`. La función mantiene la validación de sesión dentro de `index.ts` con `supabase.auth.getUser(token)` antes de guardar o responder solicitudes. Vuelve a desplegarla con este comando para aplicar el cambio al proyecto remoto.

4. Para cambiar la personalidad o el enfoque sin poner la clave en Angular, configura el secreto opcional. Por ejemplo:

   ```sh
   npx supabase secrets set MYTEXTURE_AI_SYSTEM_PROMPT="Eres un orientador amable de MyTexture. Explica rutinas sencillas para piel sensible con pasos numerados."
   ```

   También puedes editar `DEFAULT_SKINCARE_INSTRUCTIONS` en `supabase/functions/mytexture-assistant/index.ts`. Las reglas de seguridad del asistente se agregan aparte y no se reemplazan con el prompt personalizado.

El asistente responde en español sobre cuidado general de piel y cabello, admite preguntas con imagen y guarda la respuesta en `ai_requests` bajo RLS. No diagnostica ni prescribe medicamentos. Las cuotas gratuitas, modelos disponibles y condiciones del proveedor pueden cambiar; revisa la [tarifa y nivel gratuito de Gemini](https://ai.google.dev/gemini-api/docs/pricing) antes de publicar la app.

## Citas y cobros

Al registrarse con rol de dermatólogo se crea una ficha inicial. El especialista configura una tarifa fija, moneda y medio de pago en **Perfil profesional**, además de publicar sus horas. La cita guarda una copia de esa tarifa para que el paciente no pueda cambiarla. La solicitud permanece `pendiente`; el dermatólogo solo puede aceptarla cuando `payment_status` sea `pagado`. Para tarjeta se requiere Stripe y USD; las transferencias y pagos presenciales los confirma manualmente el dermatólogo. La actualización de estados se valida por RPC.

La URL y la clave `anon`/publishable son valores públicos que se entregan al navegador. Nunca pongas una clave `service_role` o secret key en Angular, en Git ni en un archivo `.env` del cliente. La tabla aplica Row Level Security para que cada cuenta solo pueda consultar y modificar su propio perfil.

La app usa los endpoints HTTPS de Supabase Auth directamente, por lo que no necesita instalar un paquete extra. Al iniciar sesión conserva la respuesta de sesión en el navegador. El perfil se crea en la base de datos mediante el trigger SQL.

## Stripe de prueba

Sigue supabase/STRIPE_TEST_SETUP.md para crear Checkout y el webhook de Stripe en modo de prueba. Ejecuta también `supabase/stripe-payment-before-acceptance.sql` en el SQL Editor y vuelve a desplegar ambas funciones de Stripe para habilitar el pago antes de la aceptación. La integración rechaza claves `sk_live_` y requiere USD para pagos con tarjeta.

## Nuevos requisitos: recordatorios, reembolsos y conservación

1. Ejecuta `supabase/requirements-r38-r62.sql` después de `supabase/stripe-payment-before-acceptance.sql`. La migración crea el registro privado de reembolsos, limita el bucket a fotos JPG/PNG/WebP de hasta 5 MB y añade el borrado de solicitudes de IA fallidas con más de 30 días.
2. Para que R38 avise a la hora indicada, la persona activa **Activar avisos** desde Mis Rutinas, acepta el permiso del navegador y deja MyTexture abierta. Los avisos son locales y diarios; no se entregan si el navegador o la app están cerrados.
3. Para reembolsos de prueba, añade `STRIPE_REFUND_ADMIN_USER_IDS` como secreto de Supabase con los UUID de las cuentas autorizadas, separados por comas. Despliega `refund-appointment` y vuelve a desplegar `stripe-webhook`. En Stripe Sandbox agrega al webhook los eventos `refund.created`, `refund.updated` y `refund.failed`, además de los tres eventos de Checkout ya indicados en `STRIPE_TEST_SETUP.md`.
4. `refund-appointment` valida el pago y procesa un reembolso completo de una cita de tarjeta pagada. Solo acepta claves `sk_test_`; no puede hacer cargos ni reembolsos reales. Para ejecutar una prueba se necesita una cuenta autorizada, una cita pagada con la tarjeta de prueba y el JWT de esa cuenta. No compartas claves ni JWT por chat.
5. Lee `docs/DATA_RETENTION.md`; habilita `pg_cron` en Supabase y programa el borrado diario allí. Los encabezados de seguridad de `public/_headers` se copian al directorio de publicación; el servidor de alojamiento debe aplicar ese archivo.
6. Revisa `docs/COMPATIBILITY.md` para los navegadores objetivo, las plataformas configuradas y los límites de rendimiento. La prueba E2E está preparada para 4 motores/perfiles, pero debe ejecutarse en un entorno que tenga instalados esos navegadores.
7. Para instalar o actualizar el panel administrativo, ejecuta `supabase/admin-requirements-r43-r62.sql` después de las migraciones de citas, pagos, denuncias y catálogo. Esta versión también muestra quién fue reportado y avisa a la otra persona cuando se actualiza una denuncia. En **Authentication → Users**, copia el UUID de la cuenta que administrará la plataforma. Después, en SQL Editor, agrega esa cuenta:

   ```sql
   insert into private.admin_members (user_id)
   values ('UUID-DE-LA-CUENTA-ADMIN'::uuid)
   on conflict (user_id) do nothing;
   ```

   Inicia sesión con esa cuenta y abre `/admin`. La lista de mensajes de IA queda restringida a administradores y cada consulta aparece en Auditoría. Las personas pueden ver avisos y pedir revisión en `/revision-sanciones`.
8. Para completar recibos, avisos administrativos en la campanita y el CRUD completo de productos del administrador, ejecuta `supabase/requirements-r38-r42-r49-r53-completion.sql` después de la migración administrativa. La app registra la fecha de los pagos confirmados desde entonces; no puede reconstruir la hora exacta de pagos antiguos.
9. Para programar la eliminación por conservación, habilita `pg_cron` y configura la tarea diaria descrita en `docs/DATA_RETENTION.md`. Las copias y su restauración se configuran desde **Project Settings → Database → Backups** en Supabase; la migración de la app no puede gestionarlas.
10. Para completar el borrado seguro de cuentas (R62), ejecuta `supabase/requirements-r62-data-erasure.sql` después de las migraciones administrativa y `supabase/doctor-product-images.sql`. Elimina archivos de los buckets privado y de fotos de productos y desvincula las cuentas borradas del historial administrativo.

## Actualizaciones en tiempo real

Después de aplicar `schema.sql` y todas las migraciones de chat, denuncias, citas, catálogo, fotos, `requirements-r38-r62.sql` y el complemento administrativo, ejecuta `supabase/realtime.sql` en Supabase SQL Editor. Vuelve a ejecutar la versión actualizada si ya aplicaste una anterior: esta corrige la función de borrado para publicar el evento al dueño sin errores. Si tu error anterior fue `must be owner of table messages`, esta versión ya no altera esa tabla interna. Añade las tablas CRUD con RLS a `supabase_realtime`; el cliente se suscribe con el JWT de la cuenta activa. Los cambios de perfiles, rutinas, productos, progreso, análisis, citas, mensajes, denuncias y notificaciones (incluidos los avisos administrativos) se reflejan automáticamente en el dashboard y el panel profesional. Las inserciones y ediciones usan los eventos de Postgres Changes protegidos por RLS; los borrados remotos usan canales Broadcast privados por cuenta y un canal privado del directorio solo para fichas que eran públicas. La migración no publica los borrados privados en un canal global. La sincronización necesita Realtime habilitado y RLS activo en las tablas.

## Revisión administrativa, informes PDF y fotos de productos

1. Después de `supabase/admin-requirements-r43-r62.sql` y `supabase/realtime.sql`, ejecuta `supabase/admin-inspection-realtime.sql`. Añade el detalle privado de perfiles dermatológicos y sus usuarios relacionados, datos de perfil en Supervisión IA y avisos privados en tiempo real para el panel de administración.
2. Ejecuta `supabase/catalog-product-images.sql` para que los productos guardados desde el catálogo o desde recomendaciones compartidas en el chat conserven la imagen en **Mis productos**. Si ya lo ejecutaste, vuelve a ejecutarlo: también corrige las rutas de imagen `.jpg` antiguas del catálogo y las copias de productos existentes. Una foto propia que suba la persona reemplaza visualmente esa imagen y se almacena en el bucket privado.
3. Para permitir que dermatólogos suban fotos de los productos que recomiendan, ejecuta `supabase/doctor-product-images.sql`. Las fotos de productos son públicas porque se comparten en el chat; solo el dermatólogo dueño puede subirlas, cambiarlas o borrarlas. Se aceptan imágenes de hasta 5 MB.
4. Los botones **Generar informe PDF** abren la impresión del navegador. En destino, elige **Guardar como PDF**. El PDF administrativo es una exportación organizada de datos de lectura; no reemplaza las copias restaurables del proyecto en Supabase.

