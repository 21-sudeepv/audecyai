// NPI flow after design: archive, DFM, DFA, process plan, should cost, FMEA, control plan, release gate.
import { PRODUCTS, allParts, modelSpec } from './catalog.js';
import { FAMILIES } from './families.js';
import { MATERIALS } from './materials.js';
import { evaluate, solve, makeContext, clampParam } from './engine.js';
import { area, rotPts } from './geom.js';

// ----------------------------------------------------------------- deterministic random
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ----------------------------------------------------------------- archive (past released designs since 2010)
const STATUS = [
  ['Released', 0.62, 'In production'], ['Released', 0.0, ''],
  ['Superseded', 0.12, 'Superseded by a later revision'],
  ['PPAP failed', 0.06, 'PPAP rejected: dimensional and capability issues'],
  ['Tooling scrapped', 0.06, 'Pattern or die scrapped, retooling needed'],
  ['Restricted', 0.07, 'Customer specific design, IP restricted'],
  ['Supplier discontinued', 0.07, 'Raw material or casting source discontinued'],
];
const PLANTS = ['Bengaluru P1', 'Hosur P2', 'Pune P3', 'Chennai P4', 'Jamshedpur P5'];
const PROGRAMMES = { excavator: ['AX120 (2011)', 'AX210 Mk1 (2013)', 'AX210 Mk2 (2018)', 'AX300 export (2020)'], truck: ['CT10 (2012)', 'CT16 (2016)', 'CT25 BS IV (2017)', 'CT31 (2021)'], tractor: ['TR30 (2010)', 'TR45 (2014)', 'TR55 (2019)', 'TR65 export (2022)'], cylinder: ['Agri tipper (2011)', 'Backhoe loader (2015)', 'Crane (2019)', 'Excavator OEM (2023)'], pump: ['CP32 (2012)', 'CP100 (2016)', 'CP250 fire (2020)'], conveyor: ['Cement plant (2013)', 'Coal handling (2017)', 'Port stacker (2021)'], elevator: ['EL544 (2012)', 'EL884 MRL (2017)', 'EL1350 (2022)'], drone: ['AG8 (2020)', 'AG12 (2022)', 'AG20 (2024)'], crane: ['EOT 10 t (2012)', 'EOT 25 t steel plant (2016)', 'Goliath 40 t (2020)'], wind: ['WT225 (2011)', 'WT600 (2015)', 'WT800 (2019)'], bogie: ['Casnub 22W (2010)', 'Casnub 22HS (2014)', 'LCCF 25 t (2021)'] };

let ARCHIVE = null;
export function buildArchive() {
  if (ARCHIVE) return ARCHIVE; const out = []; let seq = 1000;
  for (const prod of PRODUCTS) for (const mdl of prod.models) {
    const ctx = makeContext(prod.id, mdl.id, { parts: {} });
    for (const pt of ctx.parts) {
      if (!pt.fam) continue; const f = FAMILIES[pt.fam]; const R = rng(hash(prod.id + mdl.id + pt.id)); const n = 2 + (R() < 0.5 ? 1 : 0);
      const base = ctx.design(pt.id);
      for (let i = 0; i < n; i++) {
        const k = 0.8 + R() * 0.5; const p = { ...base.params };
        for (const d of f.params) if (!d.fixed && typeof p[d.k] === 'number') { if (d.list) { const j = d.list.indexOf(p[d.k]); const jj = Math.max(0, Math.min(d.list.length - 1, j + (k > 1.15 ? 1 : k < 0.92 ? -1 : 0))); p[d.k] = d.list[jj]; } else if (d.k !== 'nb' && d.k !== 'z' && d.k !== 'bi' && d.k !== 'ng') p[d.k] = p[d.k] * (0.92 + (k - 0.8) * 0.6); }
        if (R() < 0.25) for (const d of f.params) if (d.fixed && typeof p[d.k] === 'number' && d.k !== 'L' && d.k !== 'Lf') p[d.k] = Math.round(p[d.k] * (R() < 0.5 ? 0.9 : 1.12));
        clampParam(f, p); if (f.norm) f.norm(p, {});
        let u = R(), st = STATUS[0]; for (const s of STATUS) { if (u < s[1]) { st = s; break; } u -= s[1]; }
        const progs = PROGRAMMES[prod.id]; const prog = progs[Math.floor(R() * progs.length)]; const year = +prog.match(/\((\d{4})\)/)[1] + Math.floor(R() * 3);
        const mats = f.mats; const mk = R() < 0.8 ? (pt.mat || f.mat) : mats[Math.floor(R() * mats.length)];
        out.push({ pn: `${prod.code}-${pt.fam.slice(0, 3).toUpperCase()}-${seq++}`, rev: 'ABCDE'[Math.floor(R() * 4)], fam: pt.fam, name: `${pt.name}`, prod: prod.id, prodName: prod.name, ind: prod.ind, prog, plant: PLANTS[Math.floor(R() * PLANTS.length)], year: Math.min(2025, year), status: st[0], note: st[2] || (R() < 0.3 ? 'Field return rate below 200 ppm' : R() < 0.5 ? 'Cpk ≥ 1.67 on key characteristics' : ''), mat: mk, params: p, origin: `${mdl.id} ${pt.id}` });
      }
    }
  }
  ARCHIVE = out; return out;
}
export function addToArchive(rec) { buildArchive(); ARCHIVE.unshift(rec); }
export const USABLE = (s) => s === 'Released' || s === 'Superseded';

