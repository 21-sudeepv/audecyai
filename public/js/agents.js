// Agents. Each agent is an LLM call with a role, the engine's data and a strict JSON reply.
// The engine checks every proposal: an agent cannot pass a check it has not passed.
// Transport: hosted site → POST /api/agent (API key stays on the server). Claude preview → claude.use('sample').
import { FAMILIES } from './core/families.js';
import { MATERIALS } from './core/materials.js';
import { evaluate, solve } from './core/engine.js';
import { decide } from './core/npi.js';

let MODE = null, MODEL = '', sampleFn = null;
export async function detect() {
  if (MODE) return { mode: MODE, model: MODEL };
  try { const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3000); const r = await fetch('api/health', { cache: 'no-store', signal: ctl.signal }); clearTimeout(t); if (r.ok) { const j = await r.json(); if (j && j.ok) { MODE = 'server'; MODEL = j.model || ''; return { mode: MODE, model: MODEL }; } } } catch (e) { /* not hosted */ }
  try { if (window.claude && window.claude.use) { const s = await Promise.race([window.claude.use('sample'), new Promise((res) => setTimeout(() => res(null), 9000))]); if (s) { sampleFn = s; MODE = 'claude'; MODEL = 'Claude'; return { mode: MODE, model: MODEL }; } } } catch (e) { /* none */ }
  MODE = 'engine'; return { mode: MODE, model: '' };
}
export const agentMode = () => MODE;

