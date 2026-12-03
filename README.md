<div align="center">
  <img src="src/assets/mytexture-logo-full.png" alt="Logotipo de MyTexture" width="220" />

  <h1>MyTexture</h1>

  <img src="https://readme-typing-svg.demolab.com?font=DM+Sans&weight=600&size=19&pause=1200&color=55A9C6&center=true&vCenter=true&width=650&lines=Cuidado+de+piel+y+cabello%2C+a+tu+manera;Rutinas%2C+seguimiento+y+orientaci%C3%B3n;Conexi%C3%B3n+entre+usuarios+y+dermat%C3%B3logos" alt="Cuidado personalizado de piel y cabello" />

  <p><strong>Una aplicación web para organizar el cuidado personal y conectar a usuarios con profesionales de dermatología.</strong></p>

  <p>
    <a href="docs/MANUAL_USUARIO.md">Manual de usuario</a> ·
    <a href="SUPABASE_SETUP.md">Configurar Supabase</a> ·
    <a href="docs/ADMIN_REQUIREMENTS.md">Panel administrativo</a> ·
    <a href="docs/COMPATIBILITY.md">Compatibilidad</a>
  </p>

  <img src="https://img.shields.io/badge/Angular-22.2-DD0031?logo=angular&logoColor=white" alt="Angular 22.2" />
  <img src="https://img.shields.io/badge/Ionic-9-3880FF?logo=ionic&logoColor=white" alt="Ionic 9" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Stripe-Test_mode-635BFF?logo=stripe&logoColor=white" alt="Stripe en modo de prueba" />
</div>

---

## Índice

