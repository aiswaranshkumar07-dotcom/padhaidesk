// Cloudflare Worker: serves the website and handles /api/ai with the secret key.
async function handleAI(request, env) {
  let b;
  try { b = await request.json(); } catch { return new Response('bad request', { status: 400 }); }
  const prompt = String(b.prompt || '').slice(0, 4000);
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 4)
    .filter(s => /^data:image\/jpeg;base64,/.test(s) && s.length < 1500000);
  if (!prompt) return new Response('bad request', { status: 400 });
  if (!env.GEMINI_API_KEY) return Response.json({ error: 'GEMINI_API_KEY is missing. Add it as a secret in Settings > Variables and Secrets, then redeploy.' }, { status: 500 });
  const parts = [{ text: prompt }, ...imgs.map(s => ({ inline_data: { mime_type: 'image/jpeg', data: s.split(',')[1] } }))];
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts }] })
  });
  if (r.status === 429) return new Response('limit', { status: 429 });
  if (!r.ok) { let m = ''; try { m = (await r.json()).error.message; } catch {} return Response.json({ error: 'Gemini said: ' + String(m || r.status).slice(0, 200) }, { status: 502 }); }
  const d = await r.json();
  const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  return Response.json({ text });
}
export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.pathname === '/api/ai') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return handleAI(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
