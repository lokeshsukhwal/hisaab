// Supabase Edge Function: answers open-ended money questions with Claude.
// Only an aggregated summary (totals per category/month) is sent — never raw SMS.
// Deploy:  supabase functions deploy ask-hisaab
// Secret:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    // only signed-in users may use the AI
    const auth = req.headers.get('Authorization') ?? '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: cors });

    const { question, summary, persona } = await req.json();
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 500,
        system: `You are Hisaab, a friendly personal finance guide for an Indian ${persona}. Answer in 2-5 short sentences of simple English using ₹ and Indian number formatting. Use only the figures in the summary; if something isn't there, say so. Give practical, general guidance, not regulated investment advice.`,
        messages: [{ role: 'user', content: `My finances:\n${String(summary).slice(0, 6000)}\n\nQuestion: ${String(question).slice(0, 500)}` }],
      }),
    });
    const out = await res.json();
    const text = out?.content?.[0]?.text ?? 'Sorry, I could not answer that right now.';
    return new Response(JSON.stringify({ text }), { headers: { ...cors, 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: cors });
  }
});