export function archiveSearch(famId, req, target, limit = 8) {
  const f = FAMILIES[famId]; const recs = buildArchive().filter((r) => r.fam === famId); const res = [];
  const tEv = evaluate(famId, target, req, target._mat);
  for (const r of recs) {
    const ev = evaluate(famId, r.params, req, r.mat); const passN = ev.checks.filter((c) => c.pass).length; const pf = passN / Math.max(1, ev.checks.length);
    let ln = 0, nn = 0, im = 0, ni = 0; const mism = [];
    for (const d of f.params) { const a = r.params[d.k], b = target[d.k]; if (typeof a !== 'number' || typeof b !== 'number') continue; if (d.fixed) { ni++; if (Math.abs(a - b) <= Math.max(0.5, 0.005 * Math.abs(b))) im++; else mism.push(`${d.l} ${a} vs ${b}`); } else if (a > 0 && b > 0) { ln += Math.abs(Math.log(a / b)); nn++; } }
    const sim = Math.exp(-2 * (nn ? ln / nn : 0)); const imf = ni ? im / ni : 1;
    const pen = USABLE(r.status) ? 0 : 0.25; const score = Math.max(0, 0.5 * sim + 0.3 * pf + 0.2 * imf - pen);
    const massRatio = tEv.mass ? ev.mass / tEv.mass : 1;
    let verdict = 'new';
    if (r.status === 'Released' && ev.pass && imf === 1 && massRatio <= 1.15) verdict = 'reuse';
    else if (USABLE(r.status) && score >= 0.55) verdict = 'modify';
    res.push({ rec: r, score, sim, pf, imf, mism, pass: ev.pass, failing: ev.checks.filter((c) => !c.pass).map((c) => c.name), mass: ev.mass, massRatio, verdict });
  }
  res.sort((a, b) => b.score - a.score); return res.slice(0, limit);
}
export function decide(cands) {
  const reuse = cands.find((c) => c.verdict === 'reuse'); if (reuse) return { decision: 'reuse', pn: reuse.rec.pn, why: `${reuse.rec.pn} rev ${reuse.rec.rev} passes every check under the new loads and matches all interfaces.` };
  const mod = cands.find((c) => c.verdict === 'modify'); if (mod) return { decision: 'modify', pn: mod.rec.pn, why: `${mod.rec.pn} is close (score ${(mod.score * 100).toFixed(0)}%) but ${mod.failing.length ? 'fails ' + mod.failing.slice(0, 2).join(', ') : 'differs at ' + mod.mism.slice(0, 2).join(', ')}. Start from it and resize.` };
  return { decision: 'new', pn: null, why: 'No released design is close enough. Design new.' };
}

