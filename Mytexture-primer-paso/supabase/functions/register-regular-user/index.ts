import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ message: 'Método no permitido.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return json({ message: 'La función de registro no está configurada en Supabase.' }, 503);

  const apiKey = request.headers.get('apikey');
  if (!apiKey || request.headers.get('Authorization') !== `Bearer ${apiKey}`) {
    return json({ message: 'Solicitud no autorizada.' }, 401);
  }

  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  const ip = forwardedFor || request.headers.get('cf-connecting-ip') || 'unknown';
  const ipKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(serviceRoleKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const ipDigest = await crypto.subtle.sign('HMAC', ipKey, new TextEncoder().encode(ip));
  const ipHash = Array.from(new Uint8Array(ipDigest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: rateLimitError } = await admin.rpc('consume_regular_user_signup_attempt', { p_ip_hash: ipHash });
  if (rateLimitError) return json({ message: 'El límite de registro no está configurado. Contacta al administrador de la app.' }, 503);
  if (!allowed) return json({ message: 'Se alcanzó el límite de registros desde esta conexión. Inténtalo más tarde.' }, 429);

  let input: { name?: unknown; age?: unknown; email?: unknown; password?: unknown; gender?: unknown };
  try { input = await request.json(); }
  catch { return json({ message: 'La solicitud no tiene un formato válido.' }, 400); }

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const age = Number(input.age);
  const gender = input.gender === 'hombre' || input.gender === 'mujer' ? input.gender : null;

  if (name.length < 2 || name.length > 80) return json({ message: 'Escribe un nombre de entre 2 y 80 caracteres.' }, 400);
  if (!Number.isInteger(age) || age < 13 || age > 120) return json({ message: 'La edad debe estar entre 13 y 120 años.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ message: 'Escribe un correo electrónico válido.' }, 400);
  if (password.length < 8 || password.length > 72) return json({ message: 'La contraseña debe tener entre 8 y 72 caracteres.' }, 400);
  if (!gender) return json({ message: 'Selecciona un perfil válido.' }, 400);

  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name, age, role: 'usuario', gender },
  });
  if (error) {
    if (error.message.toLowerCase().includes('already')) return json({ message: 'Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.' }, 409);
    return json({ message: 'Supabase no pudo crear la cuenta. Revisa el correo e inténtalo de nuevo.' }, 400);
  }

  return json({ created: true });
});
