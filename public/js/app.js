// Audecy NPI Workbench: one engineering workbench for every product and part.
// Gates on the left, the product structure under them, the working page in the middle, status along the bottom.
import { INDUSTRIES, PRODUCTS, productById, allParts, modelSpec } from './core/catalog.js';
import { FAMILIES } from './core/families.js';
import { MATERIALS } from './core/materials.js';
import { makeContext, evaluate, solve, fmt } from './core/engine.js';
import { buildArchive, archiveSearch, decide, dfm, processPlan, shouldCost, dfa, dfmea, pfmea, controlPlan, gate, addToArchive, PLANT, ap, USABLE } from './core/npi.js';
import { makeDrawing, toDXF, assemblySheet } from './core/drawing.js';
import { stepFaceted, creosonScript, familyTable, creoName } from './core/cadexport.js';
import { Viewer, LOOK, lookFor, geometriesFor } from './viewer.js';
import { CadWorkspace } from './cad.js';
import { fillThumbs, thumb } from './thumbs.js';
import { ASSEMBLIES, assembliesFor, evalAssembly, envFor, resolveAssembly } from './core/assembly.js';
import * as AG from './agents.js';

const $ = (s, el = document) => el.querySelector(s); const main = $('#main');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = (v) => 'Rs ' + Math.round(v).toLocaleString('en-IN');
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const p4 = (v) => (typeof v === 'number' ? +(+v).toPrecision(4) : v);
function toast(m, ms = 2800) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }

// ------------------------------------------------------------------ store
const KEY = 'audecy.npistudio.v1'; let S = { prods: {}, released: [] };
try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.prods) S = j; } catch (e) { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
const pstate = (prod, model) => (S.prods[prod + '/' + model] = S.prods[prod + '/' + model] || { spec: {}, parts: {} });
const partState = (prod, model, id) => { const ps = pstate(prod, model); return (ps.parts[id] = ps.parts[id] || { log: [] }); };
for (const r of S.released || []) addToArchive(r);
let LOGO = 'img/logo.png'; fetch('img/logo.png').then((r) => r.blob()).then((b) => { const fr = new FileReader(); fr.onload = () => (LOGO = fr.result); fr.readAsDataURL(b); }).catch(() => {});

// ------------------------------------------------------------------ files
async function download(name, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  try { if (window.claude && window.claude.use) { const d = await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 1500))]); if (d) { await d.save({ filename: name, data: blob }); return; } } } catch (e) { /* fall back */ }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
async function svgToPdf(svg) {
  const J = window.jspdf && window.jspdf.jsPDF; if (!J) throw new Error('PDF library not loaded');
  const doc = new J({ orientation: 'landscape', unit: 'mm', format: 'a3' }); const el = new DOMParser().parseFromString(svg.replace(' width="420mm" height="297mm"', ''), 'image/svg+xml').documentElement;
  const holder = document.createElement('div'); holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:420mm;height:297mm'; holder.appendChild(el); document.body.appendChild(holder);
  try { if (doc.svg) await doc.svg(el, { x: 0, y: 0, width: 420, height: 297 }); else await window.svg2pdf.svg2pdf(el, doc, { x: 0, y: 0, width: 420, height: 297 }); } finally { holder.remove(); }
  return doc.output('blob');
}
const csv = (rows) => rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');

// ------------------------------------------------------------------ agents
let AGENT = { mode: 'engine', model: '' };
const live = () => AGENT.mode !== 'engine';
const who = () => (AGENT.mode === 'server' ? AGENT.model || 'AI model' : AGENT.mode === 'claude' ? 'Claude' : 'Engine');
AG.detect().then((a) => { AGENT = a; $('#connbtn').textContent = live() ? 'Connected: ' + who() : 'Connection'; render(); });

// ------------------------------------------------------------------ part bundle
function bundle(prodId, modelId, partId) {
  const ps = pstate(prodId, modelId); const ctx = makeContext(prodId, modelId, ps); const pt = ctx.part(partId); if (!pt || !pt.fam) return null;
  const st = partState(prodId, modelId, partId); const f = FAMILIES[pt.fam]; const req = ctx.req(partId);
  const d = ctx.design(partId); const matKey = st.mat || (d && d.mat) || pt.mat || f.mat; const params = d.params;
  const ev = evaluate(pt.fam, params, req, matKey); const prod = ctx.prod; const mdl = prod.models.find((m) => m.id === modelId);
  return { ctx, prod, mdl, pt, st, f, req, ev, matKey, annual: (ctx.s.vol || 100) * pt.qty };
}
function downstream(b) {
  const findings = dfm(b.pt.fam, b.ev, b.req); let ops = processPlan(b.pt.fam, b.ev, b.req); const dec = b.st.procDec || {};
  ops = ops.map((o) => { const d = dec[o.no]; if (!d) return o; if (d.action === 'outsource') return { ...o, out: true, gap: false, mcName: 'Outsourced: ' + o.mcName, rs: (o.rs || 0) + (o.min / 60) * 2200 * 1.25 + 150, note: d.note }; if (d.action === 'alternate') { const m = PLANT.find((x) => x.k === d.machine); return m ? { ...o, mc: m.k, mcName: m.name, gap: false, why: '', note: d.note } : o; } return o; });
  const cost = shouldCost(b.pt.fam, b.ev, ops, b.annual);
  const dR = dfmea(b.pt.fam, b.ev).concat((b.st.qualExtra || []).filter((r) => r.table === 'D').map((r) => ({ fn: r.fn, mode: r.mode, eff: r.eff, cause: r.cause, S: r.S, O: r.O, D: r.D, rpn: r.S * r.O * r.D, ap: ap(r.S, r.O, r.D), ctrl: r.ctrl, action: '', by: 'agent' })));
  const pR = pfmea(ops).concat((b.st.qualExtra || []).filter((r) => r.table === 'P').map((r) => ({ no: '', op: r.fn, mode: r.mode, S: r.S, O: r.O, D: r.D, rpn: r.S * r.O * r.D, ap: ap(r.S, r.O, r.D), ctrl: r.ctrl, by: 'agent' })));
  for (const a of b.st.qualActions || []) { const t = a.table === 'P' ? pR : dR; if (t[a.i]) t[a.i].action = a.action; }
  return { findings, ops, cost, dR, pR, cp: controlPlan(b.pt.fam, b.ev, ops) };
}
function logIt(st, agent, msg, by) { st.log = st.log || []; st.log.unshift({ t: Date.now(), agent, by: by || who(), msg }); st.log = st.log.slice(0, 80); save(); }
const pnOf = (b) => (b.st.released ? b.st.released.pn : `${b.prod.code}${b.mdl.id.replace(/\D/g, '')}-${b.pt.id.toUpperCase().slice(0, 10)}`);

// ------------------------------------------------------------------ route: #/prod/model/part/gate
const GATES = [['g1', 'Brief and spec'], ['g2', 'Archive search'], ['g3', 'Part decisions'], ['g4', 'Part design'], ['g5', 'Assembly and drawing'], ['g6', 'CAD model'], ['g7', 'DFM and DFA'], ['g8', 'Creo link'], ['g9', 'Plant fit and process'], ['g10', 'Cost and quote'], ['g11', 'FMEA, PFMEA, SOPs'], ['g12', 'Release']];
const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean); return { prod: p[0], model: p[1], part: p[2], gate: p[3] || 'g1' }; };
const go = (prod, model, part, g) => { location.hash = `#/${prod}/${model}/${part}/${g || route().gate || 'g1'}`; };
window.addEventListener('hashchange', render);
let CUR = null, viewer = null, CAD = null; const CADMSG = {};
function teardown() { if (viewer) { viewer.dispose(); viewer = null; } if (CAD) { CAD.dispose(); CAD = null; } }

function gateDone(b, g) { const st = b.st; const D = () => downstream(b); return { g1: !!st.reqDone, g2: !!st.decision, g3: !!st.bomDone, g4: !!st.params && b.ev.pass, g5: !!st.drawingDone, g6: !!st.cadDone, g7: !!st.dfmDone && !!st.dfaDone, g8: !!st.creoDone, g9: !!st.procDone && !D().ops.some((o) => o.gap), g10: !!st.costDone, g11: !!st.qualDone, g12: !!st.released }[g]; }

