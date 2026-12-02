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
  if (!authorization?.startsWith('Bearer ')) return json({ message: 'Inicia sesión para verificar el pago.' }, 401);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !stripeSecret?.startsWith('sk_test_')) {
    return json({ message: 'Falta configurar Stripe y Supabase para verificar pagos de prueba.' }, 503);
  }

  const token = authorization.slice('Bearer '.length);
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser(token);
  if (authError || !user) return json({ message: 'Tu sesión venció. Inicia sesión otra vez.' }, 401);

  let input: { session_id?: string };
  try { input = await request.json(); }
  catch { return json({ message: 'La solicitud no tiene un formato válido.' }, 400); }
  const sessionId = input.session_id?.trim() ?? '';
  if (!/^cs_test_[A-Za-z0-9_]+$/.test(sessionId)) return json({ message: 'La sesión de pago no es válida.' }, 400);

  const stripeResponse = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${stripeSecret}` },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!stripeResponse) return json({ message: 'No se pudo consultar Stripe. El webhook seguirá intentando confirmar el pago.' }, 502);
  const session = await stripeResponse.json().catch(() => ({})) as {
    id?: string; mode?: string; payment_status?: string; currency?: string; amount_total?: number;
    metadata?: Record<string, string>;
  };
  if (!stripeResponse.ok || !session.id) {
    console.error('Stripe session verification failed:', stripeResponse.status);
    return json({ message: 'Stripe no encontró esta sesión de pago.' }, 404);
  }
  if (session.payment_status !== 'paid') return json({ paid: false, message: 'Stripe todavía no confirma el pago.' });

  const appointmentId = session.metadata?.['appointment_id'];
  const metadataUserId = session.metadata?.['user_id'];
  if (!appointmentId || metadataUserId !== user.id || session.mode !== 'payment' || String(session.currency).toUpperCase() !== 'USD' || !Number.isSafeInteger(session.amount_total)) {
    console.error('Paid Stripe session metadata, mode, currency, or amount is invalid.');
    return json({ message: 'Los datos del pago no coinciden con la sesión iniciada.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: appointment, error: lookupError } = await admin.from('appointments')
    .select('id,user_id,status,payment_status,payment_reference,consultation_fee,payment_currency,payment_method')
    .eq('id', appointmentId).eq('user_id', user.id).maybeSingle();
  if (lookupError) { console.error('Could not load appointment for Stripe verification:', lookupError.message); return json({ message: 'No se pudo consultar la cita.' }, 500); }
  if (!appointment) return json({ message: 'No encontramos la cita vinculada a este pago.' }, 404);
  if (appointment.status !== 'pendiente' || appointment.payment_method !== 'tarjeta' || String(appointment.payment_currency).toUpperCase() !== 'USD' || Math.round(Number(appointment.consultation_fee) * 100) !== session.amount_total || appointment.payment_reference !== session.id) {
    console.error('Paid Stripe session did not match the appointment amount or state.');
    return json({ message: 'El pago se realizó, pero sus datos no coinciden con la cita. Contacta al dermatólogo antes de pagar otra vez.' }, 409);
  }
  if (appointment.payment_status === 'pagado') return json({ paid: true });
  if (!['pendiente', 'fallido'].includes(appointment.payment_status)) return json({ message: 'La cita no está esperando este pago.' }, 409);

  const { data: updatedRows, error: updateError } = await admin.from('appointments')
    .update({ payment_status: 'pagado' })
    .eq('id', appointment.id).eq('user_id', user.id).eq('status', 'pendiente').eq('payment_reference', session.id)
    .in('payment_status', ['pendiente', 'fallido']).select('id');
  if (updateError) { console.error('Could not confirm appointment payment:', updateError.message); return json({ message: 'Stripe confirmó el cobro, pero no se pudo actualizar la cita.' }, 500); }
  if (!updatedRows?.length) {
    const { data: latest } = await admin.from('appointments').select('payment_status').eq('id', appointment.id).maybeSingle();
    if (latest?.payment_status === 'pagado') return json({ paid: true });
    return json({ message: 'La cita cambió mientras se verificaba el pago. Actualiza la página.' }, 409);
  }
  return json({ paid: true });
});
