# Panel administrativo (R43, R47–R56, R59 y R62)

La interfaz privada está en `/admin`. La autorización se verifica con `private.admin_members` en Supabase; ocultar la ruta en Angular no sustituye esa comprobación de base de datos.

| Requisito | Implementación |
| --- | --- |
| R43 | Registro por cita de pagos pendientes a dermatólogos y marca del pago enviado con referencia opcional. |
| R47 | Bandeja de denuncias con motivo, detalles y enlace temporal a evidencia privada; estados revisada/resuelta. |
| R48 | Registro de advertencias, suspensiones con vencimiento y baja administrativa, con motivo. |
| R49 | Notificaciones persistentes para decisiones de denuncias, medidas, revisión de profesionales y apelaciones. Las personas las ven en `/revision-sanciones`. |
| R50 | Solicitud de revisión desde `/revision-sanciones`, y cola administrativa para aceptar o mantener la medida. |
| R51 | Búsqueda visual por cuentas, estados, activación y medidas administrativas. La suspensión/baja también establece `auth.users.banned_until`. |
| R52 | Aprobación de profesionales. Los nuevos perfiles no aparecen en el directorio hasta aprobarse. |
| R53 | Publicar/retirar productos y editar descripción, instrucciones y advertencias del catálogo. |
| R54 | Métricas agregadas, lectura administrativa de mensajes y respuestas recientes, con registro de cada carga en auditoría; no muestra fotos adjuntas. |
| R55 | Contadores agregados de cuentas, profesionales, denuncias, citas, productos y pagos pendientes. |
| R56 | Log privado de auditoría con acción, usuario administrativo, entidad, fecha y contexto. |
| R59 | Guía para configurar copias y recuperación desde el panel de Supabase. La app no administra los respaldos del proveedor. |
| R62 | Políticas de conservación visibles; el plazo de solicitudes de IA fallidas es editable y se aplica al borrado programado. El cierre de cuenta borra los archivos privados y las imágenes públicas de productos del titular, y elimina en cascada sus registros. Las referencias de auditoría quedan desvinculadas si se elimina una cuenta administradora. |

El complemento `supabase/requirements-r38-r42-r49-r53-completion.sql` agrega fecha de pago para nuevos cobros, lectura en tiempo real de avisos, y altas, edición completa y eliminación de productos desde las RPC administrativas. La app registra estos cambios en auditoría. Los comprobantes son documentos informativos descargables, no facturas fiscales.

## Instalación privada

1. Ejecuta `supabase/admin-requirements-r43-r62.sql` después de la instalación completa descrita en `SUPABASE_SETUP.md`.
2. Ejecuta `supabase/requirements-r38-r42-r49-r53-completion.sql` después de esa migración.
3. Ejecuta `supabase/requirements-r62-data-erasure.sql` después de las migraciones de esquema, administración y `doctor-product-images.sql`; amplía la eliminación de cuenta y permite desvincular el actor en el historial administrativo.
4. Desde SQL Editor, añade el UUID del usuario administrador a `private.admin_members`. Obtén el UUID en **Authentication → Users**. No cambies el rol desde metadatos públicos ni pongas `service_role` en el frontend.
5. Inicia sesión con esa cuenta y abre `/admin`. El resto de cuentas no puede consultar los RPC administrativos.
6. Habilita `pg_cron` y configura su tarea para que el borrado por retención se ejecute a diario.
7. Configura la retención y prueba una restauración de respaldo según el plan disponible en Supabase. Las condiciones de respaldo no las controla esta migración.
