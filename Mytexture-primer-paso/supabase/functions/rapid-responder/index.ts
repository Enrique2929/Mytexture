import { Client, handle_file } from 'npm:@gradio/client';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = 7_100_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function analyzeSkinCondition(photo: Blob): Promise<string> {
  const client = await Client.connect('Pro-Coder/skin_ai');
  const result = await client.predict('/diagnose_image', {
    image: handle_file(photo),
    language: 'English',
  });
  const prediction = result.data?.[0];
  if (prediction == null) throw new Error('El análisis experimental de piel no devolvió un resultado.');
  return String(prediction);
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ message: 'Usa POST para enviar la imagen.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return json({ message: 'Inicia sesión para analizar la imagen.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (!supabaseUrl || !supabaseKey) return json({ message: 'Falta la configuración de Supabase.' }, 500);

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const accessToken = authorization.slice('Bearer '.length);
  const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !user) return json({ message: 'Tu sesión no es válida. Inicia sesión de nuevo.' }, 401);

  let body: { image?: unknown; scan_kind?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ message: 'La solicitud no contiene JSON válido.' }, 400);
  }

  if (typeof body?.image !== 'string') return json({ message: 'Falta la imagen.' }, 400);
  if (body.image.length > MAX_DATA_URL_LENGTH) return json({ message: 'La imagen no puede superar 5 MB.' }, 413);
  if (body.scan_kind === 'cabello') {
    return json({ message: 'El análisis de cabello se realiza con Gemini. Actualiza la aplicación para continuar.' }, 400);
  }

  const match = body.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/);
  if (!match) return json({ message: 'Envía una imagen JPG, PNG o WebP válida.' }, 400);

  let binary: string;
  try {
    binary = atob(match[2].replace(/\s/g, ''));
  } catch {
    return json({ message: 'La imagen está codificada incorrectamente.' }, 400);
  }
  if (binary.length > MAX_IMAGE_BYTES) return json({ message: 'La imagen no puede superar 5 MB.' }, 413);

  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const photo = new Blob([bytes], { type: match[1] });

  let prediction: string;
  try {
    prediction = await analyzeSkinCondition(photo);
  } catch (error) {
    const conditionError = error instanceof Error ? error.message : 'No se pudo completar el análisis de enfermedades.';
    console.error('rapid-responder: skin disease classification failed', conditionError);
    return json({ message: 'No se pudo completar el análisis de piel.' }, 502);
  }
  return json({
    prediction,
    note: 'Resultado experimental del clasificador de piel; no confirma un diagnóstico.',
  });
});