// ----------------------------------------------------------------- DFM
function distToEdges(pt, poly) { let best = 1e9; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy)); } return best; }
export function dfm(famId, ev, req) {
  const f = FAMILIES[famId], m = ev.mat, p = ev.params, out = []; const bb = ev.bbox || { dx: 0, dy: 0, dz: 0 }; const D = Math.max(bb.dx, bb.dy), L = bb.dz;
  const add = (id, rule, value, limit, sev, rec) => out.push({ id, rule, value, limit, sev, rec });
  const lathe = ev.solids.filter((s) => s.t === 'lathe'); const exts = ev.solids.filter((s) => s.t === 'ext');
  if (['turned', 'turned_ht', 'tube', 'gear', 'forge_turned', 'fab_turned'].includes(f.proc) && lathe.length) {
    const sl = L / Math.max(1, D); if (sl > 10) add('slender', 'Slenderness L/D for turning', sl.toFixed(1), '≤ 10 without steady rest', sl > 20 ? 'warn' : 'info', 'Plan steady rest or turn between centres');
    const stockV = Math.PI / 4 * (D + 4) ** 2 * (L + 6); const vNet = ev.mass / m.rho * 1e9; const util = vNet / stockV;
    if (f.proc !== 'tube' && util < 0.35) add('stock', 'Bar stock utilisation', (util * 100).toFixed(0) + '%', '≥ 35%', 'warn', 'Consider tube stock, forging or a near net blank to cut swarf');
    const rs = []; for (const s of lathe) { const rmax = Math.max(...s.pts.map((q) => q[0])); for (let i = 1; i < s.pts.length; i++) if (Math.min(s.pts[i][0], s.pts[i - 1][0]) > 0.35 * rmax && Math.abs(s.pts[i][1] - s.pts[i - 1][1]) < 1e-6) rs.push([s.pts[i - 1][0], s.pts[i][0]]); }
    for (const [a, b] of rs) { const r = Math.max(a, b) / Math.max(0.1, Math.min(a, b)); if (r > 1.5 && Math.min(a, b) > 3) { add('step', 'Shoulder step ratio', r.toFixed(2), '≤ 1.5', 'warn', 'Add fillet R ≥ 0.1d and undercut for grinding'); break; } }
  }
  const fits = Object.values(f.fits(p) || {}); const fine = fits.filter((x) => /[5-7]$/.test(x)); if (fine.length) add('fits', 'Fine fits need finishing', fine.join(', '), 'IT7 or coarser by turning', 'info', 'Grinding, fine boring or reaming added to the routing');
  if (m.ht && /Carburised/.test(m.ht)) add('case', 'Carburising distortion', 'Case hardened', 'Grind allowance 0.15 to 0.25', 'info', 'Leave grind stock on bores and teeth');
  if (['plate', 'fab', 'rolled'].includes(f.proc) || famId === 'bracket' || famId === 'link') {
    const t = p.t || p.tf || 0;
    for (const s of exts) { for (const h of s.holes) { const xs = h.map((q) => q[0]), ys = h.map((q) => q[1]); const dh = Math.max(...xs) - Math.min(...xs); const c = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2]; const e = distToEdges(c, s.outer); if (h.length > 20 && e < 1.5 * dh / 2 + dh * 0.25 && s.tag !== 'end') { add('edge', 'Hole close to edge', (e - dh / 2).toFixed(1) + ' mm ligament', '≥ 0.75 × hole', 'warn', 'Move hole inboard or increase edge'); break; } if (h.length > 20 && dh < s.d && s.d <= 25 && m.form !== 'layup') { add('holesize', 'Laser hole smaller than thickness', `Ø${dh.toFixed(1)} in ${s.d} mm`, 'hole ≥ thickness', 'warn', 'Drill after cutting, or enlarge the hole'); break; } } }
    if (t > 25) add('thick', 'Plate thicker than laser limit', t + ' mm', '≤ 25 mm on 6 kW laser', 'info', 'Plasma or oxy fuel cut, machine critical edges');
  }
  if (f.proc === 'fab') { const r = p.tf / p.tw; if (r > 2.5) add('wratio', 'Plate thickness ratio at weld', r.toFixed(1), '≤ 2.5', 'warn', 'Taper the thicker plate or add a transition'); if (Math.max(p.tf, p.tw) > 25) add('preheat', 'Preheat needed', Math.max(p.tf, p.tw) + ' mm', '> 25 mm S355', 'info', 'Preheat 100 °C, welding procedure to ISO 15614'); add('weldlen', 'Weld length', ((4 * p.L) / 1000).toFixed(1) + ' m', 'Fillet a = 0.7t', 'info', 'Fixture with pre camber to offset distortion'); }
  if (/cast/.test(f.proc) || f.proc === 'casting') { const mins = Math.min(...Object.entries(p).filter(([k]) => /^(t|tw|ts|tb|th|wp|tf)$/.test(k)).map(([, v]) => v).concat([99])); const lim = m.key === 'SG500' ? 6 : m.key === 'GG25' ? 5 : 6; if (mins < lim) add('castmin', 'Minimum cast section', mins + ' mm', `≥ ${lim} mm sand cast`, 'fail', 'Thicken section or change to machined part'); add('draft', 'Draft on cast faces', '1° to 2°', 'Pattern draft', 'info', 'Add draft on all unmachined faces; machining allowance 3 mm'); }
  if (famId === 'spring') { const Cx = p.D / p.d; if (Cx < 5) add('coil', 'Tight index is hard to coil', Cx.toFixed(1), '≥ 5 preferred', 'warn', 'Increase coil diameter if space allows'); if (p.d > 16) add('hot', 'Wire over 16 mm', p.d + ' mm', 'Cold coil ≤ 16 mm', 'info', 'Hot coiled by specialist supplier'); }
  if (famId === 'gear') { if (p.m >= 8) add('hob', 'Large module hob', 'm ' + p.m, 'Check hob stock', 'info', 'Confirm hob availability or use gear shaping'); if (p.b / p.m < 8) add('narrow', 'Narrow face width', (p.b / p.m).toFixed(1) + ' m', '≥ 8 m preferred', 'info', 'Lead crowning not needed'); }
  if (famId === 'tube' && m.form === 'layup') { if (p.Do / p.t > 25) add('crush', 'Thin wall carbon tube at clamps', (p.Do / p.t).toFixed(0), 'D/t ≤ 25 at clamp zones', 'warn', 'Add local wrap or bonded sleeve at clamps'); }
  if (m.form === 'rotomold') { if (p.t < 3) add('roto', 'Rotomould wall too thin', p.t + ' mm', '≥ 3 mm', 'fail', 'Increase wall to 3 mm or more'); if (p.t > 8) add('rotothick', 'Thick rotomould wall', p.t + ' mm', '≤ 8 mm', 'warn', 'Long cycle; add ribs instead'); }
  if (m.form === 'sheet' && p.t < 1.2) add('sheet', 'Sheet too thin to weld', p.t + ' mm', '≥ 1.2 mm', 'warn', 'Use 1.2 mm minimum');
  if (m.cost > 1000) add('matcost', 'High cost material', 'Rs ' + m.cost + '/kg', 'Check alternative', 'info', 'Confirm grade is needed');
  return out;
}