async function llm(system, user, maxTokens = 1800) {
  if (MODE === 'server') {
    const r = await fetch('api/agent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system, messages: [{ role: 'user', content: user }], max_tokens: maxTokens }) });
    if (!r.ok) throw new Error('Agent server ' + r.status + ': ' + (await r.text()).slice(0, 200)); const j = await r.json(); return j.text || '';
  }
  if (MODE === 'claude') { const r = await sampleFn([{ role: 'user', content: system + '\n\n' + user }], { modelTier: 'default', cache: false }); return r.text || ''; }
  throw new Error('No agent connection');
}
function parse(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('Agent reply had no JSON'); return JSON.parse(text.slice(a, b + 1)); }
async function ask(system, user, maxTokens) { const t = await llm(system, user, maxTokens); return parse(t); }

const ROLE = (who, job) => `You are the ${who} in the new product introduction (NPI) team of an engineering product company. ${job}
Rules: reply with one JSON object only, no prose outside it. Keep text fields short and plain, written for an engineer. Never invent test results. Units are SI with mm, N, kN, MPa unless stated.`;

const r3 = (v) => (typeof v === 'number' ? +v.toPrecision(4) : v);
const checksBrief = (checks) => checks.map((c) => ({ id: c.id, check: c.name, value: r3(c.value), limit: Array.isArray(c.limit) ? c.limit.map(r3) : r3(c.limit), unit: c.unit, op: c.op, pass: c.pass, fixes: c.fix }));

// ---------------------------------------------------------------- 1. requirements agent (product brief to spec)
export async function requirementsAgent(prod, modelId, brief) {
  const m = prod.models.find((x) => x.id === modelId) || prod.models[0];
  const sys = ROLE('requirements agent', 'You turn a customer brief into the product specification the engineering team designs to.');
  const user = `Product: ${prod.name}. Models we build: ${prod.models.map((x) => `${x.id} (${x.name}) ${JSON.stringify(x.v)}`).join('; ')}.
Spec fields: ${prod.spec.map((s) => `${s.k} = ${s.l} [${s.u}]`).join('; ')}.
Customer brief: """${brief}"""
Pick the closest model, then set every spec field the brief implies (numbers only). Keep fields the brief does not touch at that model's values.
Reply: {"model":"id","spec":{"field":number},"assumptions":["..."],"questions":["what you would ask the customer"]}`;
  const j = await ask(sys, user, 1200); const model = prod.models.find((x) => x.id === j.model) ? j.model : m.id; const base = prod.models.find((x) => x.id === model).v; const spec = {};
  for (const s of prod.spec) { const v = Number(j.spec && j.spec[s.k]); if (Number.isFinite(v) && v > 0 && v <= base[s.k] * 4 && v >= base[s.k] / 4) spec[s.k] = v; }
  return { model, spec, assumptions: (j.assumptions || []).slice(0, 6), questions: (j.questions || []).slice(0, 4) };
}

// ---------------------------------------------------------------- 2. load review agent
export async function loadAgent(prod, spec, part, req) {
  const f = FAMILIES[part.fam]; const sys = ROLE('loads and specification agent', 'You check that the load cases handed to a part are right for how the product is used, and correct them when they are not.');
  const user = `Product ${prod.name}, spec ${JSON.stringify(spec)}. Part: ${part.name} (${f.name}), sub assembly ${part.subName}, quantity ${part.qty}.
Requirements derived by the engine: ${JSON.stringify(f.req.map(([k, l, u]) => ({ k, l, u, v: r3(req[k]) })))}.
Change a value only if you have a clear engineering reason (duty, impact factor, standard). Stay within 0.5× to 2× of the engine value.
Reply: {"overrides":{"key":number},"notes":["reason per change or confirmation"]}`;
  const j = await ask(sys, user, 900); const ov = {};
  for (const [k, v] of Object.entries(j.overrides || {})) { const base = req[k]; const n = Number(v); if (typeof base === 'number' && Number.isFinite(n) && base !== 0 && n / base >= 0.5 && n / base <= 2) ov[k] = n; }
  return { overrides: ov, notes: (j.notes || []).slice(0, 5) };
}

// ---------------------------------------------------------------- 3. archive agent
export async function archiveAgent(part, req, cands, engine) {
  const sys = ROLE('archive and reuse agent', 'You search released designs before anything new is designed. Reuse saves tooling, PPAP and cost. You must respect status: superseded, PPAP failed, tooling scrapped, restricted and discontinued designs carry risks.');
  const rows = cands.map((c) => ({ pn: c.rec.pn, rev: c.rec.rev, programme: c.rec.prog, plant: c.rec.plant, year: c.rec.year, status: c.rec.status, note: c.rec.note, material: c.rec.mat, score: r3(c.score), allChecksPass: c.pass, failing: c.failing, interfacesMatch: c.imf === 1, interfaceMismatch: c.mism, massVsTarget: r3(c.massRatio), engineVerdict: c.verdict }));
  const user = `Part: ${part.name}. Requirements: ${JSON.stringify(req)}.
Candidates from the archive (checked by the engine under the new loads): ${JSON.stringify(rows)}.
Engine recommendation: ${engine.decision} ${engine.pn || ''}.
Decide reuse (as is), modify (start from a candidate and resize) or new. Reuse only a Released design that passes all checks and matches interfaces.
Reply: {"decision":"reuse|modify|new","pn":"part number or null","reasons":["..."],"warnings":["risks seen in the archive"]}`;
  const j = await ask(sys, user, 1000); let decision = ['reuse', 'modify', 'new'].includes(j.decision) ? j.decision : engine.decision; let pn = j.pn || null; const notes = [];
  const c = cands.find((x) => x.rec.pn === pn);
  if (decision !== 'new' && !c) { notes.push('Agent named a part number not in the list; engine choice kept.'); decision = engine.decision; pn = engine.pn; }
  else if (decision === 'reuse' && !(c.verdict === 'reuse')) { notes.push(`Engine overruled reuse of ${pn}: it does not pass every check or interface, set to modify.`); decision = 'modify'; }
  return { decision, pn: decision === 'new' ? null : pn, reasons: (j.reasons || []).slice(0, 4), warnings: (j.warnings || []).slice(0, 4), notes };
}

// ---------------------------------------------------------------- 4. design agent (iterates with the engine as its calculator)
export async function designAgent(part, req, start, matKey, onStep) {
  const f = FAMILIES[part.fam]; const mats = f.mats.map((k) => ({ key: k, name: MATERIALS[k].name, Sy: MATERIALS[k].Sy, rho: MATERIALS[k].rho, costPerKg: MATERIALS[k].cost }));
  const sys = ROLE('design agent', 'You size a part. The engine is your calculator: you propose parameters, it returns every check. Aim: all checks pass with low mass and cost, standard sizes, and sensible proportions a manufacturing engineer would accept.');
  let p = { ...start }, mk = matKey; let ev = evaluate(part.fam, p, req, mk); const trace = [{ round: 0, params: ev.params, mat: mk, pass: ev.pass, mass: ev.mass, note: 'Starting point' }]; onStep && onStep(trace[0], ev);
  const hist = [];
  for (let round = 1; round <= 5; round++) {
    const user = `Part: ${part.name} (${f.name}). Requirements: ${JSON.stringify(req)}.
Parameters (fixed ones are interfaces, do not change): ${JSON.stringify(f.params.map((d) => ({ k: d.k, label: d.l, unit: d.u, min: d.min, max: d.max, step: d.st, list: d.list, fixed: !!d.fixed })))}.
Materials allowed: ${JSON.stringify(mats)}.
Current: material ${mk}, params ${JSON.stringify(ev.params)}, mass ${ev.mass.toFixed(3)} kg.
Engine checks: ${JSON.stringify(checksBrief(ev.checks))}.
Earlier rounds: ${JSON.stringify(hist)}.
${ev.pass ? 'All checks pass. Trim mass if a margin is large, or reply done.' : 'Fix the failing checks. The fixes field says which parameter helps (+1 grow, −1 shrink).'}
Reply: {"params":{"k":number},"mat":"key","rationale":"one or two sentences","done":true|false}`;
    let j; try { j = await ask(sys, user, 1200); } catch (e) { trace.push({ round, error: e.message }); break; }
    const np = { ...ev.params }; for (const d of f.params) if (!d.fixed && j.params && Number.isFinite(Number(j.params[d.k]))) np[d.k] = Number(j.params[d.k]);
    const nm = f.mats.includes(j.mat) ? j.mat : mk; const nev = evaluate(part.fam, np, req, nm);
    const accepted = nev.pass || !ev.pass || nev.mass <= ev.mass * 1.001; // never accept a step that breaks a passing design
    const step = { round, params: nev.params, mat: nm, pass: nev.pass, mass: nev.mass, note: j.rationale || '', failing: nev.checks.filter((c) => !c.pass).map((c) => c.name), accepted: accepted && !(ev.pass && !nev.pass) };
    trace.push(step); hist.push({ round, params: nev.params, mat: nm, pass: nev.pass, failing: step.failing });
    if (step.accepted) { ev = nev; p = nev.params; mk = nm; }
    onStep && onStep(step, ev);
    if (j.done && ev.pass) break;
  }
  let finishedBy = 'agent';
  if (!ev.pass) { const s = solve(part.fam, req, mk, ev.params); ev = evaluate(part.fam, s.params, req, mk); finishedBy = 'engine'; trace.push({ round: trace.length, params: ev.params, mat: mk, pass: ev.pass, mass: ev.mass, note: 'Agent left checks failing, engine solver completed the sizing from its last proposal.' }); onStep && onStep(trace[trace.length - 1], ev); }
  return { params: ev.params, mat: mk, trace, finishedBy, pass: ev.pass };
}

// ---------------------------------------------------------------- 5. DFM agent
export async function dfmAgent(part, ev, findings) {
  const f = FAMILIES[part.fam]; const sys = ROLE('manufacturing engineer (DFM)', 'You review whether the part can be made well, and decide each finding: accept, change the design, or change the process.');
  const user = `Part ${part.name} (${f.name}), material ${ev.mat.name}, process ${f.proc}, params ${JSON.stringify(ev.params)}, mass ${ev.mass.toFixed(2)} kg.
Findings: ${JSON.stringify(findings)}.
For design changes give new parameter values (non fixed params only); the engine will recheck strength.
Reply: {"dispositions":[{"id":"finding id","action":"accept|design|process","note":"..."}],"paramChanges":{"k":number},"summary":"..."}`;
  const j = await ask(sys, user, 1100); const disp = {}; for (const d of j.dispositions || []) if (findings.find((x) => x.id === d.id) && ['accept', 'design', 'process'].includes(d.action)) disp[d.id] = { action: d.action, note: d.note || '', by: 'agent' };
  const ch = {}; for (const d of f.params) if (!d.fixed && j.paramChanges && Number.isFinite(Number(j.paramChanges[d.k]))) ch[d.k] = Number(j.paramChanges[d.k]);
  return { disp, paramChanges: ch, summary: j.summary || '' };
}

// ---------------------------------------------------------------- 6. DFA agent
export async function dfaAgent(sub, res) {
  const sys = ROLE('assembly engineer (DFA)', 'You use Boothroyd Dewhurst thinking: fewer parts, easier handling and insertion, fewer fasteners.');
  const user = `Sub assembly ${sub.name}. Parts and times: ${JSON.stringify(res.rows.map((r) => ({ part: r.name, qty: r.qty, handling_s: r3(r.th), insertion_s: r3(r.ti), theoreticalMinimum: r.essential, why: r.why })))}. Assembly efficiency ${(res.eff * 100).toFixed(1)}%.
Give the redesigns worth doing, most valuable first, each with the time it saves.
Reply: {"suggestions":[{"idea":"...","saves_s":number,"effort":"low|medium|high"}],"comment":"..."}`;
  const j = await ask(sys, user, 900); return { suggestions: (j.suggestions || []).slice(0, 5), comment: j.comment || '' };
}

// ---------------------------------------------------------------- 7. process agent
export async function processAgent(part, ev, ops, plant) {
  const sys = ROLE('process planning agent', 'You map each operation to a machine in this plant, resolve capability gaps (alternate machine or outsource), and give the make or buy call.');
  const user = `Part ${part.name}, envelope ${JSON.stringify(ev.bbox && { dia: r3(Math.max(ev.bbox.dx, ev.bbox.dy)), length: r3(ev.bbox.dz) })}, mass ${ev.mass.toFixed(2)} kg, material ${ev.mat.name}.
Routing: ${JSON.stringify(ops.map((o) => ({ no: o.no, op: o.op, machine: o.mcName, minutes: o.min, gap: o.gap, why: o.why, outsourced: o.out })))}.
Plant machines: ${JSON.stringify(plant.map((m) => ({ key: m.k, name: m.name, rateRsPerHour: m.rate, envelope: m.env })))}.
Reply: {"decisions":[{"no":number,"action":"keep|alternate|outsource","machine":"key if alternate","note":"..."}],"makeOrBuy":"make|buy|make with outsourced ops","summary":"..."}`;
  const j = await ask(sys, user, 1100); const dec = {}; for (const d of j.decisions || []) { const o = ops.find((x) => x.no === d.no); if (!o) continue; if (d.action === 'alternate' && !plant.find((m) => m.k === d.machine)) continue; if (['keep', 'alternate', 'outsource'].includes(d.action)) dec[d.no] = { action: d.action, machine: d.machine, note: d.note || '', by: 'agent' }; }
  return { dec, makeOrBuy: j.makeOrBuy || '', summary: j.summary || '' };
}

// ---------------------------------------------------------------- 8. cost agent
export async function costAgent(part, ev, cost, qtyPerProduct) {
  const sys = ROLE('cost engineer', 'You review a should cost and name the levers that reduce it without weakening the design.');
  const user = `Part ${part.name}, ${ev.mat.name}, ${ev.mass.toFixed(2)} kg, ${qtyPerProduct} per product, ${cost.annual} per year.
Should cost per piece (Rs): ${JSON.stringify({ material: r3(cost.material), grossKg: r3(cost.gross), machining: r3(cost.machining), outsourced: r3(cost.outsourced), toolingPerPiece: r3(cost.toolPer), toolingTotal: r3(cost.tooling), overhead: r3(cost.overhead), margin: r3(cost.margin), total: r3(cost.total) })}.
Reply: {"levers":[{"lever":"...","saving_pct":number}],"comment":"..."}`;
  const j = await ask(sys, user, 800); return { levers: (j.levers || []).slice(0, 5), comment: j.comment || '' };
}

// ---------------------------------------------------------------- 9. quality agent
export async function qualityAgent(part, ev, dfmeaRows, pfmeaRows) {
  const sys = ROLE('quality engineer', 'You complete the design FMEA and process FMEA using AIAG VDA action priority, add failure modes the baseline missed, and set actions for high and medium priority rows.');
  const user = `Part ${part.name}, material ${ev.mat.name}, checks ${JSON.stringify(checksBrief(ev.checks).map((c) => ({ check: c.check, pass: c.pass, value: c.value, limit: c.limit })))}.
DFMEA: ${JSON.stringify(dfmeaRows.map((r, i) => ({ i, fn: r.fn, mode: r.mode, S: r.S, O: r.O, D: r.D, AP: r.ap })))}.
PFMEA: ${JSON.stringify(pfmeaRows.map((r, i) => ({ i, op: r.op, mode: r.mode, S: r.S, O: r.O, D: r.D, AP: r.ap })))}.
Reply: {"actions":[{"table":"D|P","i":number,"action":"..."}],"extraRows":[{"table":"D|P","fn":"function or operation","mode":"...","eff":"effect","cause":"...","S":1-10,"O":1-10,"D":1-10,"ctrl":"current control"}],"specialCharacteristics":["..."]}`;
  const j = await ask(sys, user, 1400); const ok = (n) => Number.isInteger(+n) && +n >= 1 && +n <= 10;
  const extra = (j.extraRows || []).filter((r) => ok(r.S) && ok(r.O) && ok(r.D) && r.mode).slice(0, 4).map((r) => ({ ...r, S: +r.S, O: +r.O, D: +r.D, by: 'agent' }));
  return { actions: (j.actions || []).slice(0, 10), extra, sc: (j.specialCharacteristics || []).slice(0, 6) };
}

// ---------------------------------------------------------------- 10. release agent (gate review)
export async function releaseAgent(part, summary) {
  const sys = ROLE('engineering review board chair', 'You run the design release gate. Be strict: a part with open issues does not go.');
  const user = `Part ${part.name}. Package summary: ${JSON.stringify(summary)}.
Reply: {"ready":true|false,"blockers":["..."],"summary":"three sentences for the approver"}`;
  const j = await ask(sys, user, 700); return { ready: !!j.ready && summary.gate.every((g) => g.ok), blockers: (j.blockers || []).slice(0, 6), summary: j.summary || '' };
}

export { decide };
