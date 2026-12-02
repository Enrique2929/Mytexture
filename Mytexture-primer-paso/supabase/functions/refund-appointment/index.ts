import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function json(body: unknown, status = 200, origin?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    },
  });
}

Deno.serve(async (request: Request) => {
  const appUrl = Deno.env.get('APP_URL')?.trim().replace(/\/$/, '') ?? '';
  const origin = request.headers.get('Origin') ?? undefined;
  const allowedOrigins = new Set([appUrl]);
  if (/^https?:\/\/localhost(?::\d+)?$/.test(appUrl)) allowedOrigins.add('http://localhost:4200');
  if (origin && !allowedOrigins.has(origin)) return json({ message: 'Origen no autorizado.' }, 403);
  if (request.method === 'OPTIONS') return new Response('ok', { status: 200, headers: origin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' } : {} });
  if (request.method !== 'POST') return json({ message: 'Método no permitido.' }, 405, origin);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ message: 'Inicia sesión para solicitar un reembolso.' }, 401, origin);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
  const admins = new Set((Deno.env.get('STRIPE_REFUND_ADMIN_USER_IDS') ?? '').split(',').map((id) => id.trim()).filter(Boolean));
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !stripeSecret?.startsWith('sk_test_') || !admins.size) {
    return json({ message: 'Falta configurar Stripe de prueba y la lista de usuarios autorizados para reembolsos.' }, 503, origin);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.slice('Bearer '.length);
  const { data: { user }, error: authError } = await userClient.auth.getUser(token);
  if (authError || !user) return json({ message: 'Tu sesión venció. Inicia sesión de nuevo.' }, 401, origin);
  if (!admins.has(user.id)) return json({ message: 'Tu cuenta no está autorizada para procesar reembolsos.' }, 403, origin);

  let input: { appointment_id?: string; reason?: string };
  try { input = await request.json(); }
  catch { return json({ message: 'La solicitud no tiene un formato válido.' }, 400, origin); }
  const appointmentId = input.appointment_id?.trim() ?? '';
  const reason = input.reason ?? 'requested_by_customer';
  if (!/^[0-9a-f-]{36}$/i.test(appointmentId)) return json({ message: 'La cita seleccionada no es válida.' }, 400, origin);
  if (!['requested_by_customer', 'duplicate', 'fraudulent'].includes(reason)) return json({ message: 'El motivo del reembolso no es válido.' }, 400, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: appointment, error: appointmentError } = await admin.from('appointments')
    .select('id,user_id,status,payment_status,payment_reference,payment_method,payment_currency,consultation_fee,refund_status')
    .eq('id', appointmentId).maybeSingle();
  if (appointmentError || !appointment) return json({ message: 'No encontramos esa cita.' }, 404, origin);
  if (appointment.payment_method !== 'tarjeta' || appointment.payment_currency !== 'USD' || appointment.payment_status !== 'pagado') {
    return json({ message: 'Solo se pueden reembolsar desde Stripe las citas pagadas con tarjeta en USD.' }, 409, origin);
  }
  if (!appointment.payment_reference?.startsWith('cs_test_')) return json({ message: 'La cita no tiene una sesión de pago de prueba válida.' }, 409, origin);

  const stripeHeaders = { Authorization: `Bearer ${stripeSecret}` };
  const sessionResponse = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(appointment.payment_reference)}`, {
    headers: stripeHeaders,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!sessionResponse) return json({ message: 'Stripe no está disponible. Inténtalo otra vez.' }, 502, origin);
  const session = await sessionResponse.json().catch(() => ({})) as {
    id?: string; mode?: string; payment_status?: string; payment_intent?: string | { id?: string };
    metadata?: Record<string, string>; amount_total?: number; currency?: string;
  };
  const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  const amountCents = Number(session.amount_total);
  if (!sessionResponse.ok || session.id !== appointment.payment_reference || session.payment_status !== 'paid' || session.mode !== 'payment' || session.metadata?.['appointment_id'] !== appointment.id || session.metadata?.['user_id'] !== appointment.user_id || String(session.currency).toLowerCase() !== 'usd' || !paymentIntent || !Number.isSafeInteger(amountCents) || amountCents <= 0 || Math.round(Number(appointment.consultation_fee) * 100) !== amountCents) {
    return json({ message: 'Stripe no confirmó un pago válido que coincida con esta cita.' }, 409, origin);
  }

  const { data: activeRefund } = await admin.from('appointment_refund_attempts')
    .select('id,status,stripe_refund_id').eq('appointment_id', appointment.id)
    .in('status', ['processing', 'pending', 'succeeded']).maybeSingle();
  if (activeRefund) {
    if (activeRefund.status === 'succeeded') return json({ status: 'succeeded', refund_id: activeRefund.stripe_refund_id, message: 'Este pago ya fue reembolsado.' }, 200, origin);
    return json({ status: activeRefund.status, refund_id: activeRefund.stripe_refund_id, message: 'Ya hay un reembolso en curso para esta cita.' }, 409, origin);
  }

  const { data: attempt, error: insertError } = await admin.from('appointment_refund_attempts').insert({
    appointment_id: appointment.id, requested_by: user.id, status: 'processing', amount_cents: amountCents, reason,
  }).select('id').single();
  if (insertError || !attempt) return json({ message: 'No se pudo registrar el reembolso; recarga la cita antes de intentarlo de nuevo.' }, 409, origin);
  await admin.from('appointments').update({ refund_status: 'processing' }).eq('id', appointment.id);

  const form = new URLSearchParams({ payment_intent: paymentIntent, reason });
  form.set('metadata[appointment_id]', appointment.id);
  form.set('metadata[user_id]', appointment.user_id);
  form.set('metadata[refund_attempt_id]', attempt.id);
  const refundResponse = await fetch('https://api.stripe.com/v1/refunds', {
    method: 'POST',
    headers: { ...stripeHeaders, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `mytexture-refund-${attempt.id}` },
    body: form,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!refundResponse) {
    await admin.from('appointment_refund_attempts').update({ status: 'pending', error_message: 'Stripe no confirmó la respuesta; el webhook reconciliará el resultado.' }).eq('id', attempt.id);
    await admin.from('appointments').update({ refund_status: 'pending' }).eq('id', appointment.id);
    return json({ status: 'pending', message: 'Stripe no confirmó la respuesta. Revisa el estado antes de volver a intentarlo.' }, 202, origin);
  }
  const refund = await refundResponse.json().catch(() => ({})) as { id?: string; status?: string; error?: { message?: string } };
  if (!refundResponse.ok || !refund.id) {
    const message = refund.error?.message?.slice(0, 240) ?? 'Stripe no pudo procesar el reembolso.';
    await admin.from('appointment_refund_attempts').update({ status: 'failed', error_message: message }).eq('id', attempt.id);
    await admin.from('appointments').update({ refund_status: 'failed' }).eq('id', appointment.id);
    return json({ status: 'failed', message }, 502, origin);
  }

  const status = refund.status === 'succeeded' ? 'succeeded' : refund.status === 'failed' || refund.status === 'canceled' ? 'failed' : 'pending';
  const { error: saveRefundError } = await admin.from('appointment_refund_attempts').update({ status, stripe_refund_id: refund.id, error_message: null }).eq('id', attempt.id);
  if (saveRefundError) {
    console.error('Stripe refund was created but the attempt could not be saved:', saveRefundError.message);
    return json({ status, refund_id: refund.id, message: 'Stripe recibió el reembolso, pero no se pudo guardar el estado. El webhook debe sincronizarlo.' }, 503, origin);
  }
  const { error: saveAppointmentError } = await admin.from('appointments').update({
    refund_status: status,
    ...(status === 'succeeded' ? { payment_status: 'reembolsado', refunded_at: new Date().toISOString() } : {}),
  }).eq('id', appointment.id);
  if (saveAppointmentError) {
    console.error('Stripe refund was created but the appointment state could not be saved:', saveAppointmentError.message);
    return json({ status, refund_id: refund.id, message: 'Stripe recibió el reembolso, pero no se pudo actualizar la cita. El webhook debe sincronizarla.' }, 503, origin);
  }
  return json({ status, refund_id: refund.id, message: status === 'succeeded' ? 'Reembolso de prueba completado.' : 'Stripe está procesando el reembolso.' }, status === 'succeeded' ? 200 : 202, origin);
});
