// Engineering engine: evaluates a design, solves a part to pass its checks,
// and resolves product level requirements into part loads (with interfaces between parts).
import { FAMILIES } from './families.js';
import { MATERIALS } from './materials.js';
import { volume, bbox } from './geom.js';
import { productById, allParts, modelSpec } from './catalog.js';

export const fam = (id) => FAMILIES[id];
export const mat = (k) => MATERIALS[k];

export function clampParam(f, p) {
  for (const d of f.params) {
    let v = p[d.k]; if (v == null || Number.isNaN(v)) continue;
    if (d.list) { if (!d.list.includes(v)) v = d.list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), d.list[0]); }
    else { v = Math.min(d.max, Math.max(d.min, v)); if (d.st) v = Math.round(v / d.st) * d.st; v = +v.toFixed(3); }
    p[d.k] = v;
  }
  return p;
}

export function evaluate(famId, params, req, matKey) {
  const f = fam(famId), m = mat(matKey || f.mat); const p = { ...params };
  if (f.norm) f.norm(p, req); clampParam(f, p);
  let checks = []; try { checks = f.checks(p, req, m); } catch (e) { checks = [{ id: 'err', name: 'Calculation error: ' + e.message, pass: false, value: 0, limit: 0, op: '<=', fix: {} }]; }
  let solids = []; try { solids = f.solids(p, req, m); } catch (e) { solids = []; }
  const vol = volume(solids); const mass = (vol * m.rho) / 1e9;
  return { params: p, checks, pass: checks.every((c) => c.pass), solids, mass, bbox: solids.length ? bbox(solids) : null, mat: m, matKey: matKey || f.mat };
}

// Engine solver: grows the parameters each failing check names, in standard steps, until all pass.
export function solve(famId, req, matKey, start) {
  const f = fam(famId), m = mat(matKey || f.mat);
  let p = start ? { ...start } : f.size(req, m); if (f.norm) f.norm(p, req); clampParam(f, p);
  const trace = []; const seen = new Set();
  for (let it = 0; it < 400; it++) {
    const ev = evaluate(famId, p, req, matKey); p = ev.params;
    const fails = ev.checks.filter((c) => !c.pass);
    if (it === 0 || fails.length === 0 || it % 10 === 0) trace.push({ it, failing: fails.map((c) => c.id), params: { ...p } });
    if (!fails.length) return { params: p, iterations: it, solved: true, trace };
    const dir = {};
    for (const c of fails) for (const [k, s] of Object.entries(c.fix || {})) { if (dir[k] == null) dir[k] = s; }
    let moved = false;
    for (const [k, s] of Object.entries(dir)) {
      const d = f.params.find((x) => x.k === k); if (!d || d.fixed) continue;
      const v = p[k];
      if (d.list) { const i = d.list.indexOf(v); const j = Math.max(0, Math.min(d.list.length - 1, i + (s > 0 ? 1 : -1))); if (j !== i) { p[k] = d.list[j]; moved = true; } }
      else {
        const step = Math.max(d.st || 1, Math.abs(v) * 0.04); let nv = v + (s > 0 ? step : -step);
        nv = s > 0 ? Math.ceil(nv / (d.st || 1)) * (d.st || 1) : Math.floor(nv / (d.st || 1)) * (d.st || 1);
        nv = Math.min(d.max, Math.max(d.min, +nv.toFixed(3))); if (nv !== v) { p[k] = nv; moved = true; }
      }
    }
    const key = JSON.stringify(p); if (!moved || seen.has(key)) return { params: p, iterations: it, solved: false, trace, stuck: fails.map((c) => c.id) }; seen.add(key);
  }
  return { params: p, iterations: 400, solved: false, trace };
}

// ---- product level: requirement resolution with interfaces
export function makeContext(productId, modelId, state) {
  const prod = productById(productId); const s = { ...modelSpec(prod, modelId), ...((state && state.spec) || {}) };
  const parts = allParts(prod, s); const cache = {};
  const ctx = { prod, s, parts, state: state || { parts: {} } };
  const stack = new Set();
  ctx.design = (partId) => { // designed params if user has a design, else the engine solution
    const st = ctx.state.parts && ctx.state.parts[partId];
    if (cache[partId]) return cache[partId];
    if (st && st.params) { // a stored design keeps its own sizes, but interface (fixed) sizes follow the parts it mates with
      const pt = parts.find((x) => x.id === partId); const f = pt && pt.fam && fam(pt.fam); if (!f || stack.has(partId)) return { params: st.params, mat: st.mat };
      stack.add(partId); let p = st.params;
      try { const fx = f.params.filter((d) => d.fixed); if (fx.length) { const sized = f.size(ctx.req(partId), mat(st.mat || pt.mat || f.mat)); p = { ...st.params }; for (const d of fx) if (sized[d.k] != null) p[d.k] = sized[d.k]; } } catch (e) { p = st.params; }
      stack.delete(partId); return (cache[partId] = { params: p, mat: st.mat });
    }
    const pt = parts.find((x) => x.id === partId); if (!pt || !pt.fam) return null;
    if (stack.has(partId)) return null; stack.add(partId);
    const r = ctx.req(partId); const matKey = pt.mat || fam(pt.fam).mat; const sol = solve(pt.fam, r, matKey);
    stack.delete(partId); cache[partId] = { params: sol.params, mat: matKey, solved: sol.solved }; return cache[partId];
  };
  ctx.L = (partId, k) => { const d = ctx.design(partId); return d ? d.params[k] : 0; };
  ctx.req = (partId) => {
    const pt = parts.find((x) => x.id === partId); const base = pt.req ? pt.req(s, ctx.L) : {};
    const ov = (ctx.state.parts && ctx.state.parts[partId] && ctx.state.parts[partId].reqOverride) || {};
    const r = { ...base, ...ov }; for (const k of Object.keys(r)) if (typeof r[k] === 'number') r[k] = +r[k].toFixed(4); return r;
  };
  ctx.part = (partId) => parts.find((x) => x.id === partId);
  ctx.links = (partId) => { // which other parts this part's requirements read
    const pt = ctx.part(partId); const used = []; if (!pt || !pt.req) return used;
    pt.req(s, (id, k) => { used.push({ id, k }); return ctx.L(id, k); }); return used;
  };
  return ctx;
}

export const fmt = (v, u) => {
  if (v == null || Number.isNaN(v)) return '';
  if (typeof v !== 'number') return String(v);
  const a = Math.abs(v); const s = a >= 1000 ? Math.round(v).toLocaleString('en-IN') : a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3);
  return u ? s + ' ' + u : s;
};
