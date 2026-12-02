import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, prefer',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ message: 'Método no permitido.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ message: 'Inicia sesión para pagar una cita.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !stripeSecret) {
    return json({ message: 'Falta configurar STRIPE_SECRET_KEY y los secretos de Supabase.' }, 503);
  }
  if (!stripeSecret.startsWith('sk_test_')) {
    return json({ message: 'Esta función solo acepta claves Stripe de prueba (sk_test_).' }, 503);
  }

  const token = authorization.slice('Bearer '.length);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser(token);
  if (authError || !user) return json({ message: 'Tu sesión venció. Inicia sesión de nuevo.' }, 401);

  let input: { appointment_id?: string };
  try { input = await request.json(); }
  catch { return json({ message: 'La solicitud no tiene un formato válido.' }, 400); }
  const appointmentId = input.appointment_id?.trim() ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(appointmentId)) return json({ message: 'La cita seleccionada no es válida.' }, 400);

  const { data: appointment, error: appointmentError } = await userClient
    .from('appointments')
    .select('id,user_id,dermatologist_id,status,payment_status,payment_reference,consultation_fee,payment_currency,payment_method,appointment_date,appointment_time')
    .eq('id', appointmentId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (appointmentError || !appointment) return json({ message: 'No encontramos una cita tuya con ese identificador.' }, 404);
  if (appointment.status !== 'pendiente') return json({ message: 'Solo se puede pagar una cita pendiente de aceptación.' }, 409);
  if (appointment.payment_method !== 'tarjeta') return json({ message: 'El dermatólogo no configuró Stripe como medio de pago para esta cita.' }, 409);
  if (appointment.payment_status === 'pagado') return json({ message: 'Esta cita ya aparece como pagada.' }, 409);
  if (appointment.payment_status !== 'pendiente' && appointment.payment_status !== 'fallido') return json({ message: 'El estado actual de esta cita no permite pagar.' }, 409);
  if (appointment.consultation_fee === null || Number(appointment.consultation_fee) <= 0) return json({ message: 'El dermatólogo todavía no configuró un precio mayor que cero.' }, 400);

  // Stripe does not list DOP as a supported presentment currency. For this demo,
  // configure the dermatologist's test price in USD; do not silently convert it.
  const currency = String(appointment.payment_currency ?? '').toUpperCase();
  if (currency !== 'USD') return json({ message: 'Stripe no admite DOP para este checkout. El dermatólogo debe configurar tarjeta con USD.' }, 400);

  const amount = Math.round(Number(appointment.consultation_fee) * 100);
  if (!Number.isSafeInteger(amount) || amount < 50) return json({ message: 'El monto de prueba debe ser de al menos 0.50 USD.' }, 400);

  const appUrl = (Deno.env.get('APP_URL')?.trim() || 'http://localhost:4200').replace(/\/$/, '');
  let parsedAppUrl: URL;
  try { parsedAppUrl = new URL(appUrl); }
  catch { return json({ message: 'APP_URL no tiene una dirección válida.' }, 500); }
  if (parsedAppUrl.protocol !== 'https:' && parsedAppUrl.hostname !== 'localhost') return json({ message: 'APP_URL debe usar HTTPS, excepto en localhost.' }, 500);

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  // Stripe's current Checkout API manages enabled payment methods in the
  // Dashboard. Do not send the legacy payment_method_types parameter.
  form.set('line_items[0][price_data][currency]', 'usd');
  form.set('line_items[0][price_data][unit_amount]', String(amount));
  form.set('line_items[0][price_data][product_data][name]', 'Consulta dermatológica MyTexture');
  form.set('line_items[0][price_data][product_data][description]', `${appointment.appointment_date} · ${String(appointment.appointment_time).slice(0, 5)}`);
  form.set('line_items[0][quantity]', '1');
  form.set('client_reference_id', appointment.id);
  form.set('metadata[appointment_id]', appointment.id);
  form.set('metadata[user_id]', user.id);
  form.set('payment_intent_data[metadata][appointment_id]', appointment.id);
  form.set('success_url', `${appUrl}/dashboard?stripe_payment=success&session_id={CHECKOUT_SESSION_ID}`);
  form.set('cancel_url', `${appUrl}/dashboard?stripe_payment=cancelled`);

  const stripeResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `mytexture-${appointment.id}-${crypto.randomUUID()}`,
    },
    body: form,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!stripeResponse) return json({ message: 'No se pudo conectar con Stripe. Inténtalo de nuevo.' }, 502);
  const stripeData = await stripeResponse.json().catch(() => ({})) as { id?: string; url?: string; error?: { message?: string } };
  if (!stripeResponse.ok || !stripeData.id || !stripeData.url) {
    console.error('Stripe Checkout creation failed:', stripeData.error?.message ?? stripeResponse.status);
    return json({ message: stripeData.error?.message ?? 'Stripe no pudo crear la sesión de pago.' }, 502);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: savedAppointment, error: saveError } = await admin.from('appointments')
    .update({ payment_reference: stripeData.id })
    .eq('id', appointment.id)
    .eq('user_id', user.id)
    .eq('status', 'pendiente')
    .select('id')
    .maybeSingle();
  if (saveError || !savedAppointment) {
    console.error('Could not save Stripe session reference:', saveError?.message ?? 'appointment changed during checkout creation');
    return json({ message: 'Se creó el checkout, pero no pudimos asociarlo con la cita. Contacta al dermatólogo antes de volver a pagar.' }, 500);
  }
  return json({ checkout_url: stripeData.url });
});