- [Resumen](#resumen)
- [Estado del proyecto](#estado-del-proyecto)
- [Funciones por rol](#funciones-por-rol)
- [Tecnologías](#tecnologías-y-cómo-se-utilizan)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Requisitos previos](#requisitos-previos)
- [Clonar y ejecutar](#clonar-y-ejecutar)
- [Conectar Supabase](#conectar-supabase)
- [Comandos disponibles](#comandos-disponibles)
- [Rutas de la aplicación](#rutas-de-la-aplicación)
- [Seguridad y uso responsable](#seguridad-y-uso-responsable)
- [Solución de problemas](#solución-de-problemas)
- [Documentación adicional](#documentación-adicional)

## Resumen

MyTexture es una aplicación web adaptable para el cuidado de la piel y el cabello. Combina perfiles personales, rutinas, seguimiento, análisis visual opcional y comunicación con dermatólogos. La plataforma tiene interfaces distintas para **usuarios**, **dermatólogos** y **administración**.

El cliente está desarrollado como una aplicación Angular con componentes standalone de Ionic. Supabase proporciona los servicios de cuenta y datos compartidos. Las funciones que necesitan credenciales privadas —por ejemplo, solicitudes a proveedores de IA y operaciones de pago de prueba— se ejecutan en Supabase Edge Functions.

## Estado del proyecto

<div align="center">
  <img src="https://img.shields.io/badge/Avance_reportado-90%25-1689A0?style=for-the-badge" alt="Avance reportado del 90 por ciento" />
</div>

La estimación documentada equivale a **56 de 62 requisitos marcados como hechos (90.3%, redondeado a 90%)**. Los seis requisitos pendientes para completar la matriz son: **R15** asistente por voz, **R44** pagos fallidos y reembolsos, **R59** copias de seguridad, **R60** rendimiento, **R61** compatibilidad y **R62** conservación y eliminación segura.

Este porcentaje expresa el avance reportado del proyecto; no representa una certificación ni una validación de todos los servicios en producción. Stripe está configurado para pruebas y algunos flujos dependen de configurar un proyecto Supabase propio.

## Funciones por rol

### Usuario

- Registro, confirmación de correo, inicio de sesión, recuperación de contraseña y perfil personal.
- Asistente de texto para orientación general sobre piel y cabello.
- Análisis visual opcional de piel o cabello. La cámara explica el encuadre y solicita consentimiento antes de procesar o guardar una foto.
- Historial privado de análisis, comparación de fotos y controles para eliminar registros propios.
- Rutinas, recordatorios locales, progreso y productos guardados.
- Búsqueda de dermatólogos, solicitud de citas y seguimiento de solicitudes.
- Chat profesional cuando el dermatólogo acepta la solicitud; puede recibir recomendaciones de productos y enviar denuncias.

### Dermatólogo

- Perfil profesional, especialidad, tarifa, método de pago y horarios de disponibilidad.
- Gestión de solicitudes, citas, pagos registrados y seguimiento de consultas.
- Aceptación o rechazo de solicitudes. La conversación queda habilitada al aceptar.
- Chat con foto de contacto, registro de mensajes y recomendaciones del catálogo compartido.
- Recepción y respuesta a denuncias relacionadas con una consulta.

### Administración

- Panel de resumen y métricas de la plataforma.
- Revisión de denuncias, apelaciones y perfiles profesionales.
- Consulta y gestión de cuentas, advertencias, suspensiones y bajas.
- Catálogo compartido con acciones para agregar, editar, retirar o eliminar productos.
- Supervisión de solicitudes de IA, registro de auditoría y consulta de políticas de conservación.
- Acceso protegido mediante permisos comprobados en Supabase; cambiar el rol visible en el navegador no concede acceso administrativo.

## Tecnologías y cómo se utilizan

<div align="center">
  <img src="https://skillicons.dev/icons?i=angular,typescript,html,css,sass,supabase,postgres,nodejs,git,github&theme=light" alt="Angular, TypeScript, HTML, CSS, Sass, Supabase, PostgreSQL, Node.js, Git y GitHub" />
</div>

| Tecnología | Uso dentro de MyTexture |
| --- | --- |
| **Angular 22.2** | Estructura principal del cliente, componentes standalone, servicios, formularios y navegación por rutas. Las pantallas se cargan bajo demanda. |
| **Ionic 9** | Componentes y patrones de interfaz para la experiencia web adaptable. |
| **TypeScript 6** | Tipos y lógica de las páginas, servicios, modelos y flujos de la aplicación. |
| **HTML y SCSS** | Plantillas Angular y estilos por componente, además de los temas y estilos globales. |
| **RxJS** | Flujos asíncronos y coordinación de eventos de interfaz y datos. |
| **Supabase JS** | Cliente desde Angular para autenticación, consultas protegidas, Storage, Realtime y Edge Functions. |
| **PostgreSQL** | Datos de perfiles, rutinas, productos, análisis, citas, chats, denuncias y pagos. Las políticas RLS limitan el acceso por cuenta y rol. |
| **Supabase Auth** | Registro, inicio de sesión, sesiones, confirmación de correo y recuperación de contraseña. |
| **Supabase Storage** | Archivos privados, como fotos de análisis, avatares y evidencias, con acceso firmado según los permisos. |
| **Supabase Realtime** | Actualizaciones de conversaciones, citas, productos y notificaciones, aplicando las políticas de acceso configuradas. |
| **Supabase Edge Functions (Deno)** | Operaciones del servidor que validan la sesión y mantienen las claves privadas fuera del navegador. |
| **Gemini** | Respuestas del asistente y explicación o estimación visual en los flujos configurados. Requiere una clave guardada como secreto de Edge Functions. |
| **Hugging Face** | Clasificación experimental de piel a través del Space configurado por `rapid-responder`. |
| **MediaPipe Tasks Vision** | Detección local de rostro para orientar el encuadre de la cámara; no realiza un diagnóstico médico. |
| **Stripe Checkout** | Flujo opcional de pago con tarjeta en modo de prueba. La confirmación se procesa mediante funciones y webhook. |
| **Vitest y Playwright** | Pruebas unitarias y pruebas automatizadas de navegación/interfaz. |
| **ESLint y Prettier** | Revisión de estilo, tipos y formato según los scripts del proyecto. |

> Esta es una aplicación web adaptable. El repositorio no configura actualmente un paquete nativo Android con Capacitor.

### Identidad visual

La paleta se basa en el logotipo y los tonos usados en la interfaz:

| Color | Muestra | Hexadecimal | Aplicación |
| --- | --- | --- | --- |
| Azul profundo | <span style="color:#073F54">●</span> | `#073F54` | Encabezados, texto y navegación |
| Azul MyTexture | <span style="color:#55A9C6">●</span> | `#55A9C6` | Acciones, enlaces y estados activos |
| Rosa suave | <span style="color:#EA8EA8">●</span> | `#EA8EA8` | Acentos y detalles cálidos |
| Marfil | <span style="color:#FFF7EF">●</span> | `#FFF7EF` | Fondos y superficies |

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] --> UI[Angular + Ionic]
    D[Dermatólogo] --> UI
    A[Administrador] --> UI

    UI --> Auth[Supabase Auth]
    UI --> DB[(PostgreSQL + RLS)]
    UI --> Storage[Storage privado]
    UI <--> RT[Supabase Realtime]
    UI --> EF[Supabase Edge Functions]

    EF --> Gemini[Gemini]
    EF --> HF[Hugging Face]
    EF --> Stripe[Stripe Checkout de prueba]
    RT <--> DB
```

**Flujo general:** Angular muestra las pantallas y valida la entrada del usuario; Supabase comprueba la sesión y permisos; RLS limita las filas accesibles en la base de datos; Edge Functions ejecuta operaciones que necesitan secretos; Realtime actualiza las vistas suscritas.

Los secretos de Gemini, Stripe y Supabase de servidor se guardan en **Supabase Edge Functions → Secrets**. En el frontend solo van la URL del proyecto y la clave pública *publishable/anon*. La seguridad no depende únicamente de ocultar botones: también requiere las políticas RLS y las comprobaciones del servidor.

## Estructura del repositorio

```text
MyTexture/
├── src/
│   ├── app/
│   │   ├── admin/             # Panel administrativo y revisiones
│   │   ├── auth/              # Guardas y lógica de sesión
│   │   ├── dashboard/         # Paneles de usuario y dermatólogo
│   │   ├── home/              # Página pública
│   │   ├── login/             # Acceso a la cuenta
│   │   ├── register/          # Registro
│   │   └── app.routes.ts      # Rutas con carga bajo demanda
│   ├── assets/                # Imágenes y recursos de marca
│   ├── environments/          # Plantillas de configuración del cliente
│   ├── global.scss            # Estilos globales
│   └── main.ts                # Punto de entrada Angular
├── supabase/
│   ├── functions/             # Edge Functions en Deno
│   ├── *.sql                  # Esquema y migraciones SQL
│   └── config.toml            # Configuración local de Supabase CLI
├── docs/                      # Manuales y documentación funcional
├── e2e/                       # Pruebas Playwright
├── public/                    # Archivos publicados y encabezados
├── angular.json               # Compilación y servidor Angular
├── package.json               # Dependencias y comandos npm
└── package-lock.json          # Versiones bloqueadas para npm ci
```

## Requisitos previos

- **Git** para clonar el repositorio.
- **Node.js 22.22.3 o una versión compatible con Angular CLI 22.2.4**. El proyecto necesita Node `^22.22.3`, `^24.15.0` o `>=26.0.0` según el paquete instalado.
- **npm 9 o posterior**. Se instala junto con Node.js y es compatible con el `package-lock.json` versión 3 del proyecto.
- **Un proyecto de Supabase** para registrar cuentas y guardar datos compartidos. Sin configurarlo, la interfaz puede abrir, pero las funciones conectadas al backend no podrán autenticarse ni leer datos.

Puedes comprobar las herramientas antes de instalar:

```bash
git --version
node --version
npm --version
```

## Clonar y ejecutar

### Windows (PowerShell)

```powershell
git clone https://github.com/Enrique2929/MyTexture.git
Set-Location MyTexture

# Instala exactamente las dependencias bloqueadas en package-lock.json
npm ci

# Crea los archivos locales de configuración a partir de las plantillas
Copy-Item src/environments/environment.example.ts src/environments/environment.ts
Copy-Item src/environments/environment.prod.example.ts src/environments/environment.prod.ts
```

Abre `src/environments/environment.ts` y `src/environments/environment.prod.ts` y reemplaza los valores de ejemplo por la **Project URL** y la **publishable/anon key** de tu proyecto Supabase. Usa estos mismos valores en ambos archivos; la plantilla de producción ya tiene `production: true`.

```ts
export const environment = {
  production: false, // true en environment.prod.ts
  supabaseUrl: 'https://TU-PROYECTO.supabase.co',
  supabaseAnonKey: 'TU_CLAVE_PUBLICA',
};
```

Inicia el servidor de desarrollo:

```powershell
npm start
```

Abre **http://localhost:4200**. Mantén la terminal abierta mientras usas la app; Angular reconstruye los cambios durante el desarrollo.

### macOS o Linux

```bash
git clone https://github.com/Enrique2929/MyTexture.git
cd MyTexture
npm ci
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/environments/environment.prod.example.ts src/environments/environment.prod.ts
```

Configura las dos URL/claves públicas de Supabase como se indicó arriba y ejecuta `npm start`.

### Archivos de entorno locales

`src/environments/environment.ts` y `environment.prod.ts` están excluidos de Git para no subir la configuración local. Las plantillas `.example.ts` sí se incluyen en el repositorio. Después de clonarlo, hay que copiarlas antes de compilar. No guardes en ellas una `service_role`, clave de Stripe ni clave de Gemini: Angular envía los valores de `environment` al navegador.

## Conectar Supabase

Para un clon nuevo, crea tu propio proyecto y sigue [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md). Ese documento explica el esquema, las migraciones SQL, autenticación por correo, Storage, Realtime y despliegue de funciones.

1. Copia la **Project URL** y la clave pública *publishable/anon* de tu proyecto a los dos archivos `environment*.ts` locales.
2. En Supabase **SQL Editor**, aplica `supabase/schema.sql` y después las migraciones que indica el setup, respetando su orden. Son archivos SQL independientes; no uses `supabase db push` como sustituto de ese procedimiento.
3. Para desplegar Edge Functions, instala/invoca Supabase CLI y vincúlalo a tu proyecto:

   ```bash
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   ```

   Los comandos de despliegue deben usar el `TU_PROJECT_REF` de **tu** proyecto. Guarda las claves privadas como secretos de Supabase; no las pegues en `src/environments`.
4. Si necesitas confirmación de correo, configura el proveedor de email y SMTP en Supabase. Sin SMTP adecuado, los códigos pueden no llegar a cuentas externas.
5. Para habilitar el panel `/admin`, registra el UUID de la cuenta autorizada en `private.admin_members` siguiendo [`docs/ADMIN_REQUIREMENTS.md`](docs/ADMIN_REQUIREMENTS.md).
6. Stripe y las funciones de IA son opcionales: requieren sus secretos y despliegues indicados en la guía correspondiente. No son necesarios para instalar Angular, pero esos flujos no estarán disponibles hasta configurarlos.

> En los comandos de despliegue, reemplaza `TU_PROJECT_REF` por el identificador de tu proyecto Supabase antes de ejecutarlos.

## Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm ci` | Instala las dependencias exactas desde `package-lock.json`. |
| `npm start` | Arranca Angular en modo de desarrollo. |
| `npm run build` | Genera la compilación de producción en `www/`. |
| `npm run watch` | Reconstruye en modo desarrollo cuando cambian archivos. |
| `npm run lint` | Ejecuta ESLint, revisión de tipos E2E y comprobación de formato. |
| `npm run test:unit` | Ejecuta las pruebas unitarias con el runner configurado por Angular/Vitest. |
| `npm run test:e2e` | Ejecuta los recorridos automatizados de Playwright. |

Para las pruebas E2E instala primero los navegadores que usa Playwright:

```bash
npx playwright install chrome msedge chromium firefox webkit
```

La emulación de móvil comprueba el diseño adaptable; no reemplaza una comprobación en un teléfono Android real. Consulta [`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md) para perfiles, límites de rendimiento y navegadores objetivo.

## Rutas de la aplicación

| Ruta | Acceso | Uso |
| --- | --- | --- |
| `/` y `/home` | Público | Inicio y descripción de MyTexture. |
| `/choose` | Público | Selección del tipo de cuenta. |
| `/register` | Público | Registro de una cuenta. |
| `/login` | Público | Inicio de sesión. |
| `/reset-password` | Público | Recuperación de contraseña. |
| `/dashboard` | Sesión iniciada | Área de usuario o dermatólogo según el rol. |
| `/admin` | Admin autorizado | Herramientas de administración. |
| `/revision-sanciones` | Sesión iniciada | Avisos y solicitud de revisión de medidas. |

Las páginas principales se cargan bajo demanda. Las rutas protegidas usan guardas en Angular y las operaciones de datos deben respetar RLS y permisos del servidor.

## Seguridad y uso responsable

- Usa únicamente la clave pública *publishable/anon* en Angular. Nunca publiques `service_role`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GEMINI_API_KEY`, SMTP u otros secretos.
- Configura credenciales privadas en **Supabase → Edge Functions → Secrets**. No las subas a GitHub ni las compartas en capturas o mensajes.
- Mantén activas las políticas RLS y aplica las migraciones en el orden documentado. No concedas permisos de administración editando solamente el cliente.
- El análisis visual y las respuestas de IA son experimentales e informativas. No diagnostican, no prescriben tratamientos y no sustituyen una valoración dermatológica.
- Las fotos se envían a proveedores externos solo en los flujos que requieren análisis y tras mostrar el consentimiento correspondiente. Revisa los ajustes y condiciones de cada proveedor antes de usar datos reales.
- Stripe está configurado para **modo de prueba**. El checkout actual requiere USD; no procesa cargos ni reembolsos reales.
- Revisa [`docs/DATA_RETENTION.md`](docs/DATA_RETENTION.md) antes de publicar. El plan de Supabase controla las copias de seguridad y su restauración.

## Solución de problemas

| Síntoma | Qué revisar |
| --- | --- |
| `npm ci` informa una versión de Node no compatible | Instala Node 22.22.3 o una versión admitida por Angular CLI 22.2.4 y vuelve a ejecutar `npm ci`. |
| Error de módulo al importar `src/environments/environment` | Crea los archivos locales copiando las dos plantillas `.example.ts`. |
| La app abre, pero inicio de sesión o datos fallan | Comprueba URL y clave pública Supabase en ambos archivos, que el proyecto esté activo y que se hayan aplicado las migraciones. Reinicia `npm start` tras cambiar la configuración. |
| No llega el código de confirmación por email | Revisa Confirm email, la plantilla con `{{ .Token }}` y la configuración SMTP del proyecto Supabase. |
| El usuario no puede abrir `/admin` | Registra su UUID en `private.admin_members` y confirma que se aplicó la migración administrativa. |
| El chat o los cambios en tiempo real no se actualizan | Verifica las migraciones de chat, la publicación Realtime y las políticas RLS descritas en `SUPABASE_SETUP.md`. |
| El asistente o análisis visual no responde | Despliega las Edge Functions necesarias y configura sus secretos en Supabase. Comprueba cuotas y disponibilidad del proveedor. |
| El checkout de tarjeta no aparece | Configura Stripe Sandbox, USD, secretos de prueba y webhook según [`supabase/STRIPE_TEST_SETUP.md`](supabase/STRIPE_TEST_SETUP.md). |
| Playwright no encuentra un navegador | Ejecuta `npx playwright install chrome msedge chromium firefox webkit`. |

## Documentación adicional

- [Manual de usuario](docs/MANUAL_USUARIO.md)
- [Configuración, esquema y despliegues de Supabase](SUPABASE_SETUP.md)
- [Requisitos del panel administrativo](docs/ADMIN_REQUIREMENTS.md)
- [Política de conservación de datos](docs/DATA_RETENTION.md)
- [Compatibilidad y rendimiento](docs/COMPATIBILITY.md)
- [Configuración de Stripe de prueba](supabase/STRIPE_TEST_SETUP.md)

## Contribuciones

1. Crea una rama para tu cambio.
2. Explica el comportamiento que agregas y si necesita una migración o un secreto nuevo.
3. Incluye capturas cuando cambie la interfaz y no incluyas datos personales reales.
4. Ejecuta los comandos de revisión que correspondan antes de abrir una solicitud de cambios.

## Licencia

Este repositorio no incluye una licencia de distribución. Consulta con las personas responsables del proyecto antes de reutilizar o publicar el código.