// ----------------------------------------------------------------- plant and process plan
export const PLANT = [
  { k: 'saw', name: 'Bandsaw', rate: 600, env: { dia: 700 } },
  { k: 'lathe', name: 'CNC turning centre', rate: 1400, env: { dia: 350, len: 800 } },
  { k: 'hlathe', name: 'Heavy CNC lathe', rate: 2200, env: { dia: 900, len: 4000 } },
  { k: 'vmc', name: 'Vertical machining centre', rate: 1600, env: { x: 1000, y: 550, z: 550 } },
  { k: 'hmc', name: 'Horizontal machining centre', rate: 2400, env: { x: 1600, y: 1200, z: 1200 } },
  { k: 'drill', name: 'Radial drill', rate: 700, env: { x: 1500, y: 1500 } },
  { k: 'cgrind', name: 'Cylindrical grinder', rate: 1500, env: { dia: 320, len: 1500 } },
  { k: 'hone', name: 'Honing machine', rate: 1500, env: { dia: 320, len: 3000 } },
  { k: 'hob', name: 'Gear hobber', rate: 1800, env: { dia: 800, mod: 12 } },
  { k: 'ggrind', name: 'Gear grinder', rate: 3000, env: { dia: 600, mod: 10 } },
  { k: 'laser', name: 'Fibre laser 6 kW', rate: 2500, env: { x: 3000, y: 1500, t: 25 } },
  { k: 'plasma', name: 'CNC plasma', rate: 1800, env: { x: 6000, y: 2500, t: 60 } },
  { k: 'weld', name: 'MIG welding cell', rate: 1100, env: { len: 8000 } },
  { k: 'induct', name: 'Induction hardening', rate: 1300, env: { dia: 250, len: 2000 } },
  { k: 'balance', name: 'Balancing machine', rate: 1200, env: { dia: 1200 } },
  { k: 'coil', name: 'Spring coiler', rate: 1200, env: { wire: 16 } },
  { k: 'test', name: 'Pressure and function test', rate: 1000, env: {} },
  { k: 'blast', name: 'Shot blasting', rate: 800, env: {} },
  { k: 'paint', name: 'Paint booth', rate: 700, env: {} },
  { k: 'cmm', name: 'CMM inspection', rate: 1800, env: { x: 1200, y: 1000, z: 800 } },
  { k: 'layout', name: 'Inspection layout table', rate: 900, env: { x: 15000 } },
  { k: 'sgrind', name: 'Spring end grinder', rate: 1000, env: { dia: 450 } },
  { k: 'pbrake', name: 'Press brake 400 t, 8 m', rate: 2000, env: { x: 8200, t: 10 } },
  { k: 'roll', name: 'Plate rolling machine', rate: 1400, env: { x: 3000, t: 40 } },
];
const MC = Object.fromEntries(PLANT.map((m) => [m.k, m]));

