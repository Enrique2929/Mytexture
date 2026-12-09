# Manual técnico de MyTexture

**Versión documental:** 2.0 · **Fecha:** 9 de diciembre de 2026  
**Equipo:** Enrique Ogando y Jeremy Enmanuel  
**Audiencia:** desarrollo, soporte, administración de Supabase y mantenimiento de Android.

MyTexture es una aplicación Angular/Ionic para navegador y Android con autenticación y base de datos Supabase. Este manual documenta el código del repositorio y las configuraciones que requiere un despliegue. No significa que un proyecto Supabase externo ya esté configurado o que una publicación haya sido certificada.

## 1. Alcance y estado

El repositorio registra como completado el **100% del alcance obligatorio acordado**. R15 (asistente por voz), R44 (reembolsos Stripe) y R62 (borrado integral opcional) se mantienen opcionales; R59 se registra como completo según el acuerdo del propietario, aunque la copia administrada de Supabase depende del plan contratado. Este estado de código no es evidencia de pruebas con cuentas reales ni una certificación de producción.

No se generó una APK en esta entrega. El equipo la generará desde Android Studio al cerrar los cambios.

## 2. Arquitectura

```mermaid
flowchart LR
  A[Angular 22 + TypeScript 6] --> I[Ionic 9]
  I --> C[Capacitor 8]
  C --> D[Android Studio / Android]
  A -->|HTTPS + clave pública| S[Supabase Auth]
  A -->|consultas bajo RLS| P[(PostgreSQL)]
  A -->|carga de archivos| B[Supabase Storage]
  A -->|canales y cambios| R[Supabase Realtime]
  A -->|JWT| E[Supabase Edge Functions]
  E --> G[Gemini]
  E --> H[Hugging Face Space]
  E --> T[Stripe Sandbox]
  A --> M[MediaPipe Tasks Vision]
  A --> O[OpenStreetMap]
```

La clave `anon`/publishable identifica al proyecto desde el cliente; **RLS** protege los datos. Las operaciones sensibles y los secretos de proveedor permanecen en Edge Functions. La navegación Angular controla la experiencia, pero la autorización efectiva se debe aplicar también en SQL/RPC y en el servidor.

### Estructura importante

| Ruta | Responsabilidad |
| --- | --- |
| `src/app/` | Páginas, componentes, guards y servicios Angular por área. |
| `src/environments/` | URL y clave pública del proyecto Supabase para cada modo. No debe contener claves privilegiadas. |
| `src/assets/` | Logotipo, imágenes, mascotas y recursos gráficos. |
| `supabase/*.sql` | Esquema, tablas, RLS, funciones SQL, migraciones y políticas de Storage. |
| `supabase/functions/` | Código Deno de las siete Edge Functions. |
| `android/` | Proyecto nativo generado y administrado por Capacitor/Android Studio. |
| `docs/` | Manuales, diccionario de datos, diagramas y políticas. |
| `output/backup/` | ZIP con las fuentes de migración SQL; no contiene datos vivos. |

## 3. Dependencias y plataformas

Versiones definidas por `package.json`/lockfile:

| Componente | Versión declarada | Uso |
| --- | --- | --- |
| Angular / Angular CLI | 22.2.x / CLI 22.2.4 | Framework, build y rutas. |
| TypeScript | 6.0.x | Lenguaje de aplicación. |
| Ionic Angular | 9.0.0 | Componentes adaptables. |
| Capacitor Android/Core | 8.6.3 | Empaquetado nativo. |
| Supabase JS | 2.119.0 | Auth, consultas y Functions. |
| MediaPipe Tasks Vision | 1.2.3 | Ayuda local de encuadre/detección. |
| RxJS | 7.8.x | Flujos asíncronos. |
| Node usada por el equipo | 24.15.0 | Ejecutar el CLI local. Revisa compatibilidad de Angular CLI antes de actualizar. |
| Android Gradle Plugin | 8.13.0 | Build nativo observado en el proyecto. |
| Gradle Wrapper | 8.14.3 | Build reproducible del proyecto Android. |
| JDK recomendado | 21 | Gradle/Android Studio. |

La configuración Android actual usa `compileSdk 37`, `targetSdk 36` y `minSdk 24`. Android Gradle Plugin 8.13 advierte que su compatibilidad probada llega a compile SDK 36.1; es un aviso que debe revisarse al actualizar el plugin. No se requiere ignorar un error de compilación para continuar.

## 4. Instalar y ejecutar localmente

Desde la raíz que contiene `package.json`, en PowerShell:

```powershell
git clone https://github.com/Enrique2929/MyTexture.git
Set-Location MyTexture
npm ci
Copy-Item src/environments/environment.example.ts src/environments/environment.ts
Copy-Item src/environments/environment.prod.example.ts src/environments/environment.prod.ts
```

Edita los dos archivos de entorno con `supabaseUrl` y `supabaseAnonKey`/publishable key del proyecto propio. Nunca pongas una `service_role`, contraseña SMTP, clave Stripe o clave Gemini en esos archivos.

```powershell
npm start
```

Abre `http://localhost:4200`. La compilación de producción se genera con `npm run build`; Capacitor copia los assets web a `android/app/src/main/assets/public`.

Comandos disponibles:

| Comando | Resultado |
| --- | --- |
| `npm start` | Servidor de desarrollo Angular. |
| `npm run build` | Build de producción web. |
| `npm run android:sync` | Build web y `cap sync android`. |
| `npm run android:open` | Abre el proyecto en Android Studio. |
| `npm run lint` | ESLint, chequeo TypeScript E2E y revisión Prettier. |
| `npm run test:unit` | Vitest/Angular unit tests configurados. |
| `npm run test:e2e` | Playwright, requiere navegadores instalados. |

## 5. Supabase: base de datos y migraciones

Hay **26 archivos SQL** en `supabase/`. La secuencia completa y los prerequisitos están en [SUPABASE_SETUP.md](../SUPABASE_SETUP.md). Sigue ese orden; no apliques archivos alfabéticamente. El inventario de **las 26 tablas y sus 242 campos** está en [DICCIONARIO_DATOS.md](DICCIONARIO_DATOS.md); el diagrama lógico está en [DIAGRAMA_BASE_DATOS.md](DIAGRAMA_BASE_DATOS.md).

El repositorio usa tablas bajo `public` y una tabla privada `private.admin_members`. `auth.users` la crea/mantiene Supabase Auth; no aparece entre las 26 tablas propias. Las políticas RLS, restricciones `CHECK`, claves foráneas y funciones RPC son parte del contrato de escritura. No se debe sustituir una RPC protegida con un `INSERT` directo desde el navegador.

### Preparación de un proyecto nuevo

1. Crear un proyecto Supabase y guardar URL/clave pública para los archivos de entorno.
2. Aplicar **una sola vez** cada SQL individual en el orden de `SUPABASE_SETUP.md`; detenerse ante el primer error. El bundle consolidado es una alternativa para una base vacía compatible, no se combina con las fuentes individuales.
3. Configurar Auth Email, confirmación/códigos OTP, plantillas `{{ .Token }}`, SMTP y URLs permitidas.
4. Revisar Storage, RLS y Realtime; el SQL crea las políticas y buckets esperados, pero se debe confirmar su estado en el proyecto creado.
5. Guardar los secretos y desplegar las Edge Functions que vaya a usar el entorno.
6. Aprobar/autorizar cuentas admin por la tabla privada descrita en `SUPABASE_SETUP.md`.
7. Probar registro, sesión, permisos por rol, subida/lectura de archivos, rutinas, citas, chat y avisos con cuentas de prueba.

## 6. Tablas y contratos de entrada

Los campos marcados `NOT NULL` sin `DEFAULT` son obligatorios para SQL; `DEFAULT` permite que PostgreSQL asigne el valor. Las claves primarias autogeneradas normalmente se omiten al insertar. La interfaz puede exigir campos adicionales; RLS y RPC pueden impedir el acceso aun cuando los datos satisfagan la definición de columnas.

Antes de añadir o actualizar filas, revisar la restricción indicada en el diccionario. Reglas que suelen causar rechazo:

- `profiles.role` admite `usuario` o `dermatologo`; el administrador se autoriza en `private.admin_members`, no mediante un rol público.
- Categorías de rutinas/productos/catálogo: `piel`, `cabello` o `mixta`. `routines.daypart`: `Mañana`, `Noche` o `Ambas`.
- `profiles.age`, si se informa, está entre 13 y 120; `progress_entries.water_glasses` entre 0 y 20; las puntuaciones de piel/cabello entre 1 y 5.
- `doctor_availability.weekday` usa 0–6, y `end_time` debe ser posterior a `start_time`. Intervalos: 15–120 minutos.
- `appointments.requested_duration_minutes` permite 15–180. Estado y pago usan los valores definidos por `CHECK`; respetar la máquina de estados/RPC.
- `doctor_reviews.rating` está entre 1 y 5 y requiere una cita única elegible.
- Mensajes de consulta: 1–5000 caracteres. Detalles de denuncia: 10–2000. Reporte/recomendaciones tienen límites propios.
- `doctor_products` valida nombre, textos, categoría e imagen; `product_catalog.slug` es único.

