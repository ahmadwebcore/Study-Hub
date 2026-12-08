import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ success: false, message: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!authorization || !supabaseUrl || !supabaseAnonKey) {
    return json({ success: false, message: 'Authentication is required.' }, 401);
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return json({ success: false, message: 'Sign in to use the assistant.' }, 401);
  if (!geminiApiKey) return json({ success: false, message: 'The protected AI key is not configured on the server.' }, 503);

  let body: {
    action?: string;
    model?: string;
    systemInstruction?: string;
    contents?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  };
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: 'Invalid request body.' }, 400);
  }

  const model = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'].includes(body.model || '')
    ? body.model!
    : 'gemini-2.5-flash';
  const contents = body.action === 'test'
    ? [{ role: 'user' as const, parts: [{ text: 'Reply with OK.' }] }]
    : (Array.isArray(body.contents) ? body.contents : []).slice(-12).map((entry) => ({
        role: entry.role === 'model' ? 'model' as const : 'user' as const,
        parts: (Array.isArray(entry.parts) ? entry.parts : []).slice(0, 1).map((part) => ({
          text: String(part.text || '').slice(0, 12000),
        })),
      })).filter((entry) => entry.parts[0]?.text);

  if (body.action !== 'test' && (!contents.length || !body.systemInstruction)) {
    return json({ success: false, message: 'A prompt and assistant instructions are required.' }, 400);
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(body.action === 'test' ? {} : { systemInstruction: { parts: [{ text: String(body.systemInstruction).slice(0, 16000) }] } }),
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: body.action === 'test' ? 8 : 1500 },
      }),
    },
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    return json({ success: false, message: result?.error?.message || `AI provider returned HTTP ${response.status}.` }, 502);
  }

  const text = (result?.candidates?.[0]?.content?.parts || [])
    .map((part: { text?: string }) => part.text || '')
    .join('')
    .trim();
  if (!text) return json({ success: false, message: 'The AI provider returned an empty response.' }, 502);
  return json({ success: true, message: body.action === 'test' ? 'Protected Gemini connection is working.' : undefined, model, text });
});
