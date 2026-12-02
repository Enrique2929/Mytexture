# Probar pagos con tarjeta en MyTexture (Stripe test mode)

Esta integración usa la página de Checkout alojada por Stripe. Solo acepta `sk_test_`; la función rechaza claves activas y la app no recoge ni almacena datos de tarjeta. El webhook firmado es quien confirma el estado de pago.

## 1. Copiar las claves de prueba

1. En Stripe, confirma que la franja superior dice **Sandbox** o activa **Test mode**.
2. Abre **Developers → API keys**.
3. Copia la **Secret key** que comienza con `sk_test_`. No uses `sk_live_`.

Si Stripe no te permite abrir una cuenta por el país de tu comercio, no falsifiques la ubicación. Las claves de prueba no equivalen a una cuenta aprobada para cobrar en producción.

## 2. Configurar el webhook de prueba

En **Developers → Webhooks → Add destination**, crea un endpoint con esta URL:

```text
https://lzdhwctjmfgogjkrduwg.supabase.co/functions/v1/stripe-webhook
```

Selecciona estos eventos:

- `checkout.session.completed`
- `checkout.session.expired`
- `checkout.session.async_payment_failed`
- `refund.created`
- `refund.updated`
- `refund.failed`

Guarda el destino y copia el **Signing secret** que comienza con `whsec_`. Usa el secreto del entorno de prueba.

## 3. Guardar secretos y desplegar las funciones

Desde una terminal abierta en la carpeta del proyecto:

```powershell
npx supabase login
npx supabase link --project-ref lzdhwctjmfgogjkrduwg
npx supabase secrets set STRIPE_SECRET_KEY=sk_test_TU_CLAVE STRIPE_WEBHOOK_SECRET=whsec_TU_SECRETO APP_URL=http://localhost:4200 --project-ref lzdhwctjmfgogjkrduwg
npx supabase functions deploy create-stripe-checkout --no-verify-jwt --project-ref lzdhwctjmfgogjkrduwg
npx supabase functions deploy stripe-webhook --no-verify-jwt --project-ref lzdhwctjmfgogjkrduwg
npx supabase functions deploy refund-appointment --no-verify-jwt --project-ref lzdhwctjmfgogjkrduwg
```

Reemplaza los valores de ejemplo en tu terminal, no en un chat. No agregues `service_role` manualmente: Supabase proporciona esa variable a la Edge Function. Stripe Checkout toma los métodos habilitados desde **Stripe Dashboard → Settings → Payments → Payment methods**; confirma que Tarjetas esté habilitada en el Sandbox.

## 4. Aplicar el flujo de pago previo a la aceptación

En Supabase Dashboard abre **SQL Editor**, pega y ejecuta `supabase/stripe-payment-before-acceptance.sql`. Esta migración agrega la opción de pago con tarjeta, guarda en la cita una copia del precio y medio de pago del dermatólogo, y bloquea la aceptación hasta confirmar el pago.

Después de desplegar la app:

1. Inicia sesión como dermatólogo y abre **Perfil profesional**.
2. Escribe el importe exacto, selecciona **USD** y **Tarjeta bancaria (Stripe)**; la pantalla ajustará USD automáticamente.
3. Guarda el perfil.
4. Desde una cuenta de usuario, solicita una cita. En **Mis citas** aparecerá el botón **Pagar [importe] con tarjeta** mientras la solicitud siga pendiente.
5. Completa el pago de prueba. Cuando el webhook marque la cita como pagada, el dermatólogo podrá aceptarla; antes de ese momento, el botón de aceptación queda bloqueado.

Los pagos por transferencia, efectivo u otro medio requieren que el dermatólogo confirme manualmente la recepción del importe configurado. La cita también debe estar pagada antes de aceptarse.

Stripe no admite DOP como moneda de presentación para este checkout; por eso el prototipo de prueba exige USD y no convierte importes automáticamente.

## Reembolsos de prueba

Después de aplicar `supabase/requirements-r38-r62.sql`, configura `STRIPE_REFUND_ADMIN_USER_IDS` en Supabase con los UUID de las cuentas que podrán solicitar reembolsos, separados por comas. La función revisa esa lista en el servidor; cambiar el rol o los metadatos del cliente no otorga permisos.

`refund-appointment` solo usa `sk_test_` y solo procesa el reembolso completo de una cita pagada con tarjeta en USD. Llama a la función con la sesión JWT de una cuenta autorizada y un JSON `{ "appointment_id": "UUID_DE_LA_CITA", "reason": "requested_by_customer" }`. Los motivos admitidos son `requested_by_customer`, `duplicate` y `fraudulent`. El servidor consulta la sesión de Checkout, valida paciente, importe y moneda, y registra intentos privados e idempotentes. El webhook sincroniza el estado final del reembolso.

Los pagos por transferencia o efectivo no pasan por Stripe; deben reembolsarse por su medio original y no se procesan con esta función. La integración de MyTexture sigue siendo únicamente de prueba y no puede devolver dinero real.

## 5. Simular una tarjeta

En Checkout usa la tarjeta de prueba de Stripe `4242 4242 4242 4242`, una fecha futura y cualquier CVC de tres dígitos. Completa el pago. El webhook debe actualizar la cita a **pagado** y entonces se habilita la aceptación; volver a la pantalla de éxito por sí solo no marca la cita como pagada.

Las transacciones y el saldo de Sandbox son simulados: no se puede retirar dinero ni se hace un cargo real. Para publicar, habrá que confirmar que Stripe admite el país de la entidad que cobrará y sustituir las claves de prueba por credenciales live solo cuando la cuenta esté aprobada.