## 7. Storage

| Bucket | Visibilidad y contenido | Restricción |
| --- | --- | --- |
| `mytexture-private` | Fotos personales, análisis, evidencias y avatars profesionales almacenados con políticas específicas. | Privado; máximo 5 MB; JPEG, PNG o WebP. Carpeta y RLS ligadas al usuario. Un dermatólogo autorizado solo puede consultar archivos relacionados según política. |
| `mytexture-product-images` | Fotos de productos que profesionales comparten en catálogo/chat. | Lectura pública; máximo 5 MB; un dermatólogo puede escribir solo en su propia carpeta. |

Los campos `*_path` almacenan rutas, no bytes de la imagen. Al restaurar SQL no regresan los objetos eliminados de Storage. Revisa políticas de `storage.objects` y no cambies bucket privado a público para corregir errores de autorización.

## 8. Edge Functions y secretos

Las funciones viven en `supabase/functions/`; Supabase CLI debe autenticarse y enlazarse al proyecto antes de desplegar. La configuración de `verify_jwt` está en `supabase/config.toml`; algunas funciones tienen validación de sesión dentro del código porque gestionan CORS/webhooks. No cambies una función a acceso público sin revisar su comprobación de identidad/firma.

| Función | Responsabilidad | Configuración particular |
| --- | --- | --- |
| `register-regular-user` | Registro limitado por hash HMAC de IP y creación server-side de cuenta normal. | Usa `SUPABASE_SERVICE_ROLE_KEY` en servidor y la RPC de rate limit. |
| `mytexture-assistant` | Preguntas de texto/imagen y respuestas educativas; guarda resultados autorizados. | `GEMINI_API_KEY`; opcionales `GEMINI_MODEL`, `MYTEXTURE_AI_SYSTEM_PROMPT`. |
| `rapid-responder` | Clasificación visual experimental de piel con el Space `Pro-Coder/skin_ai`. | Sesión JWT y consentimiento; no requiere `HF_TOKEN` según la implementación actual. |
| `create-stripe-checkout` | Crea sesión Checkout para cita. | `STRIPE_SECRET_KEY` en modo `sk_test_`; `APP_URL`; el código requiere tarjeta y USD. |
| `verify-stripe-payment` | Consulta Checkout y verifica monto, moneda, estado y cita. | `STRIPE_SECRET_KEY` de prueba. |
| `stripe-webhook` | Verifica firma HMAC del evento y actualiza pago/cita. | `STRIPE_WEBHOOK_SECRET` y Stripe Sandbox. |
| `refund-appointment` | Solicita reembolso total de tarjeta elegible en Sandbox. | Opcional: `STRIPE_REFUND_ADMIN_USER_IDS`, `APP_URL` y clave `sk_test_`. |

Secretos de entorno de funciones: `SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SERVICE_ROLE_KEY` según el runtime Supabase; además las claves indicadas por función. El `service_role` omite RLS: solo se usa desde código servidor que autentique al usuario, valide ownership y limite operaciones.

Para desplegar, consulta `SUPABASE_SETUP.md` y `supabase/STRIPE_TEST_SETUP.md`. Ejemplo general:

```powershell
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase functions deploy mytexture-assistant --no-verify-jwt
```

Ese ejemplo solo aplica a `mytexture-assistant`; las funciones restantes tienen comandos y modos de verificación definidos por su configuración. No ejecutes un deploy global sin configurar antes secretos de ese entorno.

## 9. Integraciones y límites

| Servicio | Uso | Límite/documentación de despliegue |
| --- | --- | --- |
| Gemini | Asistente y estimación de cabello; explica resultados de piel. | Clave en Supabase Functions; cuotas y políticas del proveedor cambian. No es diagnóstico. |
| Hugging Face Space `Pro-Coder/skin_ai` | Clasificación experimental para análisis de piel. | Disponibilidad externa; mostrar consentimiento y tratar el resultado como estimación. |
| MediaPipe Tasks Vision | Ayuda local para encuadre/detección. | Procesamiento cliente; requiere permisos/capacidades del dispositivo. |
| Stripe | Checkout, confirmación y webhook de citas. | Código exige claves `sk_test_` y tarjeta en USD. No es procesamiento de pagos reales. |
| OpenStreetMap | Enlaces de ubicación del directorio. | No requiere clave de API según el flujo actual. |

No se usa el asistente por voz en el alcance obligatorio. No incluyas información clínica o identificable innecesaria en prompts o fotos. La persona debe dar consentimiento antes de enviar una imagen a servicios externos.

