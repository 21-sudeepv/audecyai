import { json, provider } from './_shared.js';
export const onRequestGet = ({ env }) => { const pv = provider(env); return json({ ok: pv.ok, provider: pv.p || null, model: pv.ok ? pv.model : null }); };