// ------------------------------------------------------------------ shell render
function render() {
  teardown(); const R = route();
  const b = R.prod ? bundle(R.prod, R.model, R.part) : null; CUR = b;
  renderCrumb(R, b); renderGates(R, b); renderTree(R, b); renderStatus(b);
  main.scrollTop = 0;
  if (!b) return renderProjects();
  const fn = PAGES[R.gate] || PAGES.g1; main.innerHTML = fn(b); if (fn.after) fn.after(b);
  fillThumbs(main, thumbGetter);
}
function renderCrumb(R, b) {
  const prod = b ? b.prod : null;
  $('#crumb').innerHTML = b ? `<span>Project <b>NPI-${b.prod.code}${b.mdl.id.replace(/\D/g, '')}-2026</b></span>
    <label>Product <select id="selprod">${PRODUCTS.map((p) => `<option value="${p.id}" ${p.id === prod.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Model <select id="selmodel">${prod.models.map((m) => `<option value="${m.id}" ${m.id === b.mdl.id ? 'selected' : ''}>${esc(m.id)}</option>`).join('')}</select></label>
    <span>Part <b>${esc(pnOf(b))}</b></span><span>Archive <b>${buildArchive().length.toLocaleString('en-IN')}</b></span>`
    : `<span>Project <b>New</b></span><span>Archive <b>${buildArchive().length.toLocaleString('en-IN')}</b></span>`;
  const sp = $('#selprod'), sm = $('#selmodel');
  if (sp) sp.onchange = () => { const p = productById(sp.value); const m = p.models[1] || p.models[0]; go(p.id, m.id, firstPart(p, m.id), 'g1'); };
  if (sm) sm.onchange = () => { const p = productById(R.prod); const ok = allParts(p, modelSpec(p, sm.value)).some((x) => x.id === R.part && x.fam); go(R.prod, sm.value, ok ? R.part : firstPart(p, sm.value)); };
}
const firstPart = (p, m) => (allParts(p, modelSpec(p, m)).find((x) => x.fam) || {}).id;
function renderGates(R, b) {
  $('#gates').innerHTML = GATES.map(([g, l], i) => `<button class="gate ${b && R.gate === g ? 'on' : ''}" data-g="${g}" ${b ? '' : 'disabled'}><span class="gc">G${i + 1}</span>${l}${b && gateDone(b, g) ? '<span class="gd">✓</span>' : ''}</button>`).join('');
  $('#gates').onclick = (e) => { const x = e.target.closest('[data-g]'); if (x && b) go(R.prod, R.model, R.part, x.dataset.g); };
}
function renderTree(R, b) {
  const t = $('#tree'); if (!b) { t.innerHTML = '<div class="hint" style="padding:0 16px">Open a project to see its parts.</div>'; return; }
  const ps = pstate(b.prod.id, b.mdl.id); const parts = b.ctx.parts;
  const asms = assembliesFor(b.prod.id); const curAsm = R.gate === 'g5' && asmFor(b) ? asmFor(b).asm.id : '';
  t.innerHTML = `<div class="tsub" style="color:var(--ink)">${esc(b.prod.name)} ${esc(b.mdl.id)}</div>` + (asms.length ? `<div class="tsub">Assemblies</div>` + asms.map((a) => `<button class="tpart tasm ${a.id === curAsm ? 'on' : ''}" data-asm="${a.id}"><i class="sq"></i>${esc(a.name)} <span class="count">${new Set(a.members).size}</span></button>`).join('') : '') + `<div class="tsub" style="margin-top:6px;color:var(--ink)">Parts</div>` + b.prod.subs.map((sub) => { const items = parts.filter((p) => p.sub === sub.id); if (!items.length) return ''; return `<div class="tsub">${esc(sub.name)}</div>` + items.map((p) => { if (!p.fam) return `<div class="tpart buy"><i class="sd"></i>${esc(p.name)}</div>`; const st = ps.parts[p.id]; const cls = st && st.released ? 'rel' : st && (st.params || st.decision) ? 'wip' : ''; return `<button class="tpart ${p.id === b.pt.id ? 'on' : ''}" data-p="${p.id}"><i class="sd ${cls}"></i>${esc(p.name)}${p.qty > 1 ? ` <span class="count">×${p.qty}</span>` : ''}</button>`; }).join(''); }).join('');
  t.onclick = (e) => { const a = e.target.closest('[data-asm]'); if (a) { const asm = ASSEMBLIES.find((z) => z.id === a.dataset.asm); ASEL[R.prod] = asm.id; const tgt = asm.members.includes(R.part) ? R.part : asm.key; if (tgt === R.part && R.gate === 'g5') render(); else go(R.prod, R.model, tgt, 'g5'); return; } const x = e.target.closest('[data-p]'); if (x) go(R.prod, R.model, x.dataset.p); };
}
function renderStatus(b) {
  const s = $('#status'); if (!b) { s.innerHTML = `<span>Agents <b>${live() ? esc(who()) : 'Not connected'}</b></span>`; return; }
  const D = downstream(b); const fails = b.ev.checks.filter((c) => !c.pass).length; const warns = D.findings.filter((f) => f.sev !== 'info').length; const gaps = D.ops.filter((o) => o.gap).length; const d = b.st.decision;
  s.innerHTML = `<span class="${fails ? 'bad' : ''}">Checks <b>${b.ev.checks.length - fails}/${b.ev.checks.length}</b></span><span class="${warns ? 'warn' : ''}">DFM warnings <b>${warns}</b></span><span>Verdict <b>${d ? esc(d.decision[0].toUpperCase() + d.decision.slice(1)) : 'Open'}</b></span><span>Mass <b>${fmt(b.ev.mass)} kg</b></span><span class="${gaps ? 'warn' : ''}">Plant gaps <b>${gaps}</b></span><span>Price <b>${rs(D.cost.total)}</b></span><span class="grow"></span><span>Agents <b>${live() ? esc(who()) : 'Not connected'}</b></span><button class="linkbtn" id="actbtn">Activity (${(b.st.log || []).length})</button>`;
  $('#actbtn').onclick = () => dialog('Activity', (b.st.log || []).length ? `<ul class="logl">${b.st.log.map((l) => `<li><span class="count">${new Date(l.t).toLocaleTimeString()} · ${esc(l.by)}</span><br><b>${esc(l.agent)}</b>: ${esc(l.msg)}</li>`).join('')}</ul>` : '<p class="hint">No activity yet for this part.</p>');
}
function dialog(title, body) { const o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = `<div class="dialog"><div class="panelhead"><h2>${esc(title)}</h2><button class="btn" data-x>Close</button></div><div class="panelbody">${body}</div></div>`; o.onclick = (e) => { if (e.target === o || e.target.closest('[data-x]')) o.remove(); }; document.body.appendChild(o); return o; }
$('#connbtn').onclick = () => dialog('Agent connection', AGENT.mode === 'server' ? `<p>Connected through the server. Model <b>${esc(AGENT.model)}</b>. The API key stays on the server and never reaches this page.</p>` : AGENT.mode === 'claude' ? '<p>Agents run on Claude in this preview. You approve the connection the first time an agent runs.</p><p class="hint">On npi.audecyai.com the agents run through the server with Audecy\'s key (Anthropic or OpenAI).</p>' : '<p>No agent connection. Every gate still works on engine rules, and every number is still checked.</p><p class="hint">Host with the server function and an API key, or open this page in Claude, to run the agents.</p>');

// ------------------------------------------------------------------ helpers for pages
const head = (b, g, desc, actions = '') => { const i = GATES.findIndex((x) => x[0] === g); const nx = GATES[i + 1]; return `<div class="pagehead"><div><h1>${GATES[i][1]}</h1><p>${desc}</p></div><div class="actions">${actions}${g === 'g1' ? `<button class="btn" data-a="runall" ${live() ? '' : 'disabled title="Connect the agents first"'}>Run all agents</button>` : ''}${nx ? `<button class="btn" data-a="next" data-g="${g}">Next gate</button>` : ''}</div></div>`; };
const panel = (title, body, o = {}) => `<div class="panel ${o.cls || ''}"><div class="panelhead"><h2>${title}</h2>${o.right || ''}</div><div class="panelbody">${body}</div></div>`;
const agentPanel = (name, desc, btns, out) => `<div class="panel agentpanel"><div class="panelhead"><h2>${name}</h2><span class="count">${live() ? 'Ready' : 'Offline'}</span></div><div class="panelbody agent"><p class="hint" style="margin:0">${desc}</p><div class="arow">${btns}</div>${out || ''}${live() ? '' : '<p class="hint" style="margin:0">No agent connection. Engine rules fill this gate; open <b>Connection</b> at the top for how to connect.</p>'}</div></div>`;
const runBtn = (a, label, primary = true) => `<button class="btn ${primary ? 'primary' : ''}" data-a="${a}" ${live() ? '' : 'disabled'}>${label}</button>`;
const tagOf = (k, t) => `<span class="tag t-${k}">${esc(t)}</span>`;
const thumbGetter = (key) => { if (key.startsWith('asm:')) { const [, id, p, m] = key.split(':'); const r = asmEval(p, m, ASSEMBLIES.find((a) => a.id === id)); return { solids: { items: r.items, view: r.view }, matKey: null }; } const [p, m, id] = key.split('/'); const b = bundle(p, m, id); return { solids: b.ev.solids, matKey: b.matKey }; };
const HERO = { excavator: 'hlink', truck: 'fhub', tractor: 'bullgear', cylinder: 'gland', pump: 'impeller', conveyor: 'drivepulley', elevator: 'sheave', drone: 'tank', crane: 'girder', wind: 'mainshaft', bogie: 'wheel' };

// ------------------------------------------------------------------ project picker
function renderProjects() {
  main.innerHTML = `<div class="landing"><div class="pagehead"><div><h1>New NPI project</h1><p>Choose the product. Whole assemblies are designed together, like the boom and arm of an excavator or a truck chassis, and every part of them runs through the twelve gates: brief, archive, part decisions, design, assembly and drawing, CAD, DFM and DFA, Creo, plant fit, cost, FMEA and release. At the design gate each part offers two to four design options, built to different client requirements.</p></div></div>
  ${INDUSTRIES.map((ind) => `<div class="panel"><div class="panelhead"><h2>${esc(ind.name)}</h2><span class="count">${esc(ind.blurb)}</span></div><div class="panelbody"><div class="pgrid">${PRODUCTS.filter((p) => p.ind === ind.id).map((p) => { const m = p.models[1] || p.models[0]; const nOpt = Math.min(4, p.models.length); return `<button class="pcard" data-p="${p.id}" data-m="${m.id}"><div class="im"><img data-thumb="${assembliesFor(p.id)[0] ? `asm:${assembliesFor(p.id)[0].id}:${p.id}:${m.id}` : `${p.id}/${m.id}/${HERO[p.id]}`}" alt=""></div><div class="t"><b>${esc(p.name)}</b><span>${assembliesFor(p.id).length ? `${esc(assembliesFor(p.id).map((a, i) => (i ? a.name.toLowerCase() : a.name)).join(', '))} · ` : ''}${nOpt > 1 ? `${nOpt} design options at the design gate` : esc(m.name)}</span></div></button>`; }).join('')}</div></div></div>`).join('')}</div>`;
  fillThumbs(main, thumbGetter);
  main.onclick = (e) => { const c = e.target.closest('.pcard'); if (c) { const p = productById(c.dataset.p); const a0 = assembliesFor(p.id)[0]; go(p.id, c.dataset.m, a0 ? a0.key : HERO[p.id] && allParts(p, modelSpec(p, c.dataset.m)).some((x) => x.id === HERO[p.id]) ? HERO[p.id] : firstPart(p, c.dataset.m), 'g1'); } };
}

// ------------------------------------------------------------------ G1 brief and spec
const PAGES = {};
PAGES.g1 = (b) => {
  const ps = pstate(b.prod.id, b.mdl.id); const s = b.ctx.s; const links = b.ctx.links(b.pt.id); const ov = b.st.reqOverride || {}; const bo = ps.briefOut;
  const src = (k) => (ps.spec[k] !== undefined ? (bo && bo.spec && bo.spec[k] === ps.spec[k] ? '<span class="src src-brief">brief</span>' : '<span class="src src-you">you</span>') : '<span class="src src-default">model</span>');
  return head(b, 'g1', `The customer brief sets the ${esc(b.prod.name.toLowerCase())} specification. The specification turns into the load cases of every part, and interfaces carry from part to part.`) + `
  <div class="split"><div class="stack">
    ${panel('Customer brief', `<textarea id="brief" placeholder="Example: 20 tonne excavator for granite quarries in Rajasthan, 1.1 m³ rock bucket, high breakout, 45 °C ambient, 900 a year">${esc(ps.brief || '')}</textarea>${bo ? `<div class="readout"><div class="rgroup"><b>Read from the brief</b><div class="rchips">${Object.entries(bo.spec).map(([k, v]) => `<span class="rchip"><i>${esc((b.prod.spec.find((x) => x.k === k) || {}).l || k)}</i>${esc(v)}</span>`).join('')}</div></div>${bo.assumptions.length ? `<div class="rgroup"><b>Assumed</b><ul class="rlist">${bo.assumptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${bo.questions.length ? `<div class="qs">${bo.questions.map((q) => `<div class="q"><p>${esc(q)}</p></div>`).join('')}</div>` : ''}</div>` : ''}`, { right: `<button class="btn" data-a="brief" ${live() ? '' : 'disabled'}>Apply brief</button>` })}
    ${panel(`Product specification, ${esc(b.mdl.name)}`, `<div class="form">${b.prod.spec.map((sp) => `<label class="f"><span class="flab">${esc(sp.l)} ${src(sp.k)}</span><input type="number" step="any" data-spec="${sp.k}" value="${s[sp.k]}"><span>${esc(sp.u)}</span></label>`).join('')}</div><div class="arow" style="margin-top:10px"><button class="btn" data-a="specreset">Reset to model</button></div>`)}
    ${panel(`Part requirements: ${esc(b.pt.name)}`, `<div class="tw"><table><thead><tr><th>Requirement</th><th class="num">Value</th><th>Unit</th><th>Source</th></tr></thead><tbody>${b.f.req.map(([k, l, u]) => b.req[k] === undefined ? '' : `<tr><td>${esc(l)}</td><td class="num"><input class="meas" type="number" step="any" data-req="${k}" value="${p4(b.req[k])}"></td><td>${esc(u)}</td><td>${ov[k] !== undefined ? tagOf('warn', 'Override') : links.find((x) => b.req[k] === b.ctx.L(x.id, x.k)) ? tagOf('info', 'From ' + b.ctx.part(links.find((x) => b.req[k] === b.ctx.L(x.id, x.k)).id).name) : tagOf('pass', 'Product spec')}</td></tr>`).join('')}</tbody></table></div>${b.st.loadOut ? `<div class="asum" style="margin-top:10px">${b.st.loadOut.notes.map(esc).join('\n')}</div>` : ''}<div class="arow" style="margin-top:10px"><button class="btn" data-a="reqreset">Clear overrides</button></div>`, { cls: 'flush' })}
  </div><div class="sticky">
    ${agentPanel('Requirements agent', 'Reads the brief, picks the model, sets the specification and lists what it assumed and what to ask the customer. Then reviews this part\'s load cases.', runBtn('brief', 'Run: Requirements agent') + runBtn('loads', 'Review part loads', false))}
    ${panel('This part', `<div class="v3d" id="v3d"></div><dl class="nums" style="margin-top:10px"><dt>Family</dt><dd>${esc(b.f.name)}</dd><dt>Sub assembly</dt><dd>${esc(b.pt.subName)}</dd><dt>Quantity per unit</dt><dd>${b.pt.qty}</dd><dt>Annual volume</dt><dd>${b.annual.toLocaleString('en-IN')}</dd></dl>`)}
  </div></div>`;
};
PAGES.g1.after = (b) => mini(b);
function mini(b) { const el = $('#v3d'); if (!el) return; viewer = new Viewer(el); viewer.setPart(b.ev.solids, b.matKey); }

// ------------------------------------------------------------------ G2 archive search
PAGES.g2 = (b) => {
  const cands = archiveSearch(b.pt.fam, b.req, { ...solve(b.pt.fam, b.req, b.matKey).params, _mat: b.matKey }); CUR.cands = cands; const eng = decide(cands); const d = b.st.decision;
  const n = buildArchive().filter((r) => r.fam === b.pt.fam).length;
  return head(b, 'g2', `${n} past ${esc(b.f.name.toLowerCase())} designs from every product line since 2010, each checked by the engine under this part's loads. Reuse saves tooling, validation and PPAP.`) + `
  <div class="split"><div class="stack">
    <div class="kpis"><div class="kpi"><b>${n}</b><span>Designs in this family</span></div><div class="kpi"><b>${cands.filter((c) => c.verdict === 'reuse').length}</b><span>Reusable as is</span></div><div class="kpi"><b>${cands.filter((c) => c.verdict === 'modify').length}</b><span>Close, need modifying</span></div><div class="kpi wide ${eng.decision === 'new' ? 'amber' : ''}"><b>Engine: ${esc(eng.decision)}${eng.pn ? ' ' + esc(eng.pn) : ''}</b><span>${esc(eng.why)}</span></div></div>
    ${panel('Closest matches', `<div class="tw"><table><thead><tr><th>Part no. and programme</th><th>Status</th><th>Score</th><th>Checks</th><th>Interfaces</th><th class="num">Mass</th><th>Verdict</th><th></th></tr></thead><tbody>${cands.map((c) => `<tr class="${d && d.pn === c.rec.pn ? 'sel' : ''}"><td><b class="mono">${esc(c.rec.pn)}</b> <span class="count">rev ${esc(c.rec.rev)}</span><div class="hint" style="margin:0">${esc(c.rec.prodName)} ${esc(c.rec.prog)}, ${esc(c.rec.plant)}</div></td><td>${USABLE(c.rec.status) ? tagOf(c.rec.status === 'Released' ? 'pass' : 'info', c.rec.status) : tagOf('fail', c.rec.status)}<div class="hint" style="margin:0">${esc(c.rec.note)}</div></td><td class="num"><span class="scorebar"><i style="width:${(c.score * 100).toFixed(0)}%"></i></span>${(c.score * 100).toFixed(0)}%</td><td>${c.pass ? tagOf('pass', 'All pass') : `<span title="${esc(c.failing.join(', '))}">${tagOf('fail', c.failing.length + ' fail')}</span>`}</td><td>${c.imf === 1 ? tagOf('pass', 'Match') : `<span title="${esc(c.mism.join(', '))}">${tagOf('warn', 'Differ')}</span>`}</td><td class="num">${(c.massRatio * 100).toFixed(0)}%</td><td>${tagOf(c.verdict === 'reuse' ? 'carryover' : c.verdict === 'modify' ? 'modify' : 'new', c.verdict === 'reuse' ? 'Reuse' : c.verdict === 'modify' ? 'Modify' : 'No')}</td><td>${c.verdict !== 'new' ? `<button class="btn" data-a="pick" data-pn="${esc(c.rec.pn)}" data-v="${c.verdict}">Use</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush', right: `<span class="count">${cands.length} shown</span>` })}
  </div><div class="sticky">
    ${agentPanel('Archive agent', 'Weighs the matches, their status and risks, and decides: reuse as is, modify a close design, or design new. The engine overrules a reuse that fails a check.', runBtn('archive', 'Run: Archive agent') + `<button class="btn" data-a="pickengine">Accept engine</button><button class="btn" data-a="pick" data-v="new">Design new</button>`, d ? `<div class="asum"><b>${esc(d.decision.toUpperCase())}${d.pn ? ' ' + esc(d.pn) : ''}</b> · ${esc(d.by)}\n${(d.reasons || []).map(esc).join('\n')}${(d.warnings || []).length ? '\n' + d.warnings.map(esc).join('\n') : ''}${(d.notes || []).length ? '\n' + d.notes.map(esc).join('\n') : ''}</div>` : '')}
  </div></div>`;
};
function applyDecision(b, dec) {
  const st = b.st; st.decision = dec; const c = dec.pn && (CUR.cands || []).find((x) => x.rec.pn === dec.pn);
  if (dec.decision === 'reuse' && c) { st.params = { ...c.rec.params }; st.mat = c.rec.mat; st.startFrom = dec.pn; }
  else if (dec.decision === 'modify' && c) { const s = solve(b.pt.fam, b.req, c.rec.mat, c.rec.params); st.mat = c.rec.mat; st.params = s.params; st.startFrom = dec.pn; }
  else { const s = solve(b.pt.fam, b.req, st.mat || b.matKey); st.params = s.params; st.startFrom = 'engine sizing'; }
  save();
}

// ------------------------------------------------------------------ G3 part decisions (sub assembly BOM)
PAGES.g3 = (b) => {
  const sub = b.prod.subs.find((s) => s.id === b.pt.sub); const items = b.ctx.parts.filter((p) => p.sub === sub.id);
  const rows = items.map((p) => { if (!p.fam) return { p, kind: 'buy' }; const bb = p.id === b.pt.id ? b : bundle(b.prod.id, b.mdl.id, p.id); const c = archiveSearch(p.fam, bb.req, { ...bb.ev.params, _mat: bb.matKey }, 5); const e = decide(c); const d = bb.st.decision || e; return { p, bb, d, by: bb.st.decision ? bb.st.decision.by : 'Engine' }; });
  const cnt = (k) => rows.filter((r) => (r.kind === 'buy' ? 'buy' : r.d.decision) === k).length;
  return head(b, 'g3', `Every line of the ${esc(sub.name.toLowerCase())} sub assembly: carry over a released part, modify a close one, design new, or buy. Click a line to work on that part.`) + `
  <div class="kpis"><div class="kpi"><b>${cnt('reuse')}</b><span>Carry over</span></div><div class="kpi"><b>${cnt('modify')}</b><span>Modify</span></div><div class="kpi"><b>${cnt('new')}</b><span>New design</span></div><div class="kpi"><b>${cnt('buy')}</b><span>Bought out</span></div><div class="kpi"><b>${rows.length ? Math.round(((cnt('reuse') + cnt('buy')) / rows.length) * 100) : 0}%</b><span>Reuse ratio</span></div></div>
  ${panel(`Bill of materials, ${esc(sub.name)}`, `<div class="tw"><table><thead><tr><th>Line</th><th>Part</th><th>Family</th><th class="num">Qty</th><th>Decision</th><th>Archive part</th><th>Reason</th><th>By</th></tr></thead><tbody>${rows.map((r, i) => r.kind === 'buy' ? `<tr><td class="num">${(i + 1) * 10}</td><td>${esc(r.p.name)}</td><td class="hint">Bought out</td><td class="num">${r.p.qty}</td><td>${tagOf('info', 'Buy')}</td><td></td><td class="hint">${esc(r.p.buy)}</td><td></td></tr>` : `<tr class="click ${r.p.id === b.pt.id ? 'sel' : ''}" data-open="${r.p.id}"><td class="num">${(i + 1) * 10}</td><td><b>${esc(r.p.name)}</b></td><td>${esc(r.bb.f.name)}</td><td class="num">${r.p.qty}</td><td>${tagOf(r.d.decision === 'reuse' ? 'carryover' : r.d.decision === 'modify' ? 'modify' : 'new', r.d.decision === 'reuse' ? 'Carry over' : r.d.decision === 'modify' ? 'Modify' : 'New')}</td><td class="mono">${esc(r.d.pn || '')}</td><td class="hint">${esc(r.d.why || (r.d.reasons || [])[0] || '')}</td><td class="count">${esc(r.by)}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush', right: `<button class="btn" data-a="bomaccept">Accept all engine decisions</button>` })}`;
};

// ------------------------------------------------------------------ G4 part design
// Design options: the same part designed to two to four client requirements (the product's models), side by side.
const OPT_LETTERS = 'ABCD';
const optVal = (v) => (typeof v === 'number' ? (Number.isInteger(v) && Math.abs(v) < 100 ? String(v) : fmt(v)) : esc(String(v ?? '')));
function designOptions(b) {
  const rows = b.prod.models.slice(0, 4).map((m) => ({ m, ob: m.id === b.mdl.id ? b : bundle(b.prod.id, m.id, b.pt.id) })).filter((r) => r.ob);
  if (rows.length < 2) return '';
  const keys = b.prod.spec.slice(0, 3); const pk = b.f.params.filter((d) => !d.fixed).slice(0, 2);
  const row = (l, v) => `<span class="orow"><i>${esc(l)}</i><b>${v}</b></span>`;
  return panel('Design options', `<p class="hint" style="margin:0 0 10px">The same ${esc(b.pt.name.toLowerCase())}, designed to ${rows.length} different client requirements. Pick the option to carry forward; every gate after this one follows it.</p><div class="optgrid">${rows.map(({ m, ob }, i) => { const on = m.id === b.mdl.id; const fails = ob.ev.checks.filter((c) => !c.pass).length; return `<button class="optcard ${on ? 'on' : ''}" data-a="option" data-m="${m.id}" aria-pressed="${on}"><span class="oh"><b>Option ${OPT_LETTERS[i]}</b>${on ? tagOf('pass', 'Selected') : ''}</span><span class="os">${esc(m.name)}</span>${keys.map((k) => row(k.l, `${optVal(ob.ctx.s[k.k])} ${esc(k.u || '')}`)).join('')}${pk.map((d) => row(d.l, `${optVal(ob.ev.params[d.k])} ${esc(d.u || '')}`)).join('')}${row('Mass', `${fmt(ob.ev.mass)} kg`)}${row('Checks', fails ? `${ob.ev.checks.length - fails}/${ob.ev.checks.length}` : `All ${ob.ev.checks.length} pass`)}</button>`; }).join('')}</div>`, { right: `<span class="count">${rows.length} options</span>` });
}
PAGES.g4 = (b) => {
  const tr = b.st.designTrace;
  return head(b, 'g4', `${b.st.startFrom ? 'Started from ' + esc(b.st.startFrom) + '. ' : ''}The design agent proposes dimensions and material; the engine calculates every check and keeps the last passing design. Edit any value to see the checks move.`) + `
  ${designOptions(b)}
  <div class="split"><div class="stack">
    ${panel('Design parameters', `<div class="form">${b.f.params.map((d) => `<label class="f"><span class="flab">${esc(d.l)} ${d.fixed ? '<span class="src src-default">interface</span>' : ''}</span>${d.list ? `<select data-p="${d.k}">${d.list.map((v) => `<option ${v === b.ev.params[d.k] ? 'selected' : ''}>${v}</option>`).join('')}</select>` : `<input type="number" step="${d.st || 'any'}" data-p="${d.k}" value="${b.ev.params[d.k]}" ${d.fixed ? 'disabled' : ''}>`}<span>${esc(d.u)}${d.list ? ', standard list' : ''}</span></label>`).join('')}<label class="f"><span class="flab">Material</span><select data-mat>${b.f.mats.map((k) => `<option value="${k}" ${k === b.matKey ? 'selected' : ''}>${esc(MATERIALS[k].name)}</option>`).join('')}</select><span>Sy ${b.ev.mat.Sy} MPa, Rs ${b.ev.mat.cost}/kg</span></label></div>
      <div class="arow" style="margin-top:10px"><button class="btn" data-a="solve">Engine solve</button><button class="btn" data-a="resize">Reset to sizing</button></div>`)}
    ${panel('Engineering checks', `<ul class="checks">${b.ev.checks.map((c) => `<li class="check">${c.pass ? tagOf('pass', 'Pass') : tagOf('fail', 'Fail')}<span style="flex:1">${esc(c.name)}<br><span class="hint">${esc(c.f || '')}</span></span><span class="mono" style="white-space:nowrap">${fmt(c.value)} ${esc(c.unit)} ${c.op === 'in' ? `in ${fmt(c.limit[0])} to ${fmt(c.limit[1])}` : (c.op === '<=' ? '≤ ' : '≥ ') + fmt(c.limit)}</span></li>`).join('')}</ul><div class="verdictbar ${b.ev.pass ? 'ok' : 'bad'}">${b.ev.pass ? `All ${b.ev.checks.length} checks pass · ${fmt(b.ev.mass)} kg · ${esc(b.ev.mat.name)}` : b.ev.checks.filter((c) => !c.pass).length + ' checks failing'}</div>`, { right: `<span class="count">${b.ev.checks.length} checks</span>` })}
  </div><div class="sticky">
    ${agentPanel('Design agent', 'Sizes the part round by round with the engine as its calculator, aiming for every check to pass at low mass and cost, with standard sizes.', runBtn('design', 'Run: Design agent'), tr ? `<details class="steps" open><summary>${tr.length - 1} rounds, finished by ${esc(b.st.designBy || '')}</summary><ol class="trace">${tr.map((t) => `<li class="${t.error ? 'error' : ''}">${t.error ? esc(t.error) : esc(t.note || 'Start')} ${t.pass ? tagOf('pass', 'pass') : t.error ? '' : tagOf('fail', (t.failing || []).length + ' fail')}${t.accepted === false ? ' ' + tagOf('warn', 'rejected') : ''}<br><span class="mono">${t.params ? esc(Object.entries(t.params).map(([k, v]) => k + ' ' + v).join(', ')) : ''}</span></li>`).join('')}</ol></details>` : '')}
    ${panel('Preview', '<div class="v3d" id="v3d"></div>', { cls: 'flush' })}
  </div></div>`;
};
PAGES.g4.after = (b) => mini(b);

// ------------------------------------------------------------------ G5 drawing
let LAST_DRAW = null;
function drawingFor(b, snapshot) {
  const rel = b.st.released;
  return makeDrawing({ solids: b.ev.solids, params: b.ev.params, fits: b.f.fits(b.ev.params), notes: b.f.notes(b.ev.params, b.ev.mat), title: b.pt.name, pn: pnOf(b), rev: rel ? rel.rev : 'A', matName: b.ev.mat.name, ht: b.ev.mat.ht, mass: b.ev.mass, product: `${b.prod.name} ${b.mdl.id}`, sub: b.pt.subName, drawnBy: b.st.designBy === 'agent' ? 'Design agent' : 'NPI Workbench', checkedBy: rel ? 'Release gate' : '', approvedBy: rel ? rel.by : '', date: rel ? rel.date : today(), released: !!rel, logo: LOGO, snapshot });
}
// ------------------------------------------------------------------ G5 assembly and drawing
const ASEL = {}; const ASMLOG = {}; let ASMANIM = false; let ASMRES = null;
function asmFor(b) { const list = ASSEMBLIES.filter((a) => a.prod === b.prod.id && a.members.includes(b.pt.id)); if (!list.length) return null; return { list, asm: list.find((a) => a.id === ASEL[b.prod.id]) || list.find((a) => a.key === b.pt.id) || list[0] }; }
const asmEval = (prodId, modelId, asm) => evalAssembly(asm, envFor(prodId, modelId, pstate(prodId, modelId)));
const KIND = { fit: ['info', 'Fit'], clear: ['warn', 'Clearance'], func: ['pass', 'Function'], kin: ['info', 'Kinematics'], parts: ['pass', 'Parts'] };
function rollup(b, res) {
  const rows = res.bom.map((r) => { const bb = r.part === b.pt.id ? b : bundle(b.prod.id, b.mdl.id, r.part); const c = downstream(bb).cost.total; return { ...r, pn: pnOf(bb), unit: c, cost: c * r.n, dec: bb.st.decision ? bb.st.decision.decision : '', released: !!bb.st.released }; });
  const pieces = rows.reduce((a, r) => a + r.n, 0); const labour = ((pieces * 55 + 600) / 3600) * 1100 * (res.mass > 500 ? 2 : 1); const parts = rows.reduce((a, r) => a + r.cost, 0);
  return { rows, pieces, labour, parts, total: (parts + labour) * 1.08 };
}
const asmPn = (b, asm) => `${b.prod.code}${b.mdl.id.replace(/\D/g, '')}-ASM-${asm.id.split('-')[1].toUpperCase()}`;
PAGES.g5 = (b) => {
  const sel = asmFor(b); const partDraw = panel(`Detail drawing: ${esc(b.pt.name)}`, '<div class="sheetbox" id="sheet"></div>', { cls: 'fig', right: `<span class="count" id="scl"></span>` });
  const partBtns = `<button class="btn" data-a="pdf">Part drawing PDF</button><button class="btn" data-a="dxf">DXF</button>`;
  if (!sel) return head(b, 'g5', 'This part has no assembly model yet, so this gate shows its A3 detail drawing: section A-A, end or plan view, dimensions with fits, notes and the title block.', partBtns) + partDraw;
  const res = asmEval(b.prod.id, b.mdl.id, sel.asm); ASMRES = res; const ru = rollup(b, res); const fails = res.checks.filter((c) => !c.pass); const lg = ASMLOG[sel.asm.id];
  const cg = res.cg.map((v) => Math.round(v));
  return head(b, 'g5', `${esc(sel.asm.desc)} Every part is placed from its designed dimensions, so a change to any part moves the assembly. Click a part in 3D or in the list to open it.`, `<button class="btn primary" data-a="asmpdf">Assembly drawing PDF</button><button class="btn" data-a="asmstep">Assembly STEP</button><button class="btn" data-a="asmbom">BOM CSV</button>${partBtns}`) + `
  <div class="split"><div class="stack">
    ${panel(`Assembly: ${esc(sel.asm.name)} <span class="count mono">${esc(asmPn(b, sel.asm))}</span>`, `<div class="asmview" id="asm3d"></div><div class="asmbar"><label>Explode <input type="range" id="explode" min="0" max="100" value="0"></label><button class="btn" data-a="asmsection">Section</button><button class="btn" data-a="asmfit">Fit</button><span class="hint" style="margin:0">Drag to turn, scroll to zoom. Gold is ${esc(b.pt.name)}.</span></div>`, { cls: 'flush', right: sel.list.length > 1 ? `<select id="asmsel" style="width:auto">${sel.list.map((a) => `<option value="${a.id}" ${a.id === sel.asm.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : `<span class="count">${res.bom.length} items, ${ru.pieces} pieces</span>` })}
    ${panel('Bill of materials', `<div class="tw"><table><thead><tr><th class="num">Item</th><th>Part no.</th><th>Description</th><th class="num">Qty</th><th>Material</th><th class="num">Mass kg</th><th>Checks</th><th>Decision</th><th class="num">Cost</th></tr></thead><tbody>${ru.rows.map((r) => `<tr class="click ${r.part === b.pt.id ? 'sel' : ''}" data-asmopen="${r.part}"><td class="num">${r.item}</td><td class="mono">${esc(r.pn)}</td><td><b>${esc(r.name)}</b></td><td class="num">${r.n}</td><td class="hint" style="margin:0">${esc(r.mat.split(',')[0])}</td><td class="num">${(r.mass * r.n).toFixed(r.mass * r.n < 10 ? 2 : 1)}</td><td>${r.pass ? tagOf('pass', 'Pass') : tagOf('fail', 'Fail')}</td><td>${r.released ? tagOf('pass', 'Released') : r.dec ? tagOf(r.dec === 'reuse' ? 'carryover' : r.dec === 'modify' ? 'modify' : 'new', r.dec === 'reuse' ? 'Carry over' : r.dec === 'modify' ? 'Modify' : 'New') : '<span class="count">Open</span>'}</td><td class="num">${rs(r.cost)}</td></tr>`).join('')}<tr class="sum"><td></td><td></td><td>Assembly and test labour</td><td></td><td></td><td></td><td></td><td></td><td class="num">${rs(ru.labour)}</td></tr><tr class="sum"><td></td><td></td><td>Assembly, ${res.mass.toFixed(0)} kg, with 8% logistics</td><td class="num">${ru.pieces}</td><td></td><td class="num">${res.mass.toFixed(1)}</td><td></td><td></td><td class="num">${rs(ru.total)}</td></tr></tbody></table></div>`, { cls: 'flush' })}
    ${panel('Assembly checks', `<ul class="checks">${res.checks.map((c) => { const [k, l] = KIND[c.kind] || KIND.func; const val = typeof c.value === 'number' ? fmt(c.value) : c.value; return `<li class="check">${c.pass ? tagOf('pass', 'Pass') : tagOf('fail', 'Fail')}<span style="flex:1">${esc(c.name)} ${tagOf(k, l)}<br><span class="hint">${esc(c.f || '')}</span></span><span class="mono" style="white-space:nowrap">${c.op === '=' ? `Ø${val} on Ø${fmt(c.limit)}` : `${val} ${esc(c.unit || '')} ${c.op === '<=' ? '≤' : '≥'} ${fmt(c.limit)}`}</span></li>`; }).join('')}</ul><div class="verdictbar ${res.pass ? 'ok' : 'bad'}">${res.pass ? `All ${res.checks.length} assembly checks pass` : `${fails.length} of ${res.checks.length} assembly checks failing. Run the assembly design to resolve them.`}</div>`, { right: `<span class="count">${res.checks.length} checks</span>` })}
    ${partDraw}
  </div><div class="sticky">
    <div class="panel agentpanel"><div class="panelhead"><h2>Assembly agent</h2><span class="count">Engine</span></div><div class="panelbody agent"><p class="hint" style="margin:0">Designs the whole assembly: sizes every part to its loads, then checks fits, strokes, clearances and function across the parts and changes the parts that clash, round by round, until the assembly passes.</p><div class="arow"><button class="btn primary" data-a="asmdesign">Design whole assembly</button><button class="btn" data-a="asmbuild">Replay build</button></div>${lg ? `<details class="steps" open><summary>${lg.filter((x) => x.kind === 'fix').length} interface changes, ${lg.filter((x) => x.kind === 'part').length} parts sized</summary><ol class="trace">${lg.map((x) => `<li>${x.kind === 'fix' ? tagOf('warn', 'Fix') : x.kind === 'done' ? tagOf(x.pass ? 'pass' : 'fail', 'Done') : tagOf('info', 'Part')} ${esc(x.msg)}</li>`).join('')}</ol></details>` : ''}</div></div>
    ${panel('Assembly', `<div class="kpis" style="grid-template-columns:1fr 1fr"><div class="kpi"><b>${res.mass >= 100 ? res.mass.toFixed(0) : res.mass.toFixed(1)} kg</b><span>Mass</span></div><div class="kpi"><b>${rs(ru.total)}</b><span>Cost roll up</span></div><div class="kpi"><b>${res.bom.length}</b><span>Items</span></div><div class="kpi ${fails.length ? 'red' : ''}"><b>${res.checks.length - fails.length}/${res.checks.length}</b><span>Checks</span></div></div><dl class="nums" style="margin-top:10px">${res.dims.map((d) => `<dt>${esc(d[0])}</dt><dd>${esc(d[1])}${d[2] ? ' ' + esc(d[2]) : ''}</dd>`).join('')}<dt>Centre of gravity</dt><dd>${cg.join(', ')} mm</dd></dl>`)}
  </div></div>`;
};
PAGES.g5.after = (b) => {
  const sel = asmFor(b);
  if (sel && ASMRES) {
    viewer = new Viewer($('#asm3d')); viewer.setAssembly(ASMRES, { highlight: b.pt.id, onPick: (id) => { if (id !== CUR.pt.id) { const R = route(); go(R.prod, R.model, id, 'g5'); } } });
    $('#explode').oninput = (e) => viewer.setExplode(e.target.value / 100);
    const as = $('#asmsel'); if (as) as.onchange = () => { ASEL[b.prod.id] = as.value; re(); };
    if (ASMANIM) { ASMANIM = false; buildAnim(); }
  }
  partSheet(b); b.st.drawingDone = true; save();
};
function buildAnim() { if (!viewer || !viewer.parts) return; const ps = viewer.parts; ps.forEach((g) => (g.visible = false)); viewer.render(); let i = 0; const step = () => { if (!viewer || viewer.parts !== ps) return; if (i < ps.length) { ps[i].visible = true; i++; viewer.render(); setTimeout(step, Math.max(40, 900 / ps.length)); } }; setTimeout(step, 150); }
function partSheet(b) { const key = `${b.prod.id}/${b.mdl.id}/${b.pt.id}/${hashP(b.ev.params)}`; thumb(key, () => ({ solids: b.ev.solids, matKey: b.matKey })).then((url) => { const dr = drawingFor(b, url || null); LAST_DRAW = dr; const sh = $('#sheet'); if (sh) { sh.innerHTML = dr.svg; const sc = $('#scl'); if (sc) sc.textContent = 'Scale ' + dr.scaleLabel; } }); }
const hashP = (p) => { const s = JSON.stringify(p); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

// ------------------------------------------------------------------ G6 CAD model
const cadFile = (b) => pnOf(b).toLowerCase() + '.prt';
PAGES.g6 = (b) => head(b, 'g6', 'The part is modelled feature by feature on datum planes: sketches, revolves, extrudes, cuts and patterns, as in Creo. Change a dimension in Parameters and the model regenerates; run the design agent from the ribbon.') + `<div class="panel fig"><div class="cadhost" id="cadhost"></div></div>`;
PAGES.g6.after = (b) => {
  const links = b.ctx.links(b.pt.id); const iface = [...new Set(links.map((x) => b.ctx.part(x.id).name))].join(', ');
  const evalP = (p) => evaluate(b.pt.fam, p, b.req, CUR.matKey);
  CAD = new CadWorkspace($('#cadhost'), {
    fileName: cadFile(b), famId: b.pt.fam, famName: b.f.name, solids: b.ev.solids, params: b.ev.params, paramDefs: b.f.params, look: LOOK[lookFor(b.matKey)],
    mats: b.f.mats.map((k) => [k, MATERIALS[k].name]), ifaceNote: iface ? 'from ' + iface : 'set by mating part', evaluate: (p) => evalP(p),
    messages: (CADMSG[b.prod.id + b.mdl.id + b.pt.id] = CADMSG[b.prod.id + b.mdl.id + b.pt.id] || []),
    onParams: (np) => { const ev = evalP(np); CUR.st.params = ev.params; save(); CUR = bundle(b.prod.id, b.mdl.id, b.pt.id); CAD.update(ev.solids, ev.params, false); CAD.msg(`Dimension changed. Model regenerated: ${ev.pass ? 'all checks pass' : ev.checks.filter((c) => !c.pass).length + ' checks failing'}, ${ev.mass.toFixed(2)} kg.`, ev.pass ? 'ok' : 'info'); CAD.renderSide(); renderStatus(CUR); },
    onMat: (k) => { CUR.st.mat = k; if (!CUR.st.params) CUR.st.params = { ...CUR.ev.params }; save(); CUR = bundle(b.prod.id, b.mdl.id, b.pt.id); CAD.o.look = LOOK[lookFor(k)]; CAD.update(CUR.ev.solids, CUR.ev.params, false); CAD.msg('Material set to ' + MATERIALS[k].name + '.', 'info'); CAD.renderSide(); renderStatus(CUR); },
    onAgent: (c, btn) => { if (c === 'agent' && !live()) { CAD.msg('Agents are not connected, so the engine solver sizes the part.', 'info'); return A.autosize(btn); } return c === 'agent' ? A.design(btn) : A.autosize(btn); },
    onExport: (v, cad) => cadExport(v, cad),
  });
  if (!b.st.cadDone) setTimeout(() => { if (CUR === b) { b.st.cadDone = true; save(); renderGates(route(), b); } }, 4000);
};
function cadExport(v, cad) {
  const b = CUR; const base = cadFile(b).replace('.prt', '');
  if (v === 'stl') download(base + '.stl', new Blob([cad.stlBuffer()], { type: 'model/stl' }));
  if (v === 'step') download(base + '.step', stepFaceted(cad.meshesForStep(), { pn: base.toUpperCase(), name: b.pt.name, desc: `${b.f.name}, ${b.ev.mat.name}` }), 'application/step');
  if (v === 'creo') download(base + '_creoson.py', creoScript(b), 'text/x-python');
  if (v === 'family') download(`${b.prod.code}_${b.pt.id}_family_table.csv`, famTable(b), 'text/csv');
  if (v === 'params') download(base + '_parameters.csv', csv([['Parameter', 'Creo name', 'Value', 'Unit'], ...b.f.params.map((d) => [d.l, creoName(d.k, d.l), b.ev.params[d.k], d.u])]), 'text/csv');
  if (cad) cad.msg(`Exported ${v === 'creo' ? 'Creo build script' : v === 'family' ? 'Creo family table' : v.toUpperCase()}.`, 'ok');
}
const creoScript = (b) => creosonScript({ defs: b.f.params, fam: b.pt.fam, famName: b.f.name, pn: pnOf(b), name: b.pt.name, params: b.ev.params, matName: b.ev.mat.name, mass: b.ev.mass, template: `audecy_${b.pt.fam}_template.prt`, checks: `${b.ev.checks.filter((c) => c.pass).length} of ${b.ev.checks.length}` });
const famRows = (b) => b.prod.models.map((m) => { const ctx = makeContext(b.prod.id, m.id, pstate(b.prod.id, m.id)); const d = ctx.part(b.pt.id) ? ctx.design(b.pt.id) : null; return d ? { instance: `${b.prod.code}${m.id.replace(/\D/g, '')}_${b.pt.id}`, label: m.id, params: d.params } : null; }).filter(Boolean);
const famTable = (b) => familyTable({ defs: b.f.params, generic: `audecy_${b.pt.fam}_template`, rows: famRows(b) });

// ------------------------------------------------------------------ G7 DFM and DFA
function dfaFor(b) {
  const sub = b.prod.subs.find((s) => s.id === b.pt.sub); const items = [];
  for (const pt of b.ctx.parts.filter((x) => x.sub === sub.id)) {
    if (!pt.fam) { items.push({ name: pt.name, qty: pt.qty, mass: 5, ins: 'screw', alpha: 360, beta: 360, essential: !/seal|kit/i.test(pt.name), why: 'Bought out unit' }); continue; }
    const bb = pt.id === b.pt.id ? b : bundle(b.prod.id, b.mdl.id, pt.id); const f = FAMILIES[pt.fam];
    items.push({ name: pt.name, qty: pt.qty, mass: bb.ev.mass, ins: f.dfa.ins, alpha: f.dfa.alpha, beta: f.dfa.beta, essential: true, why: f.dfa.essential, bolts: f.dfa.ins === 'screw' ? bb.ev.params.nb || (pt.fam === 'shoe' ? 4 : pt.fam === 'bracket' ? 0 : pt.fam === 'plate' ? 2 * (bb.ev.params.nb || 2) : 4) : 0 });
  }
  return { sub, res: dfa(items) };
}
PAGES.g7 = (b) => {
  const D = downstream(b); const disp = b.st.dfmDisp || {}; const { sub, res } = dfaFor(b); const o = b.st.dfaOut;
  return head(b, 'g7', `A manufacturing engineer's review of ${esc(b.ev.mat.name)} made by ${esc(b.f.proc.replace('_', ' and '))}, then a Boothroyd Dewhurst assembly review of the ${esc(sub.name.toLowerCase())}.`, `<button class="btn" data-a="dfmdone">Mark DFM and DFA reviewed</button>`) + `
  <div class="split"><div class="stack">
    ${panel('Design for manufacture', D.findings.length ? `<ul class="issues">${D.findings.map((f) => `<li class="issue ${f.sev === 'fail' ? 'block' : f.sev === 'warn' ? 'warn' : 'info'}"><div class="arow"><b style="flex:1">${esc(f.rule)}</b><span class="mono">${esc(f.value)}</span><select data-disp="${f.id}" style="width:auto"><option value="open">Open</option>${['accept', 'design', 'process'].map((a) => `<option value="${a}" ${disp[f.id] && disp[f.id].action === a ? 'selected' : ''}>${{ accept: 'Accept', design: 'Change design', process: 'Change process' }[a]}</option>`).join('')}</select></div><p class="fix">Rule: ${esc(f.limit)}. ${esc(f.rec)}${disp[f.id] && disp[f.id].note ? ' · ' + esc(disp[f.id].note) : ''}</p></li>`).join('')}</ul>` : '<p class="hint">No findings. The part suits its process as designed.</p>', { right: `<span class="count">${D.findings.length} findings</span>` })}
    <div class="kpis"><div class="kpi ${res.eff < 0.2 ? 'amber' : ''}"><b>${(res.eff * 100).toFixed(1)}%</b><span>Assembly efficiency</span></div><div class="kpi"><b>${Math.round(res.time)} s</b><span>Assembly time</span></div><div class="kpi"><b>${res.nmin} of ${res.count}</b><span>Theoretical minimum parts</span></div></div>
    ${panel(`Design for assembly, ${esc(sub.name)}`, `<div class="tw"><table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Handling s</th><th class="num">Insertion s</th><th class="num">Total s</th><th>Minimum part</th></tr></thead><tbody>${res.rows.map((r) => `<tr><td>${esc(r.name)}<div class="hint" style="margin:0">${esc(r.why)}</div></td><td class="num">${r.qty}</td><td class="num">${r.th.toFixed(1)}</td><td class="num">${r.ti.toFixed(1)}</td><td class="num">${r.total.toFixed(0)}</td><td>${r.essential ? tagOf('pass', 'Yes') : tagOf('warn', 'No')}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
  </div><div class="sticky">
    ${agentPanel('DFM agent', 'Decides each finding: accept, change the design (the engine rechecks strength) or change the process.', runBtn('dfm', 'Run: DFM agent'), b.st.dfmSummary ? `<div class="asum">${esc(b.st.dfmSummary)}</div>` : '')}
    ${agentPanel('DFA agent', 'Finds the parts and fasteners that can go, and the redesigns worth doing.', runBtn('dfa', 'Run: DFA agent'), o ? `<div class="asum">${esc(o.comment)}\n${o.suggestions.map((s) => `• ${s.idea} (saves ${s.saves_s} s, ${s.effort} effort)`).map(esc).join('\n')}</div>` : '')}
  </div></div>`;
};

// ------------------------------------------------------------------ G8 Creo link
PAGES.g8 = (b) => {
  const rows = famRows(b); const keys = b.f.params.map((d) => d.k);
  return head(b, 'g8', `The design goes into Creo through a template part for the ${esc(b.f.name.toLowerCase())} family. CREOSON sets the template's named dimensions, regenerates, saves the part under its number and exports STEP and the drawing. A family table carries all ${rows.length} models.`, `<button class="btn primary" data-a="creo">Build script</button><button class="btn" data-a="step">STEP</button><button class="btn" data-a="family">Family table</button><button class="btn" data-a="creodone">Mark linked</button>`) + `
  <div class="split"><div class="stack">
    ${panel('Template dimension map', `<div class="tw"><table><thead><tr><th>Parameter</th><th>Creo dimension</th><th class="num">Value</th><th>Unit</th><th>Role</th></tr></thead><tbody>${b.f.params.map((d) => `<tr><td>${esc(d.l)}</td><td class="mono">${esc(creoName(d.k, d.l))}</td><td class="num">${b.ev.params[d.k]}</td><td>${esc(d.u)}</td><td>${d.fixed ? tagOf('info', 'Interface') : tagOf('pass', 'Driving')}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush', right: `<span class="count mono">audecy_${esc(b.pt.fam)}_template.prt</span>` })}
    ${panel('Family table across models', `<div class="tw"><table><thead><tr><th>Instance</th>${keys.map((k) => `<th class="num">${esc(creoName(k, (b.f.params.find((d) => d.k === k) || {}).l))}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="${r.label === b.mdl.id ? 'sel' : ''}"><td class="mono">${esc(r.instance.toUpperCase())}</td>${keys.map((k) => `<td class="num">${r.params[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
    ${panel('CREOSON build script', `<pre class="pre" style="max-height:340px">${esc(creoScript(b))}</pre>`)}
  </div><div class="sticky">
    ${panel('Link status', `<ul class="checks"><li class="check">${tagOf('pass', 'Ready')}Template mapping for ${b.f.params.length} dimensions</li><li class="check">${tagOf('pass', 'Ready')}STEP AP214 export of the model</li><li class="check">${tagOf('info', 'Client')}Creo template part built once per family</li><li class="check">${tagOf('info', 'Client')}CREOSON server on the Creo workstation</li><li class="check">${tagOf('info', 'Client')}Windchill check in by the engineer</li></ul><p class="hint">Production Creo automation works from template parts with named dimensions, not from geometry pushed from outside. The first project maps each family's template once; after that every design builds in Creo without redrawing.</p>`)}
  </div></div>`;
};

// ------------------------------------------------------------------ G9 plant fit and process
PAGES.g9 = (b) => {
  const D = downstream(b); const dec = b.st.procDec || {}; const gaps = D.ops.filter((o) => o.gap);
  const bb = b.ev.bbox || { dx: 0, dy: 0, dz: 0 };
  return head(b, 'g9', 'The routing for this part, mapped to the machines in the plant with their size and capability limits. Gaps need an alternate machine or an outsourced operation.', `<button class="btn" data-a="procdone" ${gaps.length ? 'disabled title="Resolve the gaps first"' : ''}>Mark process approved</button><button class="btn" data-a="csvproc">Routing CSV</button>`) + `
  <div class="split"><div class="stack">
    <div class="kpis"><div class="kpi"><b>${D.ops.length}</b><span>Operations</span></div><div class="kpi"><b>${D.ops.filter((o) => !o.out).reduce((a, o) => a + o.min, 0).toFixed(0)} min</b><span>Plant time per piece</span></div><div class="kpi"><b>${D.ops.filter((o) => o.out).length}</b><span>Outsourced</span></div><div class="kpi ${gaps.length ? 'red' : ''}"><b>${gaps.length}</b><span>Capability gaps</span></div></div>
    ${panel('Routing', `<div class="tw"><table><thead><tr><th class="num">Op</th><th>Operation</th><th>Machine</th><th class="num">Min</th><th>Fit</th><th>Decision</th></tr></thead><tbody>${D.ops.map((o) => `<tr><td class="num">${o.no}</td><td>${esc(o.op)}${o.note ? `<div class="hint" style="margin:0">${esc(o.note)}</div>` : ''}</td><td>${esc(o.mcName)}</td><td class="num">${o.out ? '' : o.min}</td><td>${o.gap ? tagOf('fail', 'Gap: ' + o.why) : o.out ? tagOf('info', 'Outsourced') : tagOf('pass', 'In plant')}</td><td>${o.gap || dec[o.no] ? `<select data-proc="${o.no}" style="width:auto"><option value="">Choose</option><option value="outsource" ${dec[o.no] && dec[o.no].action === 'outsource' ? 'selected' : ''}>Outsource</option>${PLANT.map((m) => `<option value="alt:${m.k}" ${dec[o.no] && dec[o.no].machine === m.k ? 'selected' : ''}>Use ${esc(m.name)}</option>`).join('')}</select>` : ''}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush', right: `<span class="count">Envelope Ø${Math.max(bb.dx, bb.dy).toFixed(0)} × ${bb.dz.toFixed(0)} mm, ${fmt(b.ev.mass)} kg</span>` })}
    ${panel('Plant machines (sample plant)', `<div class="tw"><table><thead><tr><th>Machine</th><th>Envelope</th><th class="num">Rate Rs/h</th></tr></thead><tbody>${PLANT.map((m) => `<tr><td>${esc(m.name)}</td><td class="mono">${esc(Object.entries(m.env).map(([k, v]) => k + ' ' + v).join(', '))}</td><td class="num">${m.rate}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
  </div><div class="sticky">${agentPanel('Process agent', 'Maps each operation to a machine, resolves gaps with an alternate machine or outsourcing, and makes the make or buy call.', runBtn('process', 'Run: Process agent'), b.st.procOut ? `<div class="asum"><b>${esc(b.st.procOut.makeOrBuy)}</b>\n${esc(b.st.procOut.summary)}</div>` : '')}</div></div>`;
};

// ------------------------------------------------------------------ G10 cost and quote
PAGES.g10 = (b) => {
  const c = downstream(b).cost; const parts = [['Material', c.material, '#c9a84c'], ['Machining', c.machining, '#17150f'], ['Outsourced', c.outsourced, '#8a8577'], ['Tooling', c.toolPer, '#e3d3a0'], ['Overhead', c.overhead, '#b9b3a3'], ['Margin', c.margin, '#e4e1d8']]; const tot = c.total;
  return head(b, 'g10', 'Should cost built up from material, plant time, outsourced work, tooling spread over three years of volume, overhead and margin, and the quote that follows.', `<button class="btn" data-a="costdone">Mark cost reviewed</button>`) + `
  <div class="split"><div class="stack">
    <div class="kpis"><div class="kpi"><b>${rs(tot)}</b><span>Price per piece</span></div><div class="kpi"><b>${rs(tot * b.pt.qty)}</b><span>Per ${esc(b.mdl.id)}, × ${b.pt.qty}</span></div><div class="kpi"><b>${(tot * b.annual / 1e5).toFixed(1)} L</b><span>Annual value, Rs lakh</span></div><div class="kpi"><b>${rs(c.tooling)}</b><span>${esc(c.toolNote)}</span></div></div>
    ${panel('Cost build up', `<div class="costbar">${parts.map(([, v, col]) => `<i style="width:${(v / tot) * 100}%;background:${col}"></i>`).join('')}</div><div class="tw"><table class="qt"><tbody>${parts.map(([l, v, col]) => `<tr><td><i style="display:inline-block;width:10px;height:10px;background:${col};margin-right:8px"></i>${l}</td><td class="num">${rs(v)}</td><td class="num">${((v / tot) * 100).toFixed(0)}%</td></tr>`).join('')}<tr class="sum"><td>Price per piece</td><td class="num">${rs(tot)}</td><td class="num">100%</td></tr></tbody></table></div><p class="hint">${esc(c.matNote)}: ${c.gross.toFixed(2)} kg gross at Rs ${c.rate}/kg. ${esc(c.toolNote)} ${rs(c.tooling)} over ${(c.annual * 3).toLocaleString('en-IN')} pieces.</p>`)}
    ${panel('Quote', `<div class="tw"><table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Value</th></tr></thead><tbody><tr><td>${esc(b.pt.name)}, ${esc(pnOf(b))}</td><td class="num">${b.annual.toLocaleString('en-IN')}</td><td class="num">${rs(tot - c.toolPer)}</td><td class="num">${rs((tot - c.toolPer) * b.annual)}</td></tr><tr><td>${esc(c.toolNote)}, one time</td><td class="num">1</td><td class="num">${rs(c.tooling)}</td><td class="num">${rs(c.tooling)}</td></tr><tr class="sum"><td>Year one value, before GST</td><td></td><td></td><td class="num">${rs((tot - c.toolPer) * b.annual + c.tooling)}</td></tr></tbody></table></div>`, { cls: 'flush' })}
  </div><div class="sticky">${agentPanel('Cost agent', 'Reviews the should cost and names the levers that cut it without weakening the design.', runBtn('cost', 'Run: Cost agent'), b.st.costOut ? `<div class="asum">${esc(b.st.costOut.comment)}\n${b.st.costOut.levers.map((l) => `• ${l.lever}: ${l.saving_pct}%`).map(esc).join('\n')}</div>` : '')}</div></div>`;
};

// ------------------------------------------------------------------ G11 FMEA, PFMEA, SOPs
const SOP = { saw: ['Check grade and heat number against the traveller', 'Set the length stop', 'Cut and deburr both ends', 'Mark part number and heat on the face'], lathe: ['Load the CNC program for this operation', 'Clamp in soft jaws, face and centre', 'Rough turn, leaving 0.5 mm', 'Finish turn to drawing', 'Gauge key diameters and record on the SPC sheet'], hlathe: ['Lift onto centres with the hoist', 'Load the program and set the steady rest', 'Rough and finish turn to drawing', 'Gauge key diameters and record'], vmc: ['Load fixture and check the locators', 'Load the program', 'Drill, tap and mill to drawing', 'Check positions with the gauge'], hmc: ['Load fixture on the pallet', 'Load the program', 'Machine all faces and bores', 'First off on CMM'], drill: ['Clamp on the template', 'Drill to the drawing pattern', 'Ream fitted holes', 'Deburr and check with plug gauges'], cgrind: ['Dress the wheel', 'Load between centres', 'Grind fits to size', 'Air gauge 100%, nital etch per lot'], hone: ['Set honing stones for the bore', 'Hone to size and finish', 'Measure bore and Ra', 'Clean and cap the bore'], hob: ['Mount blank on arbor, check runout', 'Load hob and program', 'Hob teeth', 'Check span on the first piece'], ggrind: ['Dress the wheel', 'Grind flanks', 'Check profile and lead on the gear tester', 'Nital etch per lot'], laser: ['Load the nest program', 'Cut the sheet', 'Remove parts and deburr', 'Check the first piece to drawing'], plasma: ['Load the nest program', 'Cut the plate', 'Grind dross and bevel', 'Check the first piece'], weld: ['Set the parts in the weld fixture', 'Tack, check alignment', 'Weld to the WPS sequence', 'Visual check, MPI as per plan'], induct: ['Load the part in the coil', 'Run the hardening recipe', 'Quench and temper', 'Check hardness per batch'], balance: ['Mount on the arbor', 'Measure unbalance', 'Correct by drilling', 'Record the final value'], coil: ['Load wire, check grade', 'Coil to the program', 'Check free length and diameter', 'Send to stress relief'], sgrind: ['Load springs', 'Grind both ends square', 'Check squareness', 'Deburr'], test: ['Fix the part on the rig', 'Apply the test load or pressure', 'Hold and record', 'Tag pass or reject'], blast: ['Load into the blast cabinet', 'Blast to Sa 2.5', 'Blow off dust', 'Inspect against the standard'], paint: ['Mask fitted surfaces', 'Prime and top coat', 'Cure', 'Check film thickness'], cmm: ['Clean and soak to room temperature', 'Run the approved CMM program', 'Review the report', 'Release or hold the lot'], layout: ['Place on the layout table', 'Check length, straightness and key sizes', 'Record results', 'Release or hold'], out: ['Issue the job card and drawing to the supplier', 'Receive with the supplier certificate', 'Incoming check of key characteristics', 'Release to the next operation'] };
PAGES.g11 = (b) => {
  const D = downstream(b); const apT = (a) => tagOf(a === 'H' ? 'fail' : a === 'M' ? 'warn' : 'pass', a);
  return head(b, 'g11', 'Design FMEA from the margins of the engineering checks, process FMEA from the routing, the control plan, and a standard operating procedure for every operation. Action priority follows AIAG VDA.', `<button class="btn" data-a="qualdone">Mark quality reviewed</button><button class="btn" data-a="csvfmea">FMEA and control plan CSV</button>`) + `
  <div class="split"><div class="stack">
    ${panel('Design FMEA', `<div class="tw"><table><thead><tr><th>Function</th><th>Failure mode</th><th>Effect</th><th>Cause</th><th class="num">S</th><th class="num">O</th><th class="num">D</th><th>AP</th><th>Control and action</th></tr></thead><tbody>${D.dR.map((r) => `<tr><td>${esc(r.fn)}</td><td>${esc(r.mode)} ${r.by ? tagOf('info', 'agent') : ''}</td><td>${esc(r.eff)}</td><td>${esc(r.cause)}</td><td class="num">${r.S}</td><td class="num">${r.O}</td><td class="num">${r.D}</td><td>${apT(r.ap)}</td><td>${esc(r.ctrl)}${r.action ? `<div style="color:var(--gold-ink)">Action: ${esc(r.action)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
    ${panel('Process FMEA', `<div class="tw"><table><thead><tr><th class="num">Op</th><th>Operation</th><th>Failure mode</th><th class="num">S</th><th class="num">O</th><th class="num">D</th><th>AP</th><th>Control and action</th></tr></thead><tbody>${D.pR.map((r) => `<tr><td class="num">${r.no}</td><td>${esc(r.op)}</td><td>${esc(r.mode)} ${r.by ? tagOf('info', 'agent') : ''}</td><td class="num">${r.S}</td><td class="num">${r.O}</td><td class="num">${r.D}</td><td>${apT(r.ap)}</td><td>${esc(r.ctrl)}${r.action ? `<div style="color:var(--gold-ink)">Action: ${esc(r.action)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
    ${panel('Control plan', `<div class="tw"><table><thead><tr><th class="num">Op</th><th>Process</th><th>Characteristic</th><th>Class</th><th>Method</th><th>Frequency</th><th>Reaction</th></tr></thead><tbody>${D.cp.map((r) => `<tr><td class="num">${r.no}</td><td>${esc(r.proc)}</td><td>${esc(r.ch)}</td><td>${tagOf(r.cls === 'CC' ? 'fail' : 'warn', r.cls)}</td><td>${esc(r.meth)}</td><td>${esc(r.freq)}</td><td>${esc(r.react)}</td></tr>`).join('')}</tbody></table></div>`, { cls: 'flush' })}
    ${panel('Standard operating procedures', D.ops.map((o) => `<div class="sop"><h4>Op ${o.no}: ${esc(o.op)} <span class="count">${esc(o.mcName)}${o.out ? '' : ', ' + o.min + ' min'}</span></h4><ol>${(SOP[o.out ? 'out' : o.mc] || SOP.out).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`).join(''))}
  </div><div class="sticky">${agentPanel('Quality agent', 'Completes the DFMEA and PFMEA, adds failure modes the baseline missed, sets actions for high and medium priority, and names the special characteristics.', runBtn('quality', 'Run: Quality agent'), b.st.qualSC ? `<div class="asum">Special characteristics: ${b.st.qualSC.map(esc).join(', ')}</div>` : '')}</div></div>`;
};

// ------------------------------------------------------------------ G12 release
function gateItems(b) { const D = downstream(b); const g = gate({ ev: b.ev, dfm: D.findings, dfmDisp: b.st.dfmDisp, dfmDone: b.st.dfmDone, dfaDone: b.st.dfaDone, procDone: b.st.procDone && !D.ops.some((o) => o.gap), costDone: b.st.costDone, qualDone: b.st.qualDone && !D.dR.concat(D.pR).some((r) => r.ap === 'H' && !r.action) }); return { g, D }; }
PAGES.g12 = (b) => {
  const { g } = gateItems(b); const rel = b.st.released;
  return head(b, 'g12', 'The release gate. Every item must be green. On release the part takes its number, the drawing loses its draft mark, and the design joins the archive for the next search.') + `
  <div class="split"><div class="stack">
    ${panel('Gate checklist', `<ul class="checks">${g.items.map(([k, l, ok]) => `<li class="check">${ok ? tagOf('pass', 'Done') : tagOf('fail', 'Open')}${esc(l)}</li>`).join('')}</ul><div class="verdictbar ${g.ready ? 'ok' : 'bad'}">${g.ready ? 'Ready to release' : g.items.filter((i) => !i[2]).length + ' items open'}</div>`)}
    ${panel('Sign off', rel ? `<div class="arow">${tagOf('pass', 'Released')}<b class="mono">${esc(rel.pn)} rev ${esc(rel.rev)}</b><span class="hint" style="margin:0">by ${esc(rel.by)} on ${esc(rel.date)}</span><span style="flex:1"></span><button class="btn" data-a="unrelease">Withdraw</button></div>` : `<div class="arow"><input id="approver" placeholder="Approver name" value="${esc(S.approver || '')}" style="max-width:280px"><button class="btn primary" data-a="release" ${g.ready ? '' : 'disabled'}>Release part</button></div>`)}
    ${panel('Release package', `<div class="arow"><button class="btn" data-a="pdf">Drawing PDF</button><button class="btn" data-a="dxf">DXF</button><button class="btn" data-a="step">STEP</button><button class="btn" data-a="creo">Creo script</button><button class="btn" data-a="csvproc">Routing</button><button class="btn" data-a="csvfmea">FMEA and control plan</button><button class="btn" data-a="json">Full NPI record</button></div>`)}
  </div><div class="sticky">${agentPanel('Review board agent', 'Chairs the release gate and is strict: a part with open issues does not go.', runBtn('release', 'Run: Review board'), b.st.relOut ? `<div class="asum"><b>${b.st.relOut.ready ? 'Ready to release' : 'Not ready'}</b>\n${esc(b.st.relOut.summary)}${b.st.relOut.blockers.length ? '\n' + b.st.relOut.blockers.map((x) => '• ' + x).map(esc).join('\n') : ''}</div>` : '')}</div></div>`;
};

// ------------------------------------------------------------------ actions
async function busy(btn, label, fn) { const old = btn ? btn.innerHTML : ''; if (btn) { btn.disabled = true; btn.innerHTML = `<i class="spin"></i> ${label}`; } try { await fn(); } catch (e) { console.error(e); toast('Agent error: ' + e.message, 6000); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } } }
const re = () => render();
const A = {
  option(el) { const R = route(); const p = productById(R.prod); const m = el.dataset.m; if (!p || !m || m === R.model) return; const ok = allParts(p, modelSpec(p, m)).some((x) => x.id === R.part && x.fam); go(R.prod, m, ok ? R.part : firstPart(p, m), 'g4'); },
  next(btn) { const i = GATES.findIndex((g) => g[0] === btn.dataset.g); const b = CUR; const map = { g1: 'reqDone', g3: 'bomDone' }; if (map[btn.dataset.g]) { b.st[map[btn.dataset.g]] = true; save(); } if (btn.dataset.g === 'g4' && !b.st.params) { b.st.params = { ...b.ev.params }; save(); } const R = route(); go(R.prod, R.model, R.part, GATES[i + 1][0]); },
  specreset() { const ps = pstate(CUR.prod.id, CUR.mdl.id); ps.spec = {}; ps.briefOut = null; save(); re(); },
  reqreset() { CUR.st.reqOverride = {}; save(); re(); },
  async brief(btn) { const b = CUR; const brief = ($('#brief').value || '').trim(); if (!brief) return toast('Write a brief first'); const ps = pstate(b.prod.id, b.mdl.id); ps.brief = brief; save(); await busy(btn, 'Reading brief', async () => { const out = await AG.requirementsAgent(b.prod, b.mdl.id, brief); const tps = pstate(b.prod.id, out.model); tps.spec = out.spec; tps.brief = brief; tps.briefOut = out; save(); logIt(b.st, 'Requirements agent', `Model ${out.model}, set ${Object.keys(out.spec).length} fields. ${out.assumptions[0] || ''}`); toast(`Requirements agent set ${Object.keys(out.spec).length} fields on ${out.model}`); if (out.model !== b.mdl.id) { const ok = allParts(b.prod, modelSpec(b.prod, out.model)).some((x) => x.id === b.pt.id && x.fam); go(b.prod.id, out.model, ok ? b.pt.id : firstPart(b.prod, out.model), 'g1'); } else re(); }); },
  async loads(btn) { const b = CUR; await busy(btn, 'Reviewing loads', async () => { const o = await AG.loadAgent(b.prod, b.ctx.s, b.pt, b.req); b.st.loadOut = o; if (Object.keys(o.overrides).length) b.st.reqOverride = { ...(b.st.reqOverride || {}), ...o.overrides }; b.st.reqDone = true; logIt(b.st, 'Loads agent', Object.keys(o.overrides).length ? 'Changed ' + Object.entries(o.overrides).map(([k, v]) => `${k} to ${p4(v)}`).join(', ') : 'Confirmed the engine loads. ' + (o.notes[0] || '')); re(); }); },
  async archive(btn) { const b = CUR; await busy(btn, 'Searching archive', async () => { const o = await AG.archiveAgent(b.pt, b.req, CUR.cands, decide(CUR.cands)); applyDecision(b, { ...o, by: who() }); logIt(b.st, 'Archive agent', `${o.decision}${o.pn ? ' ' + o.pn : ''}. ${o.reasons[0] || ''}`); re(); }); },
  pickengine() { const b = CUR; const e = decide(CUR.cands); applyDecision(b, { ...e, reasons: [e.why], by: 'Engine' }); logIt(b.st, 'Archive search', `${e.decision}${e.pn ? ' ' + e.pn : ''}. ${e.why}`, 'Engine'); re(); },
  pick(btn) { const b = CUR; applyDecision(b, { decision: btn.dataset.v, pn: btn.dataset.pn || null, reasons: ['Chosen by the engineer'], by: 'Engineer' }); logIt(b.st, 'Engineer', `${btn.dataset.v}${btn.dataset.pn ? ' ' + btn.dataset.pn : ''}`, 'Engineer'); re(); },
  bomaccept() { const b = CUR; for (const p of b.ctx.parts.filter((x) => x.sub === b.pt.sub && x.fam)) { const bb = bundle(b.prod.id, b.mdl.id, p.id); if (bb.st.decision) continue; CUR.cands = archiveSearch(p.fam, bb.req, { ...bb.ev.params, _mat: bb.matKey }); const e = decide(CUR.cands); const save0 = CUR; CUR = { ...bb, cands: CUR.cands }; applyDecision(bb, { ...e, reasons: [e.why], by: 'Engine' }); CUR = save0; } b.st.bomDone = true; save(); re(); },
  async design(btn) { const b = CUR; await busy(btn, 'Design agent working', async () => { const start = b.st.params || solve(b.pt.fam, b.req, b.matKey).params; const o = await AG.designAgent(b.pt, b.req, start, b.matKey, (step, ev) => { if (viewer) viewer.setPart(ev.solids, step.mat || b.matKey, true); if (CAD) { CAD.update(ev.solids, ev.params, false); CAD.msg(`Design agent round ${step.round}: ${step.note || ''} ${step.pass ? '(all checks pass)' : '(' + (step.failing || []).length + ' failing)'}${step.accepted === false ? ' Rejected by engine.' : ''}`, 'agent'); } if (btn && btn.isConnected) btn.innerHTML = `<i class="spin"></i> Round ${step.round}${step.pass ? ', all pass' : ''}`; }); b.st.params = o.params; b.st.mat = o.mat; b.st.designTrace = o.trace; b.st.designBy = o.finishedBy; logIt(b.st, 'Design agent', `${o.trace.length - 1} rounds, ${o.pass ? 'all checks pass' : 'checks failing'}, finished by ${o.finishedBy}.`); re(); }); },
  async autosize(btn) { const b = CUR; await busy(btn, 'Sizing', async () => { const s = solve(b.pt.fam, b.req, b.matKey, FAMILIES[b.pt.fam].size(b.req, MATERIALS[b.matKey])); for (const t of s.trace) { const ev = evaluate(b.pt.fam, t.params, b.req, b.matKey); if (CAD) { CAD.update(ev.solids, ev.params, false); CAD.msg(`Engine solver step ${t.it}: ${t.failing.length ? 'failing ' + t.failing.join(', ') : 'all checks pass'}`, t.failing.length ? 'info' : 'ok'); } await new Promise((r) => setTimeout(r, 450)); } b.st.params = s.params; b.st.designBy = 'engine'; logIt(b.st, 'Engine solver', s.solved ? `Sized in ${s.iterations} steps` : 'Could not pass all checks', 'Engine'); re(); }); },
  solve() { const b = CUR; const s = solve(b.pt.fam, b.req, b.matKey, b.ev.params); b.st.params = s.params; b.st.designBy = 'engine'; logIt(b.st, 'Engine solver', s.solved ? `Solved in ${s.iterations} steps` : 'Could not pass all checks: ' + (s.stuck || []).join(', '), 'Engine'); re(); },
  resize() { const b = CUR; b.st.params = FAMILIES[b.pt.fam].size(b.req, MATERIALS[b.matKey]); save(); re(); },
  async pdf(btn) { const b = CUR; await busy(btn, 'Making PDF', async () => { const dr = LAST_DRAW && route().gate === 'g5' ? LAST_DRAW : drawingFor(b, null); download(`${pnOf(b)}_drawing.pdf`, await svgToPdf(dr.svg)); }); },
  svg() { const b = CUR; download(`${pnOf(b)}_drawing.svg`, (LAST_DRAW || drawingFor(b, null)).svg, 'image/svg+xml'); },
  dxf() { const b = CUR; download(`${pnOf(b)}.dxf`, toDXF(drawingFor(b, null)), 'application/dxf'); },
  step() { const b = CUR; const solids = b.ev.solids; const cad = { meshesForStep: () => meshes(solids) }; download(`${pnOf(b).toLowerCase()}.step`, stepFaceted(cad.meshesForStep(), { pn: pnOf(b), name: b.pt.name, desc: `${b.f.name}, ${b.ev.mat.name}` }), 'application/step'); },
  async asmdesign(btn) { const b = CUR; const sel = asmFor(b); if (!sel) return; await busy(btn, 'Designing assembly', async () => { await new Promise((r) => setTimeout(r, 50)); const ps = pstate(b.prod.id, b.mdl.id); const { log, res } = resolveAssembly(sel.asm, b.prod.id, b.mdl.id, ps); ASMLOG[sel.asm.id] = log; for (const id of new Set(sel.asm.members)) { const st = ps.parts[id]; if (st && !st.designBy) st.designBy = 'engine'; } const nf = log.filter((x) => x.kind === 'fix').length; logIt(b.st, 'Assembly agent', `${sel.asm.name}: ${log.filter((x) => x.kind === 'part').length} parts sized, ${nf} interface changes, ${res.pass ? 'all assembly checks pass' : res.checks.filter((c) => !c.pass).length + ' checks open'}.`, 'Engine'); save(); ASMANIM = true; toast(res.pass ? `${sel.asm.name} designed, all ${res.checks.length} checks pass` : 'Assembly designed with open checks'); re(); }); },
  asmbuild() { buildAnim(); },
  asmsection(btn) { if (!viewer) return; viewer.setSection(!viewer.section); btn.classList.toggle('on', viewer.section); },
  asmfit() { if (viewer && ASMRES) viewer.fitAssembly(ASMRES.view); },
  async asmpdf(btn) { const b = CUR; const sel = asmFor(b); if (!sel || !viewer) return; await busy(btn, 'Making PDF', async () => { const ex = viewer.explode, opt = viewer.asmOpt, sec = viewer.section; viewer.section = false; viewer.setAssembly(ASMRES, { ...opt, highlight: null, explode: 0 }); const snap = viewer.snapshotAsm(); viewer.section = sec; viewer.setAssembly(ASMRES, { ...opt, explode: ex, keepView: true }); const ru = rollup(b, ASMRES); const sv = assemblySheet({ title: `${b.prod.name} ${sel.asm.name}`.slice(0, 44), pn: asmPn(b, sel.asm), rev: 'A', product: `${b.prod.name} ${b.mdl.id}`, mass: ASMRES.mass, date: today(), drawnBy: 'Assembly agent', released: false, logo: LOGO, snap, bom: ru.rows.map((r) => ({ item: r.item, pn: r.pn, name: r.name, n: r.n, mass: r.mass })), dims: ASMRES.dims.concat([['Centre of gravity', ASMRES.cg.map((v) => Math.round(v)).join(', '), 'mm']]), notes: ['Parts to their own detail drawings and revisions', 'Pins greased on assembly, grease to ISO VG 220 EP', 'Bolted joints torqued to plant standard, marked', ASMRES.checks.every((c) => c.pass) ? `All ${ASMRES.checks.length} assembly checks pass` : 'Open assembly checks, engineer to review', 'Mass and CG from the 3D model, ±3%'] }); download(`${asmPn(b, sel.asm)}_assembly.pdf`, await svgToPdf(sv.svg)); }); },
  asmstep() { const b = CUR; const sel = asmFor(b); if (!sel || !viewer) return; download(`${asmPn(b, sel.asm).toLowerCase()}.step`, stepFaceted(viewer.assemblyMeshes(), { pn: asmPn(b, sel.asm), name: `${b.prod.name} ${sel.asm.name}`, desc: `${ASMRES.bom.length} items, ${ASMRES.mass.toFixed(1)} kg` }), 'application/step'); },
  asmbom() { const b = CUR; const sel = asmFor(b); if (!sel) return; const ru = rollup(b, ASMRES); download(`${asmPn(b, sel.asm)}_bom.csv`, csv([['Item', 'Part number', 'Description', 'Qty', 'Material', 'Unit mass kg', 'Unit cost Rs', 'Checks'], ...ru.rows.map((r) => [r.item, r.pn, r.name, r.n, r.mat, r.mass.toFixed(3), Math.round(r.unit), r.pass ? 'Pass' : 'Fail']), [], ['', '', 'Assembly labour', '', '', '', Math.round(ru.labour)], ['', '', 'Total with logistics', ru.pieces, '', ASMRES.mass.toFixed(1), Math.round(ru.total)]]), 'text/csv'); },
  creo() { cadExport('creo', null); }, family() { cadExport('family', null); },
  creodone() { CUR.st.creoDone = true; save(); re(); }, dfmdone() { const b = CUR; const D = downstream(b); const disp = { ...(b.st.dfmDisp || {}) }; for (const f of D.findings) if (!disp[f.id] || disp[f.id].action === 'open') disp[f.id] = { action: f.sev === 'fail' ? 'open' : 'accept', note: '', by: 'Engineer' }; b.st.dfmDisp = disp; b.st.dfmDone = true; b.st.dfaDone = true; save(); re(); },
  procdone() { CUR.st.procDone = true; save(); re(); }, costdone() { CUR.st.costDone = true; save(); re(); }, qualdone() { CUR.st.qualDone = true; save(); re(); },
  async dfm(btn) { const b = CUR; await busy(btn, 'DFM review', async () => { const D = downstream(b); const o = await AG.dfmAgent(b.pt, b.ev, D.findings); b.st.dfmDisp = { ...(b.st.dfmDisp || {}), ...o.disp }; b.st.dfmSummary = o.summary; let msg = o.summary; if (Object.keys(o.paramChanges).length) { const ev2 = evaluate(b.pt.fam, { ...b.ev.params, ...o.paramChanges }, b.req, b.matKey); if (ev2.pass) { b.st.params = ev2.params; msg += ' Design change applied.'; } else msg += ' Design change rejected by the engine.'; } b.st.dfmDone = true; logIt(b.st, 'DFM agent', msg); re(); }); },
  async dfa(btn) { const b = CUR; await busy(btn, 'DFA review', async () => { const { sub, res } = dfaFor(b); const o = await AG.dfaAgent(sub, res); b.st.dfaOut = o; b.st.dfaDone = true; logIt(b.st, 'DFA agent', o.comment || ''); re(); }); },
  async process(btn) { const b = CUR; await busy(btn, 'Planning process', async () => { const ops = processPlan(b.pt.fam, b.ev, b.req); const o = await AG.processAgent(b.pt, b.ev, ops, PLANT); const dec = { ...(b.st.procDec || {}) }; for (const [no, d] of Object.entries(o.dec)) if (d.action !== 'keep') dec[no] = d; for (const op of downstream({ ...b, st: { ...b.st, procDec: dec } }).ops) if (op.gap) dec[op.no] = { action: 'outsource', note: 'Outsourced: no capable machine in plant', by: 'engine' }; b.st.procDec = dec; b.st.procOut = o; b.st.procDone = true; logIt(b.st, 'Process agent', `${o.makeOrBuy}. ${o.summary}`); re(); }); },
  async cost(btn) { const b = CUR; await busy(btn, 'Costing', async () => { const o = await AG.costAgent(b.pt, b.ev, downstream(b).cost, b.pt.qty); b.st.costOut = o; b.st.costDone = true; logIt(b.st, 'Cost agent', o.comment); re(); }); },
  async quality(btn) { const b = CUR; await busy(btn, 'Writing FMEA', async () => { const D = downstream(b); const o = await AG.qualityAgent(b.pt, b.ev, D.dR.filter((r) => !r.by), D.pR.filter((r) => !r.by)); b.st.qualExtra = o.extra; b.st.qualActions = o.actions; b.st.qualSC = o.sc; b.st.qualDone = true; logIt(b.st, 'Quality agent', `${o.actions.length} actions, ${o.extra.length} new failure modes`); re(); }); },
  async release(btn) {
    const b = CUR; if (btn.closest('.agentpanel')) return busy(btn, 'Gate review', async () => { const { g, D } = gateItems(b); const o = await AG.releaseAgent(b.pt, { gate: g.items.map(([k, l, ok]) => ({ item: l, ok })), checks: b.ev.checks.map((c) => ({ check: c.name, pass: c.pass })), decision: b.st.decision, mass: b.ev.mass, cost: Math.round(D.cost.total), highAP: D.dR.concat(D.pR).filter((r) => r.ap === 'H' && !r.action).length }); b.st.relOut = o; logIt(b.st, 'Review board agent', `${o.ready ? 'Ready' : 'Not ready'}. ${o.summary}`); re(); });
    const by = ($('#approver').value || '').trim(); if (!by) return toast('Enter the approver name'); S.approver = by;
    const reuse = b.st.decision && b.st.decision.decision === 'reuse' && b.st.decision.pn; const pn = reuse ? b.st.decision.pn : `${b.prod.code}-${b.pt.fam.slice(0, 3).toUpperCase()}-${4000 + (S.released || []).length + 1}`;
    const rel = { pn, rev: reuse ? 'A1' : 'A', by, date: today() }; b.st.released = rel;
    const rec = { pn, rev: rel.rev, fam: b.pt.fam, name: b.pt.name, prod: b.prod.id, prodName: b.prod.name, ind: b.prod.ind, prog: `${b.mdl.id} (2026)`, plant: 'Bengaluru P1', year: 2026, status: 'Released', note: `Released in NPI Workbench by ${by}`, mat: b.matKey, params: { ...b.ev.params }, origin: `${b.mdl.id} ${b.pt.id}` };
    S.released = (S.released || []).concat([rec]); addToArchive(rec); logIt(b.st, 'Release', `${pn} rev ${rel.rev} released by ${by}`, 'Engineer'); toast(`Released ${pn}`); re();
  },
  unrelease() { const b = CUR; const pn = b.st.released.pn; b.st.released = null; S.released = (S.released || []).filter((r) => r.pn !== pn || r.year !== 2026); save(); re(); },
  csvproc() { const b = CUR; const D = downstream(b); download(`${pnOf(b)}_routing.csv`, csv([['Op', 'Operation', 'Machine', 'Minutes', 'Outsourced', 'Gap'], ...D.ops.map((o) => [o.no, o.op, o.mcName, o.min, o.out ? 'Yes' : '', o.gap ? o.why : ''])]), 'text/csv'); },
  csvfmea() { const b = CUR; const D = downstream(b); download(`${pnOf(b)}_fmea_control_plan.csv`, csv([['DFMEA'], ['Function', 'Failure mode', 'Effect', 'Cause', 'S', 'O', 'D', 'AP', 'Control', 'Action'], ...D.dR.map((r) => [r.fn, r.mode, r.eff, r.cause, r.S, r.O, r.D, r.ap, r.ctrl, r.action]), [], ['PFMEA'], ['Op', 'Operation', 'Failure mode', 'S', 'O', 'D', 'AP', 'Control', 'Action'], ...D.pR.map((r) => [r.no, r.op, r.mode, r.S, r.O, r.D, r.ap, r.ctrl, r.action || '']), [], ['CONTROL PLAN'], ['Op', 'Process', 'Characteristic', 'Class', 'Method', 'Frequency', 'Reaction'], ...D.cp.map((r) => [r.no, r.proc, r.ch, r.cls, r.meth, r.freq, r.react])]), 'text/csv'); },
  json() { const b = CUR; const D = downstream(b); download(`${pnOf(b)}_npi.json`, JSON.stringify({ product: b.prod.name, model: b.mdl.id, part: b.pt.name, family: b.f.name, requirements: b.req, decision: b.st.decision, material: b.ev.mat.name, params: b.ev.params, mass: b.ev.mass, checks: b.ev.checks.map(({ fix, ...c }) => c), dfm: D.findings, routing: D.ops, cost: D.cost, dfmea: D.dR, pfmea: D.pR, controlPlan: D.cp, release: b.st.released, log: b.st.log }, null, 2), 'application/json'); },
  async runall(btn) {
    const R = route(); const at = (g) => new Promise((res) => { go(R.prod, R.model, R.part, g); setTimeout(res, 350); });
    const click = async (a) => { const x = document.querySelector(`.agentpanel [data-a="${a}"]`); if (x) await A[a](x); };
    await busy(btn, 'Agents running', async () => {
      CUR.st.reqDone = true; save();
      await at('g2'); await click('archive');
      await at('g3'); CUR.st.bomDone = true; save();
      await at('g4'); await click('design');
      await at('g5'); { const x = document.querySelector('[data-a=asmdesign]'); if (x) { await A.asmdesign(x); await new Promise((r) => setTimeout(r, 1500)); } } await at('g6'); CUR.st.cadDone = true; save(); await at('g7'); await click('dfm'); await click('dfa');
      await at('g8'); CUR.st.creoDone = true; save();
      await at('g9'); await click('process');
      await at('g10'); await click('cost');
      await at('g11'); await click('quality');
      await at('g12'); await click('release'); toast('All agents done. Review the package and release.');
    });
  },
};
function meshes(solids) { return geometriesFor(solids).map(({ g }, i) => { const ng = g.index ? g.toNonIndexed() : g; const a = ng.attributes.position.array; const tris = []; for (let k = 0; k < a.length; k += 9) tris.push([[a[k], a[k + 1], a[k + 2]], [a[k + 3], a[k + 4], a[k + 5]], [a[k + 6], a[k + 7], a[k + 8]]]); return { tris, name: 'BODY_' + (i + 1) }; }); }

main.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'); if (a && A[a.dataset.a]) { e.preventDefault(); A[a.dataset.a](a); return; } const ao = e.target.closest('[data-asmopen]'); if (ao) { const R = route(); if (ao.dataset.asmopen !== R.part) go(R.prod, R.model, ao.dataset.asmopen, 'g5'); return; } const o = e.target.closest('[data-open]'); if (o) { const R = route(); go(R.prod, R.model, o.dataset.open, 'g2'); } });
main.addEventListener('change', (e) => {
  const b = CUR; if (!b) return; const t = e.target;
  if (t.dataset.spec) { const v = Number(t.value); if (Number.isFinite(v) && v > 0) { pstate(b.prod.id, b.mdl.id).spec[t.dataset.spec] = v; save(); re(); } }
  if (t.dataset.req) { const v = Number(t.value); if (Number.isFinite(v)) { b.st.reqOverride = { ...(b.st.reqOverride || {}), [t.dataset.req]: v }; save(); re(); } }
  if (t.dataset.p && !t.closest('.cad')) { b.st.params = evaluate(b.pt.fam, { ...b.ev.params, [t.dataset.p]: Number(t.value) }, b.req, b.matKey).params; save(); re(); }
  if (t.hasAttribute('data-mat') && !t.closest('.cad')) { b.st.mat = t.value; if (!b.st.params) b.st.params = { ...b.ev.params }; save(); re(); }
  if (t.dataset.disp) { b.st.dfmDisp = { ...(b.st.dfmDisp || {}), [t.dataset.disp]: { action: t.value, note: '', by: 'Engineer' } }; save(); renderStatus(b); }
  if (t.dataset.proc) { const dec = { ...(b.st.procDec || {}) }; if (!t.value) delete dec[t.dataset.proc]; else if (t.value === 'outsource') dec[t.dataset.proc] = { action: 'outsource', by: 'Engineer' }; else dec[t.dataset.proc] = { action: 'alternate', machine: t.value.slice(4), by: 'Engineer' }; b.st.procDec = dec; save(); re(); }
});

render();