## 10. Autenticación, roles y privacidad

- Usuario: cuenta Supabase Auth con correo/contraseña; la tabla `profiles` guarda su perfil básico.
- Dermatólogo: ficha en `doctor_profiles`, autorización/estado de la cuenta y OTP según configuración Auth del proyecto.
- Administrador: cuenta autorizada en `private.admin_members`; se autentica con contraseña, recibe OTP por correo y el backend vuelve a comprobar autorización. La selección de rol en la UI no otorga permiso.
- Reglas de datos: RLS por cuenta/relación. La clave pública en cliente es aceptable solo con RLS/policies correctas. Nunca colocar service role ni claves de terceros en Angular.
- Imágenes de IA: consentimiento explícito; resultados orientativos y no diagnósticos.
- Pagos: Stripe Sandbox; reembolso R44 permanece opcional.

## 11. Android: sincronizar y generar la APK

```powershell
npm ci
npm run android:sync
npm run android:open
```

En Android Studio usa JDK 21, espera el Gradle Sync y elige **Build > Generate Signed App Bundle or APK > APK > release**. Usa un keystore propio; guarda el archivo y contraseñas fuera del repositorio. El APK instalado no recibe cambios al modificar el código: repite build/sync, firma e instala un nuevo paquete.

En Windows con memoria limitada, cierra apps pesadas antes de compilar. Para el build Angular puede ayudar:

```powershell
$env:NODE_OPTIONS="--max-old-space-size=4096"
```

Si Node/Gradle informa falta de memoria, revisar RAM libre y archivo de paginación del sistema; aumentar heap a ciegas puede quitar RAM a Windows y empeorar el fallo. No ejecutar `npm run android` si vuelve a construir Angular en un proceso sin memoria disponible; usa el flujo gradual de `android:sync` y luego Android Studio.

## 12. Respaldo y restauración

`output/backup/MyTexture_Supabase_SQL_Backup_2026-12-09.zip` contiene 26 scripts, un bundle y manifiesto. Sirve como respaldo de **fuentes de esquema**. No contiene:

- filas reales de usuarios, citas, chats ni productos;
- archivos de Storage;
- usuarios/plantillas/SMTP de Auth;
- secretos de funciones, claves Stripe/Gemini ni configuración externa;
- copias automáticas/PITR de Supabase.

Para restaurar el esquema, crea un proyecto nuevo y aplica las migraciones en orden. Para datos vivos y PITR, usa los mecanismos/plan habilitado del proyecto Supabase. Despliega Edge Functions por separado y configura secretos. Ver [README_RESTORE.md dentro del ZIP](../output/backup/MyTexture_Supabase_SQL_Backup_2026-12-09/README_RESTORE.md).

## 13. Diagnóstico rápido

| Síntoma | Revisar |
| --- | --- |
| `relation/table does not exist` | Proyecto Supabase correcto; migraciones completas y en orden; no continuar después de una migración fallida. |
| `new row violates row-level security` | JWT activo, `user_id`/FK correctos, rol y policy/RPC de esa operación. |
| No llega OTP | SMTP, template `{{ .Token }}`, URL allowlist, correo y rate limit. |
| Admin recibe código pero no llega al panel | Verificar `private.admin_members`, RPC, OTP y autorización posterior a OTP. |
| Análisis no inicia | Consentimiento, sesión, función desplegada, `GEMINI_API_KEY`/cuota y respuesta externa. |
| Checkout falla | `sk_test_`, `STRIPE_WEBHOOK_SECRET`, USD/tarjeta, webhook Sandbox, URL de retorno y cita válida. |
| No aparece una imagen | Bucket, tipo/tamaño, ruta con UUID, RLS en `storage.objects` y política de lectura. |
| Node/Gradle OOM | Memoria libre, procesos pesados, paginación del sistema y heap prudente; compilar paso a paso. |

## 14. Documentación relacionada

- [README de GitHub](../README.md)
- [Configuración de Supabase y orden SQL](../SUPABASE_SETUP.md)
- [Diccionario completo de datos](DICCIONARIO_DATOS.md)
- [Diagrama Mermaid editable](DIAGRAMA_BASE_DATOS.mmd)
- [Política de conservación](DATA_RETENTION.md)
- [Manual de usuario PDF](../output/pdf/MyTexture_Manual_Usuario_Completo.pdf)
- [Alcance R01–R62 actualizado](../output/pdf/MyTexture_Manual_R01-R62_Capturas_100.pdf)
- [Procedimiento Stripe Sandbox](../supabase/STRIPE_TEST_SETUP.md)