export function processPlan(famId, ev, req, plant = PLANT) {
  const f = FAMILIES[famId], m = ev.mat, p = ev.params, bb = ev.bbox || { dx: 0, dy: 0, dz: 0 }; const D = Math.max(bb.dx, bb.dy), L = bb.dz;
  const avail = Object.fromEntries(plant.map((x) => [x.k, x])); const ops = []; const kg = ev.mass;
  const vNet = (kg / m.rho) * 1e9; const fitsN = Object.values(f.fits(p) || {}).filter((x) => /[5-7]$/.test(x)).length;
  const holesN = ev.solids.reduce((a, s) => a + (s.t === 'ext' ? s.holes.length : 0), 0);
  const op = (name, k, min, extra = {}) => { const mc = avail[k]; let gap = !mc; let why = gap ? 'Not in this plant' : '';
    if (mc && mc.env) { const e = mc.env; if (e.dia && D > e.dia) { gap = true; why = `Ø${D.toFixed(0)} over ${e.dia}`; } if (e.len && L > e.len) { gap = true; why = `length ${L.toFixed(0)} over ${e.len}`; } if (e.x && Math.max(D, L) > e.x && !e.dia) { gap = true; why = `size ${Math.max(D, L).toFixed(0)} over ${e.x}`; } if (e.t && (p.t || 0) > e.t) { gap = true; why = `thickness over ${e.t}`; } if (e.mod && (p.m || 0) > e.mod) { gap = true; why = `module over ${e.mod}`; } if (e.wire && (p.d || 0) > e.wire) { gap = true; why = `wire over ${e.wire}`; } }
    ops.push({ no: (ops.length + 1) * 10, op: name, mc: k, mcName: mc ? mc.name : k, min: +min.toFixed(1), gap, why, out: false, ...extra }); };
  const out = (name, rsPerKg, fixed = 0, note = '') => ops.push({ no: (ops.length + 1) * 10, op: name, mc: 'out', mcName: 'Outsourced', min: 0, gap: false, out: true, rs: rsPerKg * kg + fixed, note });
  const turnMc = D <= 350 && L <= 800 ? 'lathe' : 'hlathe';
  const removed = (frac) => (vNet * frac) / 1000; const tTurn = (cm3) => 4 + cm3 / (150 * m.mach) + 1.2 * (ev.solids[0] && ev.solids[0].pts ? Math.min(12, ev.solids[0].pts.length / 3) : 3);
  switch (f.proc) {
    case 'turned': case 'turned_ht': {
      const stock = (Math.PI / 4) * (D + 4) ** 2 * (L + 6) / 1000; op('Saw bar to length', 'saw', 2 + D / 60);
      op('Turn complete, both ends', turnMc, tTurn(Math.max(0, stock - vNet / 1000)));
      if ((famId === 'shaft' && !req.nokey) || famId === 'pin' || holesN) op('Mill keyway, drill cross holes', L > 1000 ? 'hmc' : 'vmc', 3 + holesN * 1.2 + (famId === 'shaft' ? 4 : 0));
      if (f.proc === 'turned_ht') { if (famId === 'pin' || famId === 'rod') op('Induction harden', 'induct', 2 + L / 200); else out('Harden and temper / carburise', /Carburised/.test(m.ht) ? 55 : 30, 0, m.ht); }
      if (famId === 'rod') out('Hard chrome plating', 0, (Math.PI * p.d * p.L) * 0.0004, '20 to 25 micron');
      if (fitsN) op('Grind fits', 'cgrind', 3 + fitsN * 4 + L / 150);
      break;
    }
    case 'tube': op('Cut honed tube', 'saw', 3 + D / 50); op('Turn ends, weld prep, thread', turnMc, 10 + D / 15); op('Weld base, full penetration', 'weld', 6 + (Math.PI * D) / 250 * Math.ceil((p.t || 5) / 6)); op('Hone bore', 'hone', 5 + L / 100); op('Proof pressure test', 'test', 6); op('Paint', 'paint', 4); break;
    case 'gear': out('Forge blank', 45, 0, 'Closed die forging'); op('Turn blank', turnMc, tTurn(removed(0.25))); op('Hob teeth', 'hob', 0.02 * p.z * (p.b + 20) * Math.sqrt(p.m / 3) + 6); op('Slot keyway', 'vmc', 5); out('Carburise, harden, temper', 55, 0, m.ht); if (p.m <= 10) op('Grind teeth', 'ggrind', 0.03 * p.z * (p.b + 10) + 8); op('Grind bore', 'cgrind', 6); break;
    case 'cast_turned': out('Casting from foundry', 0, 0, 'Material cost includes casting'); op('Turn faces and bores', turnMc, tTurn(removed(0.12))); if (holesN) op('Drill holes', D > 550 ? 'drill' : 'vmc', 2 + holesN * 1.0); if (['sheave', 'impeller', 'disc'].includes(famId)) op('Dynamic balance', 'balance', 8); op('Paint', 'paint', 4); break;
    case 'forge_turned': out('Forge blank', 45, 0, 'Closed die forging'); op('Turn', turnMc, tTurn(removed(0.2))); op('Drill PCD holes', 'vmc', 2 + holesN * 1.0); break;
    case 'forge_machined': out('Forge or flame cut blank', 45, 0, ''); op('Mill faces, bore eyes', Math.max(D, L) > 1000 ? 'hmc' : 'vmc', 8 + holesN * 3); if (/Hardened|QT/i.test(m.ht + m.name)) out('Harden and temper', 30, 0, m.ht); op('Shot blast', 'blast', 3); break;
    case 'plate': { const t = p.t || 6; const per = ev.solids.reduce((a, s) => a + (s.t === 'ext' ? perim(s.outer) + s.holes.reduce((b, h) => b + perim(h), 0) : 0), 0); if (m.form === 'layup') { out('Carbon sheet, CNC routed', 0, 0, 'Material includes sheet'); } else { const useLaser = t <= 25; op(useLaser ? 'Laser cut profile and holes' : 'Plasma cut profile', useLaser ? 'laser' : 'plasma', 1 + per / (useLaser ? 6000 / Math.pow(t, 0.8) : 2000 / Math.pow(t, 0.4)) + holesN * 0.1); } if (fitsN || famId === 'bracket') op('Drill and ream fitted holes', 'drill', 2 + holesN * 0.6); if (m.form !== 'layup' && m.key !== 'AL6061') op('Paint', 'paint', 3); break; }
    case 'fab': { const per = 2 * (p.B + p.H); op('Plasma cut flange and web plates', 'plasma', 4 + (4 * p.L) / 2500); op('Tack, fixture and weld box', 'weld', 15 + (4 * p.L) / 250 * Math.ceil(Math.max(p.tf, p.tw) / 8)); if (p.L > 3000) out('Stress relieve', 12, 0, 'Furnace'); op('Shot blast', 'blast', 4 + per / 500); op('Paint', 'paint', 6 + per / 400); op('Check straightness and size', 'layout', 8); break; }
    case 'rolled': op('Cut rolled section to length', 'saw', 2); op('Drill bolt holes', 'drill', 2 + holesN * 0.8); out('Through harden', 30, 0, m.ht); op('Paint', 'paint', 2); break;
    case 'pressed': out('Slit and blank strip from coil', 6, 0, 'Coil processor'); op('Press brake form C section', 'pbrake', 8 + p.L / 1000); op('CNC punch frame holes', 'pbrake', 6 + p.L / 800); op('E-coat', 'paint', 4 + p.L / 2000); op('Check straightness and holes', 'layout', 6); break;
    case 'wheel': out('Forge and roll wheel blank', 40, 0, 'Wheel and axle plant'); op('Turn tread, flange, web and bore', 'hlathe', 25 + D / 40); out('Rim quench and temper', 25, 0, m.ht); op('Ultrasonic test', 'test', 8); op('Balance', 'balance', 6); break;
    case 'weldment': op('Plasma cut shell, sides and bosses', 'plasma', 10 + p.W / 200); op('Roll shell', 'roll', 15 + p.W / 150); op('Fixture and weld', 'weld', 40 + p.W / 30); op('Line bore hinge bosses', 'hmc', 25); op('Shot blast', 'blast', 8); op('Paint', 'paint', 10); break;
    case 'casting': out('Casting from foundry', 0, 0, 'Includes HT'); op('Fettle and check pocket', 'blast', 4); break;
    case 'spring': if (p.d <= 16) op('Coil spring', 'coil', 2 + p.n * 0.3); else out('Hot coil spring', 25, 0, 'Specialist supplier'); out('Stress relieve, shot peen', 20, 0, ''); op('Grind ends', 'sgrind', 3); op('Preset and test rate', 'test', 3); break;
    case 'fab_turned': op('Cut shell tube and discs', 'saw', 4); op('Turn shaft', turnMc, tTurn(removed(0.1))); op('Weld discs to shell and hub', 'weld', 10 + (Math.PI * p.D * 2) / 250 * 2); op('Finish turn shell, crown', 'hlathe', 12 + p.Lf / 100); op('Balance', 'balance', 8); op('Paint', 'paint', 6); break;
    case 'composite': out('Carbon tube, roll wrapped', 0, 0, 'Material includes tube'); op('Cut and sand clamp zones', 'saw', 3); op('Bond end fittings', 'test', 8); break;
    case 'rotomold': out('Rotomoulding', 0, 0, 'Material includes moulding'); op('Trim and drill fittings', 'drill', 6); op('Leak test', 'test', 5); break;
    default: op('Machine', turnMc, 10);
  }
  op('Final inspection', Math.max(D, L) > 1100 ? 'layout' : 'cmm', 4 + Math.min(20, Object.keys(p).length));
  return ops;
}
const perim = (poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };

