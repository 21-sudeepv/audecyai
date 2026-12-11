// Cloudflare Pages Function: POST /api/lead
// Stores AI audit requests from audecyai.com.
// Optional bindings (Pages project > Settings > Bindings / Variables):
//   LEADS_DB      D1 database, table created with db/leads.sql
//   LEAD_WEBHOOK  URL that receives the lead as JSON (Slack, Google Apps Script, Zapier, etc.)
// With neither set the endpoint answers ok:false and the site offers a prefilled email instead.

const MAX = { name: 120, email: 160, company: 160, phone: 40, industry: 80, fleet: 40, notes: 2000, page: 120 };

function clean(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n); }
function list(v) { return (Array.isArray(v) ? v : []).slice(0, 15).map((x) => clean(x, 60)).filter(Boolean); }
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  const lead = {
    name: clean(b.name, MAX.name), email: clean(b.email, MAX.email), company: clean(b.company, MAX.company),
    phone: clean(b.phone, MAX.phone), industry: clean(b.industry, MAX.industry), fleet: clean(b.fleet, MAX.fleet),
    assets: list(b.assets), pains: list(b.pains), notes: clean(b.notes, MAX.notes), page: clean(b.page, MAX.page),
    created_at: new Date().toISOString(), country: (request.cf && request.cf.country) || '',
  };
  if (!lead.name || !lead.company || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return json({ ok: false, error: 'missing_fields' }, 422);

  let saved = false;
  if (env.LEADS_DB) {
    try {
      await env.LEADS_DB.prepare(
        'INSERT INTO leads (created_at,name,email,company,phone,industry,assets,fleet,pains,notes,page,country) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
      ).bind(lead.created_at, lead.name, lead.email, lead.company, lead.phone, lead.industry, lead.assets.join(', '), lead.fleet,
        lead.pains.join(', '), lead.notes, lead.page, lead.country).run();
      saved = true;
    } catch (e) { console.error('d1', e); }
  }
  if (env.LEAD_WEBHOOK) {
    try {
      const text = `New AI audit request: ${lead.name} (${lead.company}), ${lead.email} ${lead.phone}\nIndustry: ${lead.industry}\nAssets: ${lead.assets.join(', ')}\nFleet size: ${lead.fleet}\nPain points: ${lead.pains.join(', ')}\nNotes: ${lead.notes}`;
      const r = await fetch(env.LEAD_WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lead }) });
      saved = saved || r.ok;
    } catch (e) { console.error('webhook', e); }
  }
  return json({ ok: saved });
}

export function onRequest() { return json({ ok: false, error: 'method' }, 405); }
