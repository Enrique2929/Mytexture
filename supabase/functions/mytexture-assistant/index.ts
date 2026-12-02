import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, prefer',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_SKINCARE_INSTRUCTIONS = `Eres MyTexture, un asistente educativo en español, cercano, prudente y especializado en cuidado general de la piel y el cabello. Ayuda a comprender rutinas, tipos de piel y cabello, ingredientes cosméticos comunes, hábitos y cómo usar productos según sus etiquetas. No diagnostiques enfermedades, no prescribas medicamentos ni sugieras suspender tratamientos. No afirmes que una foto permite diagnosticar una condición. Si la pregunta describe dolor intenso, hinchazón, infección, dificultad para respirar, una reacción rápida o síntomas persistentes, recomienda atención de un profesional de salud. Sé claro cuando falte información, ofrece pasos generales de bajo riesgo y evita prometer resultados. No pidas información personal identificable. Mantén respuestas breves y prácticas.`;
const REQUIRED_SAFETY_INSTRUCTIONS = `\n\nReglas de seguridad permanentes: no diagnostiques ni prescribas medicamentos; las fotos solo pueden orientar observaciones generales y nunca confirmar una enfermedad. Recomienda atención médica para síntomas intensos, reacción alérgica, infección o molestias persistentes.`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function imagePart(dataUrl: string): { inlineData: { mimeType: string; data: string } } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/=\r\n]+)$/);
  if (!match) return null;
  return { inlineData: { mimeType: match[1], data: match[2].replace(/\s/g, '') } };
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ message: 'Método no permitido.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ message: 'Inicia sesión para usar el asistente.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return json({ message: 'Falta configurar GEMINI_API_KEY en los secretos de Supabase.' }, 503);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.slice('Bearer '.length);
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ message: 'Tu sesión venció. Inicia sesión de nuevo.' }, 401);

  let input: { prompt?: string; image?: string; conversation_id?: string | null };
  try {
    input = await request.json();
  } catch {
    return json({ message: 'La solicitud no tiene un formato válido.' }, 400);
  }
  const prompt = input.prompt?.trim().slice(0, 3000) ?? '';
  if (prompt.length < 5) return json({ message: 'Escribe una pregunta con un poco más de detalle.' }, 400);
  const conversationId = input.conversation_id && /^[0-9a-f-]{36}$/i.test(input.conversation_id) ? input.conversation_id : crypto.randomUUID();
  if (input.image && (!input.image.startsWith('data:image/') || input.image.length > 7_000_000)) {
    return json({ message: 'La imagen no es válida o supera el tamaño permitido.' }, 400);
  }

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (input.image) {
    const photo = imagePart(input.image);
    if (!photo) return json({ message: 'Adjunta una imagen JPG, PNG o WebP válida.' }, 400);
    parts.push(photo);
  }
  const model = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash-lite';
  if (!/^[a-zA-Z0-9.-]+$/.test(model)) return json({ message: 'El modelo configurado no es válido.' }, 500);

  const { data: saved, error: insertError } = await supabase
    .from('ai_requests')
    .insert({ user_id: user.id, conversation_id: conversationId, prompt, status: 'pending' })
    .select('id')
    .single();
  if (insertError) return json({ message: insertError.message }, 400);
  const customInstructions = Deno.env.get('MYTEXTURE_AI_SYSTEM_PROMPT')?.trim() || DEFAULT_SKINCARE_INSTRUCTIONS;

  try {
    const { data: previousTurns, error: historyError } = await supabase
      .from('ai_requests')
      .select('prompt,response')
      .eq('user_id', user.id)
      .eq('conversation_id', conversationId)
      .eq('status', 'completed')
      .neq('id', saved.id)
      .order('created_at', { ascending: true })
      .limit(12);
    if (historyError) throw new Error('No se pudo cargar el historial de esta conversación.');
    const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    for (const turn of previousTurns ?? []) {
      if (!turn.prompt || !turn.response) continue;
      contents.push({ role: 'user', parts: [{ text: turn.prompt }] });
      contents.push({ role: 'model', parts: [{ text: turn.response }] });
    }
    contents.push({ role: 'user', parts });
    const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${customInstructions}${REQUIRED_SAFETY_INSTRUCTIONS}` }] },
        contents,
        generationConfig: {
          maxOutputTokens: 500,
          temperature: 0.45,
          thinkingConfig: { thinkingLevel: 'minimal' },
        },
      }),
    });
    const result = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      const providerMessage = (result as { error?: { message?: string } }).error?.message?.slice(0, 500) || 'Gemini no devolvió detalles.';
      console.error('mytexture-assistant: Gemini API request failed', {
        status: aiResponse.status,
        message: providerMessage,
      });
      if (aiResponse.status === 429) throw new Error('Se alcanzó el límite gratuito temporal de la IA. Espera un momento e inténtalo otra vez.');
      if (aiResponse.status === 400 || aiResponse.status === 403) throw new Error('Gemini rechazó la solicitud. Revisa la clave, el acceso al modelo y la configuración de la IA.');
      throw new Error('Gemini no está disponible ahora. Inténtalo de nuevo en un momento.');
    }
    const answer = String(result.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? '').join('\n') ?? '').trim();
    if (!answer) throw new Error('El asistente no generó una respuesta. Reformula tu pregunta e inténtalo de nuevo.');

    const { error: updateError } = await supabase
      .from('ai_requests')
      .update({ response: answer, status: 'completed' })
      .eq('id', saved.id)
      .eq('user_id', user.id);
    if (updateError) throw new Error('La respuesta llegó, pero no se pudo guardar en tu historial.');
    return json({ id: saved.id, response: answer, conversation_id: conversationId });
  } catch (error) {
    console.error('mytexture-assistant: request failed', error instanceof Error ? error.message : 'Error desconocido.');
    try {
      const { error: failureUpdateError } = await supabase.from('ai_requests').update({ status: 'failed' }).eq('id', saved.id).eq('user_id', user.id);
      if (failureUpdateError) console.error('mytexture-assistant: could not mark request as failed', failureUpdateError.message);
    } catch (failureUpdateError) {
      console.error('mytexture-assistant: failed to update request status', failureUpdateError instanceof Error ? failureUpdateError.message : 'Error desconocido.');
    }
    return json({ message: error instanceof Error ? error.message : 'El asistente IA no está disponible ahora.' }, 502);
  }
});