// ----------------------------------------------------------------- should cost
export function shouldCost(famId, ev, ops, annual) {
  const f = FAMILIES[famId], m = ev.mat, kg = ev.mass, p = ev.params; const bb = ev.bbox || { dx: 0, dy: 0, dz: 0 }; const D = Math.max(bb.dx, bb.dy), L = bb.dz;
  let gross = kg, rate = m.cost, matNote = '';
  switch (f.proc) {
    case 'turned': case 'turned_ht': { const stock = (Math.PI / 4) * (D + 4) ** 2 * (L + 6) * m.rho * 1e-9; gross = stock; matNote = 'Bar stock'; break; }
    case 'tube': gross = kg * 1.08; matNote = 'Honed tube'; break;
    case 'gear': case 'forge_turned': case 'forge_machined': gross = kg * 1.35; rate = m.cost + 45; matNote = 'Forging weight'; break;
    case 'cast_turned': case 'casting': gross = kg * 1.15; matNote = 'Casting weight, price per kg'; break;
    case 'wheel': gross = kg * 1.25; rate = m.cost + 30; matNote = 'Forged wheel blank'; break;
    case 'pressed': gross = kg / 0.93; matNote = 'Strip from coil'; break;
    case 'weldment': gross = kg / 0.8; matNote = 'Plate with nesting loss'; break;
    case 'plate': case 'fab': case 'rolled': gross = kg / 0.78; matNote = 'Plate with nesting loss'; break;
    case 'spring': gross = kg * 1.05; matNote = 'Wire'; break;
    case 'fab_turned': gross = kg * 1.2; matNote = 'Tube, plate and bar'; break;
    case 'composite': gross = kg * 1.4; matNote = 'Layup with scrap'; break;
    case 'rotomold': gross = kg * 1.06; matNote = 'Powder'; break;
  }
  const material = gross * rate;
  const machining = ops.filter((o) => !o.out).reduce((a, o) => a + (o.min / 60) * (MC[o.mc] ? MC[o.mc].rate : 1500), 0);
  const outsourced = ops.filter((o) => o.out).reduce((a, o) => a + (o.rs || 0), 0);
  const big = Math.max(D, L);
  let tooling = 25000; let toolNote = 'Fixtures and gauges';
  if (/cast/.test(f.proc)) { tooling = 40000 + big * 120; toolNote = 'Pattern, core box, fixtures'; }
  if (/forge|gear/.test(f.proc)) { tooling = 150000 + big * 300; toolNote = 'Forging die, fixtures'; }
  if (f.proc === 'rotomold') { tooling = 250000 + big * 200; toolNote = 'Rotomould tool'; }
  if (f.proc === 'wheel') { tooling = 220000 + big * 120; toolNote = 'Forging and rolling dies'; }
  if (f.proc === 'pressed') { tooling = 180000; toolNote = 'Press brake tools and punch dies'; }
  if (f.proc === 'weldment') { tooling = 120000 + big * 30; toolNote = 'Weld and line bore fixture'; }
  if (f.proc === 'fab' || f.proc === 'fab_turned') { tooling = 60000 + big * 15; toolNote = 'Weld fixture'; }
  const life = Math.max(1, annual * 3); const toolPer = tooling / life;
  const overhead = 0.18 * (machining + outsourced); const sub = material + machining + outsourced + toolPer + overhead; const margin = 0.1 * sub;
  return { gross, rate, matNote, material, machining, outsourced, tooling, toolNote, toolPer, overhead, margin, total: sub + margin, annual };
}

