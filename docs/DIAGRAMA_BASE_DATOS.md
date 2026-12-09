# Diagrama de base de datos

El diagrama lógico se deriva de las claves foráneas declaradas por los scripts activos en supabase. Incluye tablas que se crean en SQL y tablas de referencia del sistema de identidad, no datos ni estructura consultada en un proyecto remoto.

La versión vectorial editables está en [DIAGRAMA_BASE_DATOS.mmd](DIAGRAMA_BASE_DATOS.mmd). La exportación PDF se guarda en output/pdf/MyTexture_Diagrama_Base_Datos.pdf.

## Dominios

- **Identidad y autorización:** auth.users, public.profiles, private.admin_members.
- **Rutinas y progreso:** routines, routine_events, progress_entries, skin_scans.
- **Consultas profesionales:** doctor_profiles, doctor_availability, appointments, consultations, consultation_messages, consultation_reports, appointment_consultation_notes, doctor_reviews.
- **Productos:** products guarda la colección personal; product_catalog es el catálogo común; doctor_products contiene recomendaciones profesionales.
- **Operación y pagos:** appointment_notifications, dermatologist_payouts, appointment_refund_attempts.
- **Administración y conservación:** admin_sanctions, admin_notifications, admin_audit_log, admin_retention_policies.
- **IA y límites:** ai_requests, regular_user_signup_limits.

## Observaciones

Algunas relaciones se hacen por claves de usuario o se aplican mediante RPC y políticas RLS, por lo que el esquema lógico muestra también enlaces que son relevantes en el flujo aunque no todos se dibujen como FK estricta. La tabla profiles se relaciona con auth.users por el mismo UUID. Doctor_profiles usa el UUID de la cuenta profesional. Los mensajes pertenecen a una conversación y a su emisor. Revisa las migraciones antes de cambiar el modelo.

La copia consolidada SQL respalda scripts fuente. No incluye filas de producción, archivos de Storage, contraseñas, secretos ni una copia PITR de Supabase. Para una copia restaurable de datos se requiere configurar la función Backups del proyecto Supabase.
