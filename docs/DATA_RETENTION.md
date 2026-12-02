# Política de conservación de datos de MyTexture

Esta política describe los plazos implementados por el proyecto. La persona o entidad que publique la app debe revisarla para su país, proveedor de alojamiento y obligaciones aplicables antes de aceptar usuarios reales.

| Datos | Conservación | Eliminación |
| --- | --- | --- |
| Fotos de análisis y resultados asociados | Hasta que la persona los elimine o cierre su cuenta. Solo se guardan si acepta expresamente. | La persona puede eliminarlos desde su historial. El cierre de cuenta elimina sus objetos privados y activa el borrado en cascada de sus registros. |
| Conversaciones completadas con IA | Hasta que la persona elimine la conversación o cierre su cuenta. | El borrado de conversación y el borrado de cuenta están disponibles en la app. |
| Solicitudes de IA fallidas o abandonadas | 30 días desde su creación por defecto; el administrador puede ajustar este plazo. | La función `purge_expired_failed_ai_requests()` elimina filas fallidas o pendientes vencidas cuando se configura la tarea diaria de Supabase Cron. |
| Rutinas, progreso, citas, chats y denuncias | Mientras la cuenta siga activa y el dato sea necesario para prestar la función solicitada. | El borrado de cuenta elimina los datos vinculados por claves foráneas; los archivos privados se borran antes de cerrar la cuenta. |
| Registros de pagos | Se conserva la referencia de la cita y el estado; no se guardan números de tarjeta. Stripe procesa la tarjeta fuera de MyTexture. | La referencia vinculada se elimina con la cuenta conforme a la migración de base de datos; Stripe puede conservar registros propios según sus condiciones. |
| Copias de seguridad | Se rigen por el plan y los ajustes del proyecto Supabase. | Configurar el plazo de retención en Supabase; el SQL de esta app no puede cambiar el plan, crear copias ni restaurarlas. |

Las fotos enviadas para análisis se transmiten al proveedor de IA indicado por la función correspondiente. La eliminación dentro de MyTexture no controla copias o registros que el proveedor mantenga según sus propias condiciones.

Las reglas visibles en `admin_retention_policies` documentan la conservación por categoría. La app automatiza el borrado de solicitudes de IA vencidas. Los demás registros se eliminan por solicitud/cierre de cuenta o se conservan según la regla descrita arriba.

## Programar el borrado diario

Después de habilitar la extensión `pg_cron` en Supabase, ejecuta en SQL Editor:

```sql
select cron.schedule(
  'mytexture-purge-failed-ai-requests',
  '17 3 * * *',
  $$select public.purge_expired_failed_ai_requests();$$
);
```

Comprueba el trabajo en `cron.job`. Para evitar trabajos duplicados, elimina uno existente con `cron.unschedule(jobid)` antes de volver a programarlo.