// ----------------------------------------------------------------- DFA (per sub assembly, Boothroyd style)
export function dfa(items) {
  // items: [{name, qty, fam|null, mass, ins, alpha, beta, essential, bolts}]
  let t = 0, nmin = 0, count = 0; const rows = [];
  for (const it of items) {
    const th = 1.13 + 0.06 * ((it.alpha + it.beta) / 180) + (it.mass > 25 ? 8 : it.mass > 10 ? 3 : it.mass > 2 ? 0.8 : 0);
    const ti = { slide: 1.5, press: 4.0, screw: 6.0, snap: 1.0 }[it.ins || 'slide'] + (it.mass > 25 ? 6 : 0);
    const q = Math.min(it.qty, 50); const ess = it.essential ? q : 0; nmin += ess; count += q; t += q * (th + ti);
    rows.push({ name: it.name, qty: it.qty, th, ti, total: q * (th + ti), essential: !!it.essential, why: it.why || '' });
    if (it.bolts) { const qb = Math.min(it.bolts * it.qty, 120); count += qb; t += qb * (1.5 + 6.5); rows.push({ name: `Fasteners for ${it.name}`, qty: it.bolts * it.qty, th: 1.5, ti: 6.5, total: qb * 8, essential: false, why: 'Fastener, not a theoretical minimum part' }); }
  }
  const eff = t ? (3 * nmin) / t : 0;
  return { rows, time: t, nmin, count, eff };
}

