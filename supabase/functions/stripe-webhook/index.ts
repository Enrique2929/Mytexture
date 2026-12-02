import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const encoder = new TextEncoder();

function equalConstantTime(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 't')?.[1];
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${payload}`)));
  const expected = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return signatures.some((signature) => equalConstantTime(expected, signature));
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const signingSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!signingSecret || !supabaseUrl || !serviceRoleKey) return new Response('Webhook is not configured', { status: 503 });

  const signature = request.headers.get('Stripe-Signature');
  const rawBody = await request.text();
  if (!signature || !await verifyStripeSignature(rawBody, signature, signingSecret)) return new Response('Invalid signature', { status: 400 });

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try { event = JSON.parse(rawBody); }
  catch { return new Response('Invalid JSON', { status: 400 }); }

  const session = event.data?.object;
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (event.type === 'refund.created' || event.type === 'refund.updated' || event.type === 'refund.failed') {
    const metadata = typeof session?.['metadata'] === 'object' && session?.['metadata'] !== null
      ? session['metadata'] as Record<string, unknown>
      : {};
    const appointmentId = metadata['appointment_id'];
    const attemptId = metadata['refund_attempt_id'];
    const refundId = typeof session?.['id'] === 'string' ? session['id'] : null;
    if (typeof appointmentId !== 'string' || !refundId) return new Response('Ignored', { status: 200 });
    const rawStatus = String(session?.['status'] ?? 'pending');
    const refundStatus = rawStatus === 'succeeded' ? 'succeeded' : rawStatus === 'failed' || rawStatus === 'canceled' ? 'failed' : 'pending';
    const attemptQuery = admin.from('appointment_refund_attempts').update({ status: refundStatus, stripe_refund_id: refundId, error_message: null });
    const { error: attemptError } = await (typeof attemptId === 'string'
      ? attemptQuery.eq('id', attemptId)
      : attemptQuery.eq('appointment_id', appointmentId).in('status', ['processing', 'pending']));
    if (attemptError) { console.error('Could not update refund attempt:', attemptError.message); return new Response('Could not update refund', { status: 500 }); }
    const appointmentUpdate: Record<string, unknown> = { refund_status: refundStatus };
    if (refundStatus === 'succeeded') {
      appointmentUpdate['payment_status'] = 'reembolsado';
      appointmentUpdate['refunded_at'] = new Date().toISOString();
    }
    const { error: appointmentUpdateError } = await admin.from('appointments').update(appointmentUpdate).eq('id', appointmentId);
    if (appointmentUpdateError) { console.error('Could not update refunded appointment:', appointmentUpdateError.message); return new Response('Could not update appointment', { status: 500 }); }
    return new Response('ok', { status: 200 });
  }

  const appointmentId = typeof session?.['metadata'] === 'object' && session?.['metadata'] !== null
    ? (session['metadata'] as Record<string, unknown>)['appointment_id']
    : undefined;
  if (!appointmentId || typeof session?.['id'] !== 'string') return new Response('Ignored', { status: 200 });

  if (event.type === 'checkout.session.completed' && session['payment_status'] === 'paid') {
    const metadata = session['metadata'] as Record<string, unknown>;
    const userId = metadata['user_id'];
    const amountTotal = Number(session['amount_total']);
    const currency = String(session['currency'] ?? '').toUpperCase();
    if (typeof userId !== 'string' || !Number.isSafeInteger(amountTotal) || currency !== 'USD' || session['mode'] !== 'payment') {
      return new Response('Checkout details are invalid', { status: 400 });
    }
    const { data: appointment, error: lookupError } = await admin.from('appointments')
      .select('id,user_id,status,payment_status,payment_reference,consultation_fee,payment_currency,payment_method')
      .eq('id', appointmentId).eq('user_id', userId).maybeSingle();
    if (lookupError) { console.error('Could not load appointment for Stripe event:', lookupError.message); return new Response('Could not load appointment', { status: 500 }); }
    if (!appointment) return new Response('Appointment not found', { status: 200 });
    if (appointment.status !== 'pendiente' || appointment.payment_method !== 'tarjeta' || String(appointment.payment_currency).toUpperCase() !== 'USD' || Math.round(Number(appointment.consultation_fee) * 100) !== amountTotal || appointment.payment_reference !== session['id']) {
      console.error('Stripe amount or appointment state did not match the saved appointment.');
      return new Response('Payment did not match appointment', { status: 400 });
    }
    if (appointment.payment_status === 'pagado') return new Response('ok', { status: 200 });
    if (appointment.payment_status !== 'pendiente' && appointment.payment_status !== 'fallido') return new Response('Appointment is not awaiting payment', { status: 409 });
    const { error } = await admin.from('appointments').update({ payment_status: 'pagado', payment_reference: session['id'] })
      .eq('id', appointmentId).eq('user_id', userId).eq('status', 'pendiente').eq('payment_reference', session['id']).in('payment_status', ['pendiente', 'fallido']);
    if (error) { console.error('Could not mark appointment paid:', error.message); return new Response('Could not update appointment', { status: 500 }); }
  } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    const { error } = await admin.from('appointments').update({ payment_status: 'fallido' })
      .eq('id', appointmentId).eq('payment_reference', session['id']).eq('payment_status', 'pendiente');
    if (error) { console.error('Could not mark appointment payment failed:', error.message); return new Response('Could not update appointment', { status: 500 }); }
  }
  return new Response('ok', { status: 200 });
});
