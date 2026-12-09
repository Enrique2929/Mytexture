# Respaldo de scripts SQL de MyTexture

Fecha de empaquetado: 2026-12-09

Este respaldo contiene 26 scripts SQL de la carpeta activa supabase del repositorio, sus copias individuales y un archivo consolidado en orden sugerido. No incluye filas de usuarios ni datos reales, archivos de Supabase Storage, secretos, contraseñas, configuración remota ni historial PITR. Para copias de datos y restauración temporal se usa el panel y el plan de Supabase del proyecto.

## Restauración en un proyecto nuevo

1. Crea un proyecto Supabase y conserva sus credenciales en un gestor seguro.
2. Abre SQL Editor.
3. Ejecuta cada archivo individual en el orden que sigue. Ejecuta una sentencia por vez si el editor informa de un error; revisa que el proyecto no tenga una migración posterior ya aplicada.
4. La copia consolidada repite ese mismo orden. Úsala solo en un proyecto nuevo/compatible; no la ejecutes completa sobre una base ya migrada sin revisar duplicados o diferencias.
5. Configura Auth, SMTP, Edge Functions, secretos, buckets y URLs desde el panel según SUPABASE_SETUP.md.
6. Despliega las funciones requeridas con Supabase CLI. El SQL no despliega funciones ni crea proveedores externos.
7. Comprueba RLS, Auth, Storage y Realtime; después valida el flujo de cada rol.

## Orden sugerido de aplicación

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
24. `requirements-r62-data-erasure.sql`
25. `realtime.sql`
26. `admin-inspection-realtime.sql`

El orden respeta los prerequisitos descritos por SUPABASE_SETUP.md: esquema base y funciones centrales; citas, catálogo y pagos; políticas de conservación y administración; y configuración de Realtime al final.
