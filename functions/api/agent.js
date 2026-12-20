// POST /api/agent  {system, messages:[{role,content}], max_tokens}  ->  {text, model}
import { json, provider } from './_shared.js';
const HITS = new Map(); // light per isolate limiter; add a Cloudflare rate limiting rule for real protection
export async function onRequestPost({ request, env }) {
  const pv = provider(env); if (!pv.ok) return json({ error: 'Agent provider not configured' }, 503);
  const origin = request.headers.get('origin'); const host = new URL(request.url).host;
  if (origin && new URL(origin).host !== host && !(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).includes(origin)) return json({ error: 'Origin not allowed' }, 403);
  const ip = request.headers.get('cf-connecting-ip') || 'x'; const now = Date.now(); const h = (HITS.get(ip) || []).filter((t) => now - t < 60000); if (h.length >= Number(env.RATE_PER_MIN || 30)) return json({ error: 'Too many agent calls, wait a minute' }, 429); h.push(now); HITS.set(ip, h);
  if (env.LIMITS) { // daily limits per visitor and for the whole site, kept in KV
    const day = new Date().toISOString().slice(0, 10), k1 = `ip:${day}:${ip}`, k2 = `all:${day}`; const [a, c] = await Promise.all([env.LIMITS.get(k1), env.LIMITS.get(k2)]);
    if (+a >= +(env.PER_VISITOR_DAY || 150)) return json({ error: "Today's limit for the AI agents is reached. The engine still runs every gate; come back tomorrow for the agents." }, 429);
    if (+c >= +(env.PER_SITE_DAY || 3000)) return json({ error: 'The AI agents are busy today. The engine still runs every gate.' }, 429);
    await Promise.all([env.LIMITS.put(k1, String(+a + 1), { expirationTtl: 172800 }), env.LIMITS.put(k2, String(+c + 1), { expirationTtl: 172800 })]);
  }
  const raw = await request.text(); if (raw.length > 80000) return json({ error: 'Request too large' }, 413);
  let body; try { body = JSON.parse(raw); } catch { return json({ error: 'Bad JSON' }, 400); }
  const system = String(body.system || '').slice(0, 6000); const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-6).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 60000) }));
  if (!messages.length) return json({ error: 'No messages' }, 400); const max = Math.min(2400, Math.max(200, Number(body.max_tokens) || 1500));
  try {
    if (pv.p === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: pv.model, max_tokens: max, system, messages }) });
      const j = await r.json(); if (!r.ok) return json({ error: (j.error && j.error.message) || 'Provider error' }, 502);
      return json({ text: (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''), model: pv.model });
    }
    const r = await fetch((env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.OPENAI_API_KEY }, body: JSON.stringify({ model: pv.model, max_completion_tokens: max, messages: [{ role: 'system', content: system }, ...messages] }) });
    const j = await r.json(); if (!r.ok) return json({ error: (j.error && j.error.message) || 'Provider error' }, 502);
    return json({ text: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '', model: pv.model });
  } catch (e) { return json({ error: 'Agent call failed' }, 502); }
}