// ----------------------------------------------------------------- FMEA and control plan
export function occurrenceFromMargin(mg) { if (mg == null) return 4; if (mg < 0) return 8; if (mg < 0.05) return 6; if (mg < 0.1) return 5; if (mg < 0.25) return 4; if (mg < 0.5) return 3; return 2; }
export function ap(S, O, D) { if (S >= 9 && O >= 4) return 'H'; if (S >= 9 && O >= 2 && D >= 5) return 'H'; if (S >= 7 && O >= 6) return 'H'; if (S >= 7 && O >= 4 && D >= 5) return 'M'; if (S >= 7 && O >= 4) return 'M'; if (S >= 5 && O >= 5) return 'M'; return 'L'; }
export function dfmea(famId, ev) {
  const f = FAMILIES[famId]; const byId = Object.fromEntries(ev.checks.map((c) => [c.id, c]));
  return f.fm.map(([fn, mode, eff, cause, S, ctrl, chk]) => { const O = occurrenceFromMargin(byId[chk] ? byId[chk].margin : null); const D = /test|proof|dyno|tap/i.test(ctrl) ? 3 : 4; return { fn, mode, eff, cause, S, O, D, rpn: S * O * D, ap: ap(S, O, D), ctrl, action: ap(S, O, D) === 'L' ? '' : S >= 9 ? 'Add validation test before PPAP and raise margin' : 'Review margin with design lead' }; });
}
const PF = { saw: ['Length out of tolerance', 4, 3, 2, 'Stop gauge, first off'], lathe: ['Diameter out of tolerance', 6, 4, 3, 'SPC, air gauge'], hlathe: ['Diameter out of tolerance', 6, 4, 3, 'SPC, gauge'], vmc: ['Hole position error', 6, 3, 3, 'CMM first off, fixture poka yoke'], hmc: ['Bore position error', 6, 3, 3, 'CMM first off'], drill: ['Hole missing or burr', 5, 3, 4, 'Template check'], cgrind: ['Grinding burn', 7, 3, 5, 'Nital etch per lot'], hone: ['Bore finish out', 6, 3, 3, 'Profilometer'], hob: ['Profile or lead error', 6, 3, 3, 'Gear tester'], ggrind: ['Grind burn on flanks', 7, 3, 5, 'Nital etch'], laser: ['Dross and burr', 3, 5, 3, 'Visual, deburr'], plasma: ['Bevel and dross', 4, 5, 3, 'Visual, grind'], weld: ['Lack of fusion, porosity', 8, 4, 5, 'Weld procedure, UT or MPI'], induct: ['Hardness or depth low', 7, 3, 4, 'Hardness per batch, cut section'], balance: ['Residual unbalance', 5, 3, 2, '100% balance record'], coil: ['Free length out', 5, 4, 2, '100% gauge'], test: ['Leak not detected', 9, 2, 3, 'Calibrated test, master part daily'], blast: ['Surface not clean', 3, 3, 3, 'Visual standard Sa 2.5'], paint: ['Low film thickness', 3, 4, 3, 'DFT gauge'], cmm: ['Wrong program or datum', 6, 2, 3, 'Program approval'], out: ['Supplier process out of spec', 7, 3, 4, 'Supplier PPAP, incoming check'] };
export function pfmea(ops) { return ops.map((o) => { const r = PF[o.mc] || PF.out; return { no: o.no, op: o.op, mode: r[0], S: r[1], O: r[2], D: r[3], rpn: r[1] * r[2] * r[3], ap: ap(r[1], r[2], r[3]), ctrl: r[4] }; }); }
export function controlPlan(famId, ev, ops) {
  const f = FAMILIES[famId]; const rows = []; const kc = f.kc(ev.params);
  const last = ops[ops.length - 1]; for (const [ch, meth, freq] of kc) rows.push({ no: last ? last.no : 10, proc: 'Final inspection', ch, cls: /proof|leak|hardness|weld|UT|Pressure/i.test(ch + meth) ? 'CC' : 'SC', spec: ch, meth, freq, react: 'Quarantine lot, 100% sort, notify quality' });
  for (const o of ops) { if (o.mc === 'weld') rows.push({ no: o.no, proc: o.op, ch: 'Current, voltage, wire feed', cls: 'SC', spec: 'Per WPS', meth: 'Weld monitor', freq: 'Each shift', react: 'Stop, re qualify welder' }); if (o.mc === 'induct' || /Harden|Carburise/.test(o.op)) rows.push({ no: o.no, proc: o.op, ch: 'Hardness and case depth', cls: 'CC', spec: ev.mat.ht, meth: 'Rockwell, cut section', freq: 'Per batch', react: 'Hold batch, re heat treat' }); if (o.mc === 'test') rows.push({ no: o.no, proc: o.op, ch: 'Test pressure and hold time', cls: 'CC', spec: 'Per test spec', meth: 'Recorder', freq: '100%', react: 'Reject, root cause' }); }
  return rows;
}

// ----------------------------------------------------------------- release gate
export function gate(part) {
  const items = [
    ['checks', 'All engineering checks pass', !!(part.ev && part.ev.pass)],
    ['drawing', '3D model and drawing generated', !!(part.ev && part.ev.solids && part.ev.solids.length)],
    ['dfm', 'No open DFM failures', !!part.dfmDone && !(part.dfm || []).some((d) => d.sev === 'fail' && (!part.dfmDisp || !part.dfmDisp[d.id] || part.dfmDisp[d.id].action === 'open'))],
    ['dfa', 'DFA reviewed for the sub assembly', !!part.dfaDone],
    ['process', 'Process gaps resolved or outsourced', !!part.procDone],
    ['cost', 'Should cost reviewed', !!part.costDone],
    ['fmea', 'No high action priority without an action', !!part.qualDone],
  ];
  return { items, ready: items.every((i) => i[2]) };
}

export { PRODUCTS, allParts, modelSpec, solve, evaluate, makeContext, area, rotPts };
