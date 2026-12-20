// Part families. Each family is a calculation pack: requirements in, parameters out,
// engineering checks, the solids that make its 3D model and drawing, fits, process type,
// assembly attributes and the failure modes that seed the FMEA.
import { PI, lathe, ext, circle, rect, roundRect, hull, boltCircle, keyBore, stepped, gearOutline, ccw, area } from './geom.js';
import { MATERIALS, BEARINGS, BOLT_AS, boltFor, PROOF_88, G_OF } from './materials.js';

const sq = (x) => x * x; const cb = Math.cbrt;
export const LISTS = {
  bore: [25, 32, 40, 50, 63, 80, 100, 110, 125, 140, 160, 180, 200, 220, 250, 280, 320],
  rod: [12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 70, 80, 90, 100, 110, 125, 140, 160, 180, 200],
  module: [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16],
  hole: [6.6, 9, 11, 13.5, 17.5, 22, 26, 33, 39],
  pin: [10, 12, 16, 19, 20, 22, 25, 28, 30, 35, 37, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160],
};
const up = (list, v) => list.find((x) => x >= v - 1e-9) ?? list[list.length - 1];
const R = (v, s) => Math.ceil(v / s - 1e-9) * s;

// check helpers
function C(id, name, v, lim, unit, op, fix, f) {
  const pass = op === '<=' ? v <= lim * (1 + 1e-9) : v >= lim * (1 - 1e-9);
  const margin = op === '<=' ? (lim - v) / Math.abs(lim || 1) : (v - lim) / Math.abs(lim || 1);
  return { id, name, value: v, limit: lim, unit, op, pass, margin, fix: pass ? {} : fix || {}, f };
}
function RG(id, name, v, lo, hi, unit, fixLo, fixHi, f) {
  const pass = v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9);
  const margin = Math.min((v - lo) / Math.abs(lo || 1), (hi - v) / Math.abs(hi || 1));
  return { id, name, value: v, limit: [lo, hi], unit, op: 'in', pass, margin, fix: pass ? {} : (v < lo ? fixLo : fixHi) || {}, f };
}
const P = (k, l, u, min, max, st, o = {}) => ({ k, l, u, min, max, st, ...o });
const sfOf = (r, d = 2) => r.sf || d;
const vm = (s, t) => Math.sqrt(s * s + 3 * t * t);
const holeFor = (bolt) => ({ 6: 6.6, 8: 9, 10: 11, 12: 13.5, 16: 17.5, 20: 22, 24: 26, 30: 33, 36: 39, 42: 45 }[bolt]);
const As = (hole) => BOLT_AS[boltFor(hole)] || 20;

export const FAMILIES = {};
const F = (def) => (FAMILIES[def.id] = def);

// ---------------------------------------------------------------- shaft
F({
  id: 'shaft', name: 'Stepped shaft', proc: 'turned', mats: ['EN8', 'EN19', 'EN24', 'SS304'], mat: 'EN19',
  req: [['T', 'Torque', 'N·m'], ['M', 'Bending moment', 'N·m'], ['n', 'Speed', 'rpm'], ['Lspan', 'Bearing span', 'mm'], ['Ltot', 'Overall length', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('d', 'Body diameter', 'mm', 10, 400, 5), P('dj', 'Journal diameter', 'mm', 10, 380, 5), P('de', 'Drive end diameter', 'mm', 8, 360, 1), P('Lj', 'Journal length', 'mm', 10, 400, 1), P('Le', 'Drive end length', 'mm', 10, 500, 1), P('L', 'Overall length', 'mm', 50, 6000, 5), P('bore', 'Through bore', 'mm', 0, 300, 1)],
  size(r, m) {
    const Me = Math.sqrt(sq(r.M || 0) + 0.75 * sq(r.T || 0)) * 1000;
    const d = R(cb((32 * Me * sfOf(r)) / (PI * m.Sy)) * 1.08, 5);
    const dj = Math.max(15, R(d * 0.85, 5)); const de = Math.max(12, Math.round(dj * 0.85));
    return { d, dj, de, Lj: Math.round(Math.max(20, 0.6 * dj)), Le: Math.round(1.6 * de), L: r.Ltot || 6 * d, bore: r.bore || 0 };
  },
  norm(p, r) { p.dj = Math.max(p.dj, p.de); p.d = Math.max(p.d, p.dj); if (r && r.boreRatio) p.bore = Math.floor(r.boreRatio * p.de); p.bore = Math.min(p.bore, 0.85 * p.de); if (p.Le + 2 * p.Lj > 0.8 * p.L) { p.L = Math.ceil((p.Le + 2 * p.Lj) / 0.8 / 5) * 5; } },
  checks(p, r, m) {
    const sf = sfOf(r), Sy = m.Sy, T = (r.T || 0) * 1000, M = (r.M || 0) * 1000, b = p.bore;
    const Z = (d) => (PI * (d ** 4 - b ** 4)) / (32 * d);
    const s1 = vm(M / Z(p.d), T / (2 * Z(p.d)));
    const s2 = vm((0.4 * M * 1.6) / Z(p.dj), (1.4 * T) / (2 * Z(p.dj)));
    const kt = r.kt || 2.0; const s3 = (16 * T * kt * p.de) / (PI * (p.de ** 4 - b ** 4));
    const kw = Math.max(4, Math.round(p.de / 4)), lk = 0.85 * p.Le; const tk = (2 * T) / (p.de * kw * lk);
    const J = (PI * (p.d ** 4 - b ** 4)) / 32; const th = (T / (G_OF(m) * J)) * 1000 * 180 / PI;
    const out = [
      C('vm_body', 'Combined stress in body (von Mises)', s1, Sy / sf, 'MPa', '<=', { d: 1 }, 'σv = √(σ² + 3τ²), σ = M/Z, τ = T/2Z'),
      C('vm_jour', 'Stress at journal shoulder, Kt 1.6', s2, Sy / sf, 'MPa', '<=', { dj: 1 }, 'σv with shoulder factor Kt = 1.6'),
      C('tor_drive', `Torsion at drive end, Kt ${kt}`, s3, (0.577 * Sy) / sf, 'MPa', '<=', { de: 1 }, 'τ = 16·T·Kt / πd³'),
      ...(r.nokey ? [] : [C('key', 'Key shear (EN8 key, w = d/4)', tk, (0.577 * 350) / sf, 'MPa', '<=', { Le: 1 }, 'τ = 2T / (d·w·l)')]),
      C('twist', 'Angle of twist', th, r.twist || 1.0, '°/m', '<=', { d: 1 }, 'θ = T / (G·J)'),
      C('step', 'Body to journal step ratio', p.d / p.dj, 1.6, '', '<=', { dj: 1 }, 'D/d ≤ 1.6 limits stress raisers'),
    ];
    if (r.n > 0) {
      const I = (PI * (p.d ** 4 - b ** 4)) / 64 * 1e-12, A = (PI * (p.d ** 2 - b ** 2)) / 4 * 1e-6, Ls = (r.Lspan || p.L) / 1000;
      const nc = 60 * (PI / (2 * Ls * Ls)) * Math.sqrt((m.E * 1e6 * I) / (m.rho * A));
      out.push(C('whirl', 'First critical speed vs running speed', nc / r.n, 1.3, '×', '>=', { d: 1 }, 'n_c = 60·(π/2L²)·√(EI/ρA)'));
    }
    return out;
  },
  solids(p) {
    const body = p.L - p.Le - 2 * p.Lj;
    return [lathe(stepped([{ d: p.de, L: p.Le }, { d: p.dj, L: p.Lj }, { d: p.d, L: body }, { d: p.dj, L: p.Lj }], p.bore, Math.max(0.5, p.de * 0.02)).pts)];
  },
  fits: (p) => ({ [p.dj]: 'k6', [p.de]: 'j6' }),
  notes: (p, m) => [`Journals Ø${p.dj} k6 ground Ra 0.8`, `Keyway ${Math.max(4, Math.round(p.de / 4))} N9 on drive end`, 'Centre holes to DIN 332 R form'],
  dfa: { alpha: 360, beta: 0, ins: 'press', essential: 'Rotates relative to housing' },
  fm: [
    ['Transmit torque', 'Fatigue crack at shoulder or keyway', 'Loss of drive, machine stops', 'Sharp fillet, Kt underestimated', 9, 'Fillet radius on drawing, MPI on first lot', 'vm_jour'],
    ['Support rotating parts', 'Excessive deflection or whirl', 'Bearing and seal failure, vibration', 'Diameter too small for span', 7, 'Critical speed calculation, run up test', 'whirl'],
    ['Locate bearings', 'Journal worn or undersize', 'Bearing creep, noise', 'Wrong fit, poor grinding', 6, 'Fit k6 on drawing, 100% air gauge', 'step'],
  ],
  kc: (p) => [[`Journal Ø${p.dj} k6`, 'Air gauge', '100%'], [`Drive end Ø${p.de} j6`, 'Micrometer', '1 in 5'], ['Runout journals ≤ 0.02', 'Dial on V blocks', '1 in 5'], ['Hardness', 'Rockwell', 'Per heat']],
});

// ---------------------------------------------------------------- pin
F({
  id: 'pin', name: 'Pivot / clevis pin', proc: 'turned_ht', mats: ['EN19', 'EN8', 'EN24', 'SS304'], mat: 'EN19',
  req: [['F', 'Pin load', 'kN'], ['w', 'Middle member width', 'mm'], ['boss', 'Each side lug length', 'mm'], ['pa', 'Allowable bearing pressure', 'MPa'], ['sf', 'Safety factor', '']],
  params: [P('d', 'Pin diameter', 'mm', 10, 200, 5, { list: LISTS.pin }), P('L', 'Overall length', 'mm', 20, 1500, 1)],
  size(r, m) {
    const sf = sfOf(r); const F = r.F * 1000;
    const dS = Math.sqrt((2 * F) / (PI * 0.577 * m.Sy / sf)), dB = F / (r.w * (r.pa || 100));
    const dM = cb((32 * F * (r.w + 2 * r.boss) / 8) / (PI * m.Sy / sf));
    const d = up(LISTS.pin, Math.max(dS, dB, dM)); return { d, L: Math.ceil(r.w + 2 * r.boss + 0.35 * d) };
  },
  checks(p, r, m) {
    const sf = sfOf(r), F = r.F * 1000;
    return [
      C('shear', 'Double shear', F / (2 * PI * p.d * p.d / 4), (0.577 * m.Sy) / sf, 'MPa', '<=', { d: 1 }, 'τ = F / (2·πd²/4)'),
      C('bear_mid', 'Bearing pressure in middle member', F / (p.d * r.w), r.pa || 100, 'MPa', '<=', { d: 1 }, 'p = F / (d·w)'),
      C('bear_lug', 'Bearing pressure in lugs', F / (p.d * 2 * r.boss), r.pa || 100, 'MPa', '<=', { d: 1 }, 'p = F / (d·2b)'),
      C('bend', 'Bending stress', (32 * (F * (r.w + 2 * r.boss)) / 8) / (PI * p.d ** 3), m.Sy / sf, 'MPa', '<=', { d: 1 }, 'M = F(w + 2b)/8, σ = 32M/πd³'),
      C('len', 'Length covers lugs and retainer', p.L, r.w + 2 * r.boss + 0.3 * p.d, 'mm', '>=', { L: 1 }, 'L ≥ w + 2b + 0.3d'),
    ];
  },
  solids(p) {
    const d = p.d, r = d / 2, Dh = 1.35 * d, th = Math.max(5, 0.15 * d), L = p.L, gw = Math.max(1.6, 0.06 * d), gd = Math.max(0.8, 0.045 * d), zg = L - Math.max(4, 0.12 * d) - gw, ch = Math.max(0.5, 0.03 * d), gh = Math.min(4, r * 0.25);
    return [lathe([[gh, 0], [Dh / 2 - ch, 0], [Dh / 2, ch], [Dh / 2, th], [r, th], [r, zg], [r - gd, zg], [r - gd, zg + gw], [r, zg + gw], [r, L - ch], [r - ch, L], [0, L], [0, L * 0.5], [gh, L * 0.5]])];
  },
  fits: (p) => ({ [p.d]: 'f7' }),
  notes: (p) => ['Induction harden pin surface 50 to 55 HRC, depth 2 to 3 mm', `Axial grease hole Ø${Math.round(Math.min(8, p.d * 0.25))} to mid length with cross drilling`, 'Retain with circlip or cross bolt'],
  dfa: { alpha: 360, beta: 0, ins: 'slide', essential: 'Must be removable for service' },
  fm: [
    ['Carry joint load', 'Shear or bending fracture', 'Attachment collapse, safety risk', 'Overload, undersize pin', 10, 'Static calculation, proof load test', 'bend'],
    ['Allow rotation', 'Galling and seizure', 'Joint stiff, bush wear', 'Bearing pressure high, poor greasing', 6, 'Pressure check, grease hole on drawing', 'bear_mid'],
    ['Stay retained', 'Pin walks out', 'Joint opens', 'Retainer groove wrong', 8, 'Groove dimension, assembly check', 'len'],
  ],
  kc: (p) => [[`Ø${p.d} f7`, 'Micrometer', '100%'], ['Surface hardness 50 to 55 HRC', 'Rockwell', '1 per batch'], ['Case depth', 'Cut section', 'Per heat'], ['Straightness 0.05', 'V blocks', '1 in 10']],
});

// ---------------------------------------------------------------- bush
F({
  id: 'bush', name: 'Plain bearing bush', proc: 'turned_ht', mats: ['STBUSH', 'BRONZE', 'PA66'], mat: 'STBUSH',
  req: [['F', 'Radial load', 'kN'], ['d', 'Pin diameter', 'mm'], ['n', 'Equivalent speed', 'rpm'], ['sf', 'Safety factor', '']],
  params: [P('di', 'Bore', 'mm', 8, 200, 1, { fixed: true }), P('do', 'Outside diameter', 'mm', 10, 260, 1), P('L', 'Length', 'mm', 6, 300, 1)],
  size(r, m) { const pm = m.pMax || 60; const di = r.d; return { di, do: Math.round(di + 2 * Math.max(3, 0.1 * di)), L: Math.max(8, Math.ceil((r.F * 1000) / (di * pm * 0.85))) }; },
  checks(p, r, m) {
    const pr = (r.F * 1000) / (p.di * p.L), v = (PI * p.di * (r.n || 0)) / 60000;
    return [
      C('p', 'Bearing pressure', pr, m.pMax || 60, 'MPa', '<=', { L: 1 }, 'p = F / (d·L)'),
      C('pv', 'PV value', pr * v, m.pv || 2.5, 'MPa·m/s', '<=', { L: 1 }, 'PV = p·v'),
      C('wall', 'Wall thickness', (p.do - p.di) / 2, Math.max(2.5, 0.08 * p.di), 'mm', '>=', { do: 1 }, 't ≥ 0.08d'),
      RG('ld', 'Length to bore ratio', p.L / p.di, 0.5, 1.6, '', { L: 1 }, { L: -1 }, 'L/d 0.5 to 1.6 for even pressure'),
    ];
  },
  solids(p) {
    const ri = p.di / 2, ro = p.do / 2, L = p.L, g = Math.max(2, 0.05 * L), gd = Math.min(1.5, (ro - ri) * 0.25), c = Math.min(1, (ro - ri) * 0.2);
    return [lathe([[ri + c, 0], [ro - c, 0], [ro, c], [ro, L - c], [ro - c, L], [ri + c, L], [ri, L - c], [ri, L / 2 + g], [ri + gd, L / 2 + g], [ri + gd, L / 2 - g], [ri, L / 2 - g], [ri, c]])];
  },
  fits: (p) => ({ [p.do]: 's6', [p.di]: 'H8' }),
  notes: () => ['Press fit into housing, ream bore after pressing if required', 'Spiral grease groove optional'],
  dfa: { alpha: 360, beta: 0, ins: 'press', essential: 'Different material from housing, replaceable wear part' },
  fm: [
    ['Support pin', 'Rapid wear, ovality', 'Joint play, noise', 'Pressure or PV too high', 6, 'p and PV calculation', 'p'],
    ['Stay in housing', 'Bush rotates in housing', 'Housing damage', 'Interference too low', 7, 'Fit s6 on drawing, push out test', 'wall'],
  ],
  kc: (p) => [[`OD Ø${p.do} s6`, 'Micrometer', '100%'], [`Bore Ø${p.di} H8`, 'Bore gauge', '1 in 5'], ['Hardness', 'Rockwell', 'Per batch']],
});

// ---------------------------------------------------------------- hydraulic barrel
F({
  id: 'barrel', name: 'Hydraulic cylinder barrel', proc: 'tube', mats: ['ST52T', 'ST52', 'EN8'], mat: 'ST52T',
  req: [['F', 'Push force required', 'kN'], ['P', 'Working pressure', 'bar'], ['stroke', 'Stroke', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Bore', 'mm', 25, 320, 1, { list: LISTS.bore }), P('t', 'Wall thickness', 'mm', 2.5, 60, 0.5), P('tb', 'Base thickness', 'mm', 5, 120, 1), P('L', 'Barrel length', 'mm', 100, 6000, 5)],
  size(r, m) {
    const p = r.P / 10, sf = sfOf(r); const D = up(LISTS.bore, Math.sqrt((4 * r.F * 1000) / (PI * p)));
    const sa = m.Sy / sf; const k = Math.sqrt((sa + p) / Math.max(1, sa - p)); const t = Math.max(3, R((D / 2) * (k - 1), 0.5));
    const tb = Math.max(8, Math.ceil((D / 2) * Math.sqrt((0.75 * p * sf) / m.Sy)));
    return { D, t, tb, L: R(r.stroke + 0.5 * D + 60, 5) };
  },
  checks(p, r, m) {
    const pr = r.P / 10, sf = sfOf(r), ri = p.D / 2, ro = ri + p.t; const hoop = (q) => (q * (ro * ro + ri * ri)) / (ro * ro - ri * ri);
    return [
      C('force', 'Push force at working pressure', (pr * PI * p.D * p.D) / 4 / 1000, r.F, 'kN', '>=', { D: 1 }, 'F = p·πD²/4'),
      C('hoop', 'Hoop stress at working pressure (Lamé)', hoop(pr), m.Sy / sf, 'MPa', '<=', { t: 1 }, 'σθ = p(ro² + ri²)/(ro² − ri²)'),
      C('proof', 'Hoop stress at 1.5× proof test', hoop(1.5 * pr), 0.9 * m.Sy, 'MPa', '<=', { t: 1 }, 'At 1.5p, ≤ 0.9 Sy'),
      C('base', 'Base plate stress', (0.75 * pr * ri * ri) / (p.tb * p.tb), m.Sy / sf, 'MPa', '<=', { tb: 1 }, 'σ = 0.75·p·a²/t² (clamped plate)'),
      C('len', 'Length for stroke, piston and gland', p.L, r.stroke + 0.5 * p.D + 50, 'mm', '>=', { L: 1 }, 'L ≥ stroke + 0.5D + 50'),
    ];
  },
  solids(p) {
    const ri = p.D / 2, ro = ri + p.t, L = p.L, c = Math.min(2, p.t * 0.3);
    return [lathe([[0, 0], [ro - c, 0], [ro, c], [ro, L], [ri + 1.5, L], [ri, L - 3], [ri, p.tb], [0, p.tb]])];
  },
  fits: (p) => ({ [p.D]: 'H8' }),
  notes: (p) => [`Bore Ø${p.D} H8 honed Ra 0.2 to 0.4`, 'Base welded, full penetration, UT 100%', `Proof test ${'1.5'}× working pressure, hold 2 min`],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Pressure envelope, base part of the assembly' },
  fm: [
    ['Contain pressure', 'Barrel bulge or burst', 'Oil leak, sudden loss of load', 'Wall too thin, low yield tube', 10, 'Lamé calculation, proof test 100%', 'hoop'],
    ['Guide piston', 'Bore scored', 'Internal leakage, drift', 'Contamination, poor honing', 7, 'Honing Ra spec, cleanliness ISO 4406', 'force'],
    ['Hold base load', 'Base weld crack', 'Leak at base', 'Lack of fusion', 9, 'Weld procedure, UT', 'base'],
  ],
  kc: (p) => [[`Bore Ø${p.D} H8`, 'Bore gauge', '100%'], ['Bore Ra ≤ 0.4', 'Profilometer', '1 per shift'], ['Straightness 0.3/m', 'Laser', '1 in 10'], ['Weld UT', 'Ultrasonic', '100%'], ['Proof pressure', 'Test rig', '100%']],
});

// ---------------------------------------------------------------- piston rod / tie rod
F({
  id: 'rod', name: 'Piston rod / push rod', proc: 'turned_ht', mats: ['CK45', 'EN19', 'SS304'], mat: 'CK45',
  req: [['F', 'Axial force', 'kN'], ['Lb', 'Buckling length', 'mm'], ['K', 'End fixity factor', ''], ['stroke', 'Stroke', 'mm'], ['D', 'Bore (0 if none)', 'mm'], ['sfb', 'Buckling safety factor', ''], ['sf', 'Safety factor', '']],
  params: [P('d', 'Rod diameter', 'mm', 12, 200, 1, { list: LISTS.rod }), P('L', 'Rod length', 'mm', 50, 6000, 5)],
  size(r, m) {
    const F = r.F * 1000, KL = (r.K || 1) * r.Lb; const I = ((r.sfb || 3.5) * F * KL * KL) / (PI * PI * m.E);
    let d = up(LISTS.rod, Math.max(Math.pow((64 * I) / PI, 0.25), Math.sqrt((4 * F * sfOf(r)) / (PI * m.Sy))));
    if (r.D) d = Math.max(d, up(LISTS.rod, 0.5 * r.D));
    return { d, L: r.D ? R((r.stroke || 0) + 0.6 * r.D + 60, 5) : R(r.Lb, 5) };
  },
  checks(p, r, m) {
    const F = r.F * 1000, A = (PI * p.d * p.d) / 4, I = (PI * p.d ** 4) / 64, KL = (r.K || 1) * r.Lb, lam = KL / (p.d / 4), lc = PI * Math.sqrt((2 * m.E) / m.Sy);
    const Pcr = lam > lc ? (PI * PI * m.E * I) / (KL * KL) : A * m.Sy * (1 - (m.Sy * lam * lam) / (4 * PI * PI * m.E));
    const out = [
      C('buckle', lam > lc ? 'Buckling margin (Euler)' : 'Buckling margin (Johnson)', Pcr / F, r.sfb || 3.5, '×', '>=', { d: 1 }, 'Pcr = π²EI/(KL)²'),
      C('stress', 'Direct stress', F / A, m.Sy / sfOf(r), 'MPa', '<=', { d: 1 }, 'σ = F/A'),
    ];
    if (r.D) {
      out.push(RG('ratio', 'Rod to bore ratio', p.d / r.D, 0.45, 0.85, '', { d: 1 }, { d: -1 }, 'd/D 0.45 to 0.85'));
      out.push(C('len', 'Length for stroke, gland and piston', p.L, (r.stroke || 0) + 0.6 * r.D + 50, 'mm', '>=', { L: 1 }, 'L ≥ stroke + 0.6D + 50'));
    }
    return out;
  },
  solids(p) {
    const dt = Math.max(8, Math.round(p.d * 0.7)), Lt = Math.round(dt * 1.1), c = Math.max(0.5, p.d * 0.03);
    return [lathe(stepped([{ d: dt, L: Lt }, { d: p.d, L: p.L - Lt }], 0, c).pts)];
  },
  fits: (p) => ({ [p.d]: 'f7' }),
  notes: (p) => [`Rod Ø${p.d} f7 hard chrome 20 to 25 micron, Ra 0.2`, `Thread M${Math.max(8, Math.round(p.d * 0.7))} for piston nut`, 'Induction hardened 55 HRC under chrome'],
  dfa: { alpha: 360, beta: 0, ins: 'slide', essential: 'Moves relative to barrel' },
  fm: [
    ['Transmit thrust', 'Rod buckles', 'Cylinder fails, load drops', 'Slender rod, side load', 10, 'Euler or Johnson check, side load limit', 'buckle'],
    ['Seal against gland', 'Chrome pitting or scoring', 'External leak', 'Thin chrome, corrosion', 7, 'Chrome thickness, salt spray 96 h', 'stress'],
  ],
  kc: (p) => [[`Ø${p.d} f7`, 'Micrometer', '100%'], ['Chrome thickness 20 to 25 micron', 'Coating gauge', '1 per batch'], ['Ra ≤ 0.2', 'Profilometer', '1 per shift'], ['Straightness 0.1/m', 'V blocks', '1 in 5']],
});

// ---------------------------------------------------------------- piston
F({
  id: 'piston', name: 'Hydraulic piston', proc: 'turned', mats: ['EN8', 'SG500', 'EN19'], mat: 'EN8',
  req: [['D', 'Bore', 'mm'], ['F', 'Rod force', 'kN'], ['d', 'Rod diameter', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Bore', 'mm', 25, 320, 1, { fixed: true }), P('L', 'Piston length', 'mm', 15, 300, 1), P('dt', 'Thread size', 'mm', 6, 160, 1, { fixed: true })],
  size(r) { const dt = Math.max(8, Math.round(r.d * 0.7)); return { D: r.D, dt, L: Math.ceil(Math.max(0.4 * r.D, 1.2 * dt)) }; },
  checks(p, r, m) {
    const F = r.F * 1000, wr = Math.min(25, 0.18 * p.L);
    return [
      C('thread', 'Thread shear in piston', F / (0.6 * PI * p.dt * p.L), (0.577 * m.Sy) / sfOf(r), 'MPa', '<=', { L: 1 }, 'τ = F / (0.6·π·d·Le)'),
      C('guide', 'Wear ring pressure, side load 3%', (0.03 * F) / (p.D * wr), 15, 'MPa', '<=', { L: 1 }, 'p = Fs / (D·w)'),
      RG('ld', 'Length to bore ratio', p.L / p.D, 0.35, 0.9, '', { L: 1 }, { L: -1 }, 'L/D 0.35 to 0.9'),
      C('wall', 'Wall over thread', (p.D - p.dt) / 2, 0.18 * p.D, 'mm', '>=', {}, '(D − dt)/2 ≥ 0.18D'),
    ];
  },
  solids(p) {
    const ro = p.D / 2 - 0.3, ri = p.dt / 2, L = p.L, wr = Math.min(25, 0.18 * L), dw = 2.5, sw = Math.min(0.3 * L, 0.12 * p.D + 4), ds = Math.min(0.08 * p.D + 3, (ro - ri) * 0.4), e = Math.max(2, 0.06 * L);
    const zc = L / 2; const pts = [[ri, 0], [ro - 1, 0], [ro, 1], [ro, e], [ro - dw, e], [ro - dw, e + wr], [ro, e + wr], [ro, zc - sw / 2], [ro - ds, zc - sw / 2], [ro - ds, zc + sw / 2], [ro, zc + sw / 2], [ro, L - e - wr], [ro - dw, L - e - wr], [ro - dw, L - e], [ro, L - e], [ro, L - 1], [ro - 1, L], [ri, L]];
    return [lathe(pts)];
  },
  fits: (p) => ({ [Math.round(p.D - 0.6)]: 'f8' }),
  notes: (p) => ['Compact piston seal, 2 wear rings PTFE bronze', `Internal thread M${p.dt}, locked with nut and pin`],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Separates the two pressure chambers' },
  fm: [
    ['Seal chambers', 'Seal extrusion or bypass', 'Drift under load', 'Groove size wrong, gap too big', 8, 'Groove to seal maker spec', 'guide'],
    ['Stay on rod', 'Thread strips', 'Piston detaches', 'Short thread length', 9, 'Thread shear check, torque audit', 'thread'],
  ],
  kc: (p) => [['Groove diameters', 'Groove gauge', '100%'], [`Thread M${p.dt}`, 'Thread plug', '100%'], ['Face runout 0.03', 'Dial', '1 in 5']],
});

// ---------------------------------------------------------------- gland
F({
  id: 'gland', name: 'Cylinder gland / rod guide', proc: 'turned', mats: ['SG500', 'EN8', 'BRONZE'], mat: 'SG500',
  req: [['D', 'Bore', 'mm'], ['d', 'Rod diameter', 'mm'], ['P', 'Working pressure', 'bar'], ['tw', 'Barrel wall', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Spigot diameter', 'mm', 25, 320, 1, { fixed: true }), P('d', 'Rod bore', 'mm', 12, 200, 1, { fixed: true }), P('L', 'Gland length', 'mm', 20, 300, 1), P('Lt', 'Thread length', 'mm', 8, 200, 1)],
  size(r, m) { const Fr = (r.P / 10) * PI / 4 * (r.D * r.D - r.d * r.d); const Lt = Math.ceil(Math.max(12, (Fr * sfOf(r)) / (0.6 * PI * r.D * 0.577 * m.Sy))); return { D: r.D, d: r.d, Lt, L: Math.ceil(Math.max(Lt / 0.55, 0.9 * r.d + 20)) }; },
  checks(p, r, m) {
    const Fr = (r.P / 10) * PI / 4 * (p.D * p.D - p.d * p.d);
    return [
      C('thread', 'Gland thread shear (rod side pressure)', Fr / (0.6 * PI * p.D * p.Lt), (0.577 * m.Sy) / sfOf(r), 'MPa', '<=', { Lt: 1 }, 'τ = p·A_annulus / (0.6·π·D·Lt)'),
      C('guide', 'Rod guide length', p.L * 0.4, 0.4 * p.d, 'mm', '>=', { L: 1 }, 'Guide ≥ 0.4d'),
      C('room', 'Thread fits in gland length', p.L - p.Lt, 0.25 * p.L, 'mm', '>=', { L: 1 }, 'Collar and seal room'),
      C('wall', 'Radial wall for seal grooves', (p.D - p.d) / 2, 9, 'mm', '>=', {}, '(D − d)/2 ≥ 9 mm'),
    ];
  },
  solids(p) {
    const R1 = p.D / 2, Rc = R1 + Math.max(4, p.D * 0.08), ri = p.d / 2 + 0.2, L = p.L, Lc = Math.max(6, 0.22 * L), room = (R1 - ri) * 0.45;
    const g = (z, w, dp) => [[ri, z], [ri + dp, z], [ri + dp, z + w], [ri, z + w]];
    const inner = [[ri, L], ...g(L - 0.12 * L - 3, 3, Math.min(3, room)).reverse(), ...g(0.5 * L, 0.14 * L, room).reverse(), ...g(0.12 * L, 0.12 * L, Math.min(2.5, room)).reverse(), [ri, 0]];
    const pts = [[ri, 0], [R1 - 1, 0], [R1, 1], [R1, L - Lc - 4], [R1 - 2, L - Lc - 4], [R1 - 2, L - Lc], [Rc, L - Lc], [Rc, L - 1], [Rc - 1, L], ...inner.slice(0, -1)];
    return [lathe(pts)];
  },
  fits: (p) => ({ [p.d]: 'H9' }),
  notes: (p) => ['Rod seal, buffer seal, wiper and guide band per seal maker catalogue', `External thread on Ø${p.D}, O ring and back up ring`],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Must be removable to service seals' },
  fm: [
    ['Seal rod', 'External leakage', 'Oil loss, contamination', 'Seal groove error, rod damage', 7, 'Groove dimensions to seal catalogue', 'guide'],
    ['Retain against pressure', 'Thread failure', 'Gland blown out, unsafe', 'Short thread', 10, 'Thread shear check, proof test', 'thread'],
  ],
  kc: (p) => [[`Rod bore Ø${p.d} H9`, 'Bore gauge', '100%'], ['Seal groove diameters', 'Groove gauge', '100%'], ['Thread', 'Ring gauge', '100%']],
});

// ---------------------------------------------------------------- flange / cover
F({
  id: 'flange', name: 'Bolted flange / cover', proc: 'turned', mats: ['ST52', 'EN8', 'GG25', 'SS304', 'AL6061'], mat: 'ST52',
  req: [['F', 'Axial load on bolts', 'kN'], ['Di', 'Centre bore (0 = blind)', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('Do', 'Outside diameter', 'mm', 40, 2000, 5), P('t', 'Thickness', 'mm', 4, 200, 1), P('pcd', 'Bolt circle', 'mm', 30, 1900, 5), P('nb', 'Number of bolts', '', 3, 36, 1), P('db', 'Bolt hole', 'mm', 6.6, 39, 1, { list: LISTS.hole }), P('Di', 'Centre bore', 'mm', 0, 1500, 1, { fixed: true })],
  size(r, m) {
    const sf = sfOf(r), nb = 8; const need = (1.25 * r.F * 1000 * sf) / (nb * 0.75 * PROOF_88);
    const bolt = Object.keys(BOLT_AS).map(Number).find((b) => BOLT_AS[b] >= need) || 42; const db = holeFor(bolt) || 39;
    const pcd = R(Math.max((r.Di || 0) + 2 * db + 20, 4 * db), 5); const Do = R(pcd + 2 * db + 8, 5);
    return { Do, pcd, nb, db, t: Math.max(8, Math.round(db * 1.1)), Di: r.Di || 0 };
  },
  norm(p) { p.pcd = Math.min(p.pcd, p.Do - 2 * p.db); },
  checks(p, r, m) {
    const sf = sfOf(r), Fb = (1.25 * r.F * 1000) / p.nb, rh = Math.max((p.Di || 0) / 2 + 5, 0.3 * p.pcd / 2), e = p.pcd / 2 - rh; const Mu = (r.F * 1000 * e) / (PI * p.pcd);
    return [
      C('bolt', 'Bolt tension incl. prying (8.8)', (Fb * sf) / As(p.db), 0.75 * PROOF_88, 'MPa', '<=', { nb: 1, db: 1 }, 'Fb = 1.25F/n, σ = Fb·SF/As'),
      C('plate', 'Flange plate bending', (6 * Mu) / (p.t * p.t), m.Sy / sf, 'MPa', '<=', { t: 1 }, 'σ = 6M/t² per unit circumference'),
      C('edge', 'Edge distance', (p.Do - p.pcd) / 2, p.db + 2, 'mm', '>=', { Do: 1 }, 'e ≥ hole + 2'),
      RG('pitch', 'Bolt pitch', (PI * p.pcd) / p.nb / p.db, 2.2, 8, '× hole', { pcd: 1 }, { nb: 1 }, 'Pitch 2.2 to 8 hole diameters'),
      C('lig', 'Bolt circle clears bore', p.pcd - (p.Di || 0), 2 * p.db + 10, 'mm', '>=', { pcd: 1, Do: 1 }, 'PCD ≥ bore + 2 holes + 10'),
    ];
  },
  solids(p) {
    const holes = boltCircle(p.nb, p.pcd, p.db, PI / p.nb); if (p.Di > 0) holes.push(circle(0, 0, p.Di / 2, 64));
    const s = [ext(circle(0, 0, p.Do / 2, 96), holes, 0, p.t)];
    if (p.Di > 0) { const so = Math.min(p.pcd - p.db * 1.6, p.Di + 0.4 * (p.pcd - p.Di)); s.push(lathe([[p.Di / 2, p.t], [so / 2, p.t], [so / 2, p.t + Math.max(3, 0.25 * p.t)], [p.Di / 2, p.t + Math.max(3, 0.25 * p.t)]])); }
    return s;
  },
  fits: (p) => (p.Di ? { [p.Di]: 'H7' } : {}),
  notes: (p) => [`${p.nb} holes Ø${p.db} equally spaced on PCD ${p.pcd}, position Ø0.3`, 'Faces flat within 0.05, Ra 3.2'],
  dfa: { alpha: 360, beta: 360, ins: 'screw', essential: 'Removable access for service' },
  fm: [
    ['Clamp joint', 'Bolt fatigue or loosening', 'Leak or separation', 'Low preload, too few bolts', 8, 'Bolt calc, torque spec', 'bolt'],
    ['Stay flat', 'Flange bends', 'Gasket leak', 'Thin plate', 6, 'Plate bending check', 'plate'],
  ],
  kc: (p) => [['PCD and hole position', 'CMM', 'First off + 1 in 20'], ['Face flatness 0.05', 'Surface plate', '1 in 10'], ['Thickness', 'Micrometer', '1 in 10']],
});

// ---------------------------------------------------------------- spur gear
F({
  id: 'gear', name: 'Spur gear', proc: 'gear', mats: ['EN353', 'EN19', 'EN8', 'SG500'], mat: 'EN353',
  req: [['T', 'Torque on this gear', 'N·m'], ['n', 'Speed', 'rpm'], ['u', 'Gear ratio', ''], ['z0', 'Preferred teeth', ''], ['bore', 'Shaft bore', 'mm'], ['sf', 'Bending safety factor', ''], ['sfh', 'Contact safety factor', '']],
  params: [P('m', 'Module', 'mm', 1, 16, 1, { list: LISTS.module }), P('z', 'Teeth', '', 12, 200, 1), P('b', 'Face width', 'mm', 6, 400, 1), P('bore', 'Bore', 'mm', 8, 400, 1, { fixed: true })],
  size(r, m) {
    const z = r.z0 || 20, u = r.u || 3, sH = m.sH / (r.sfh || 1.15); const T = r.T * 1000;
    const d = cb((sq(189.8 * 2.495) * 2 * T * 1.15 * (u + 1) * z) / (u * 10 * sH * sH));
    const mm = up(LISTS.module, Math.max(d / z, (r.bore + 6) / (z - 8)));
    return { m: mm, z, b: Math.round(10 * mm), bore: r.bore };
  },
  checks(p, r, m) {
    const d = p.m * p.z, T = r.T * 1000, Ft = (2 * T) / d, v = (PI * d * (r.n || 0)) / 60000, Kv = Math.sqrt((5.56 + Math.sqrt(v)) / 5.56), Y = 0.484 - 2.87 / p.z, u = r.u || 3;
    const sb = (Ft * Kv) / (p.b * p.m * Y), sh = 189.8 * 2.495 * Math.sqrt(((Ft * Kv) / (p.b * d)) * ((u + 1) / u));
    const rim = (d - 2.5 * p.m - p.bore) / 2 - p.bore / 12;
    return [
      C('teeth', 'Teeth (no undercut)', p.z, 17, '', '>=', { z: 1 }, 'z ≥ 17 at 20° pressure angle'),
      C('lewis', 'Tooth root bending (Lewis, ISO allowable)', sb, (1.2 * m.sF) / sfOf(r, 1.5), 'MPa', '<=', { m: 1 }, 'σ = Ft·Kv/(b·m·Y) ≤ 1.2·σFlim/SF, Kv AGMA Qv 10'),
      C('hertz', 'Contact stress (Hertz)', sh, m.sH / (r.sfh || 1.15), 'MPa', '<=', { b: 1 }, 'σH = ZE·ZH·√(Ft·Kv/(b·d)·(u+1)/u)'),
      RG('bm', 'Face width to module', p.b / p.m, 6, 16, '', { b: 1 }, { m: 1 }, 'b/m 6 to 16'),
      C('rim', 'Rim thickness under keyway', rim, 2.5 * p.m, 'mm', '>=', { z: 1 }, 'rim ≥ 2.5m'),
    ];
  },
  solids(p) { const hole = keyBore(p.bore, Math.max(4, p.bore / 4), Math.max(1.5, p.bore / 12)); return [ext(gearOutline(p.m, p.z), [hole], 0, p.b)]; },
  fits: (p) => ({ [p.bore]: 'H7' }),
  notes: (p) => [`Module ${p.m}, ${p.z} teeth, 20° pressure angle, quality DIN 7 (IS 3681 grade 7)`, `Pitch diameter ${(p.m * p.z).toFixed(1)}, tip diameter ${(p.m * (p.z + 2)).toFixed(1)}`, 'Carburise and harden, grind teeth after heat treatment'],
  dfa: { alpha: 360, beta: 360, ins: 'press', essential: 'Rotates relative to housing, transmits motion' },
  fm: [
    ['Transmit torque', 'Tooth root fracture', 'Gearbox seizure', 'Bending stress high, low case depth', 9, 'Lewis check, case depth spec', 'lewis'],
    ['Run quietly for life', 'Pitting', 'Noise, then failure', 'Contact stress high', 7, 'Hertz check, surface hardness', 'hertz'],
  ],
  kc: (p) => [['Span over teeth', 'Disc micrometer', '1 in 5'], ['Profile and lead DIN 7', 'Gear tester', 'First off + 1 per lot'], ['Case depth', 'Cut section', 'Per heat'], [`Bore Ø${p.bore} H7`, 'Bore gauge', '100%']],
});

// ---------------------------------------------------------------- rope sheave
F({
  id: 'sheave', name: 'Rope sheave / traction sheave', proc: 'cast_turned', mats: ['GG25', 'SG500', 'EN8'], mat: 'SG500',
  req: [['dr', 'Rope diameter', 'mm'], ['nr', 'Number of ropes', ''], ['T1', 'Max rope tension each', 'kN'], ['v', 'Rope speed', 'm/s'], ['ratio', 'Minimum D/d', ''], ['bore', 'Shaft bore', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Pitch diameter', 'mm', 60, 1500, 5), P('ng', 'Grooves', '', 1, 12, 1), P('w', 'Face width', 'mm', 15, 400, 1), P('tw', 'Web thickness', 'mm', 6, 80, 1), P('bore', 'Bore', 'mm', 10, 300, 1, { fixed: true })],
  size(r) { const D = R(Math.max((r.ratio || 40) * r.dr, (r.bore || 40) * 3), 5); return { D, ng: r.nr, w: Math.ceil(r.nr * 1.3 * r.dr + 1.2 * r.dr), tw: Math.max(10, Math.round(r.dr * 1.4)), bore: r.bore || 40 }; },
  checks(p, r, m) {
    const pr = (r.T1 * 1000 * 7.4) / (r.dr * p.D), vc = r.v || 1, pa = (12.5 + 4 * vc) / (1 + vc);
    return [
      C('ratio', 'Sheave to rope ratio', p.D / r.dr, r.ratio || 40, '', '>=', { D: 1 }, 'D/d ≥ 40 (EN 81-20)'),
      C('grooves', 'Grooves for all ropes', p.ng, r.nr, '', '>=', { ng: 1 }, 'n_grooves ≥ n_ropes'),
      r.trac === 0 ? C('press', 'Rope to groove bearing pressure (U groove)', (2 * r.T1 * 1000) / (r.dr * p.D), 20, 'MPa', '<=', { D: 1 }, 'p = 2T/(d·D) ≤ 20 for steel sheaves') : C('press', 'Specific groove pressure, undercut 96°', pr, pa, 'MPa', '<=', { D: 1 }, 'p = T·8cos(β/2)/(d·D·(π − β − sinβ)), p ≤ (12.5 + 4v)/(1 + v)'),
      C('width', 'Face width for groove pitch 1.3d', p.w, p.ng * 1.3 * r.dr + r.dr, 'mm', '>=', { w: 1 }, 'w ≥ n·1.3d + d'),
      C('web', 'Web thickness', p.tw, Math.max(8, 1.2 * r.dr), 'mm', '>=', { tw: 1 }, 'tw ≥ 1.2d'),
    ];
  },
  solids(p, r) {
    const dr = (r && r.dr) || p.w / (p.ng * 1.3 + 1), rb = p.bore / 2, rh = Math.min(rb * 1.7 + 10, p.D / 2 * 0.6), Lh = Math.max(p.w, 1.2 * p.bore), zc = Lh / 2, rg = 0.53 * dr, Ro = p.D / 2 + 0.35 * dr, rr = p.D / 2 - rg - 1.2 * dr, pitch = 1.3 * dr, th0 = Math.acos(Math.min(1, 0.35 / 0.53));
    const pts = [[rb, 0], [rh, 0], [rh, zc - p.tw / 2], [rr, zc - p.tw / 2], [rr, zc - p.w / 2], [Ro, zc - p.w / 2]];
    for (let i = 0; i < p.ng; i++) {
      const zi = zc + (i - (p.ng - 1) / 2) * pitch;
      for (let s = 0; s <= 14; s++) { const th = -th0 - (s / 14) * (2 * PI - 2 * th0); pts.push([p.D / 2 + rg * Math.cos(th), zi + rg * Math.sin(th)]); }
    }
    pts.push([Ro, zc + p.w / 2], [rr, zc + p.w / 2], [rr, zc + p.tw / 2], [rh, zc + p.tw / 2], [rh, Lh], [rb, Lh]);
    return [lathe(pts)];
  },
  fits: (p) => ({ [p.bore]: 'H7' }),
  notes: (p) => [`${p.ng} undercut U grooves, undercut angle 96°, groove pitch 1.3 rope diameter`, 'Groove hardness 200 to 240 HB', 'Balance G6.3'],
  dfa: { alpha: 360, beta: 360, ins: 'press', essential: 'Rotates, carries the ropes' },
  fm: [
    ['Drive ropes by traction', 'Rope slip', 'Car does not stop level, safety risk', 'Groove worn, pressure high', 10, 'Groove pressure check, traction calc', 'press'],
    ['Protect rope life', 'Rope fatigue', 'Early rope replacement', 'D/d too small', 7, 'D/d ≥ 40', 'ratio'],
  ],
  kc: (p) => [['Groove profile', 'Template', '100%'], ['Groove pitch diameter equal within 0.1', 'Ball gauge', '100%'], ['Hardness 200 to 240 HB', 'Brinell', '1 per batch']],
});

// ---------------------------------------------------------------- brake disc
F({
  id: 'disc', name: 'Brake disc', proc: 'cast_turned', mats: ['GG25', 'SG500', 'ST52'], mat: 'GG25',
  req: [['E', 'Energy per stop', 'kJ'], ['T', 'Brake torque', 'N·m'], ['pad', 'Pad radial height', 'mm'], ['dT', 'Allowed temperature rise', '°C'], ['bore', 'Centre bore', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('Do', 'Outside diameter', 'mm', 100, 1200, 5), P('Di', 'Friction ring inner', 'mm', 60, 1100, 5), P('t', 'Thickness', 'mm', 5, 60, 1), P('h', 'Hat depth', 'mm', 5, 150, 1), P('th', 'Hat wall', 'mm', 4, 30, 1), P('pcd', 'Bolt circle', 'mm', 40, 600, 1), P('nb', 'Bolts', '', 3, 16, 1), P('db', 'Bolt hole', 'mm', 6.6, 26, 1, { list: LISTS.hole }), P('bore', 'Centre bore', 'mm', 20, 400, 1, { fixed: true })],
  size(r) { const Do = R(Math.max(220, r.pad * 2 / 0.3), 5); const Di = Do - 2 * r.pad; const bore = r.bore || 60; return { Do, Di, t: 22, h: 40, th: 8, pcd: Math.round(Math.max(bore + 40, Math.min(Di * 0.7, bore + 80))), nb: 5, db: 13.5, bore }; },
  norm(p) { p.Di = Math.min(p.Di, p.Do - 20); p.pcd = Math.max(p.pcd, p.bore + 2 * p.db + 4); p.pcd = Math.min(p.pcd, p.Di - 2 * p.th - p.db - 6); },
  checks(p, r, m) {
    const ring = (PI / 4) * (p.Do * p.Do - p.Di * p.Di) * p.t * m.rho * 1e-9, dT = (r.E * 1000) / (ring * 460), Fp = 0.75 * PROOF_88 * As(p.db);
    const rw = p.Di / 2 - p.th / 2; const tau = (r.T * 1000) / (2 * PI * rw * rw * p.th);
    return [
      C('heat', 'Temperature rise per stop', dT, r.dT || 150, '°C', '<=', { t: 1, Do: 1 }, 'ΔT = E / (m·c), c = 460 J/kgK'),
      C('band', 'Friction band covers pad', (p.Do - p.Di) / 2, r.pad, 'mm', '>=', { Do: 1 }, '(Do − Di)/2 ≥ pad height'),
      C('clamp', 'Bolt friction torque capacity', (p.nb * Fp * 0.15 * (p.pcd / 2)) / 1000, r.T * sfOf(r, 1.5), 'N·m', '>=', { nb: 1, db: 1 }, 'T = n·Fp·μ·PCD/2, μ = 0.15'),
      C('hat', 'Hat wall torsion', tau, (0.577 * m.Sy) / sfOf(r), 'MPa', '<=', { th: 1 }, 'τ = T / (2πr²t)'),
      C('fit', 'Bolt circle fits inside hat', p.Di / 2 - p.th - (p.pcd / 2 + p.db / 2), 3, 'mm', '>=', { Di: -1 }, 'Clearance ≥ 3 mm'),
    ];
  },
  solids(p) {
    const ri = p.Di / 2; const s = [lathe([[ri, 0], [p.Do / 2 - 1, 0], [p.Do / 2, 1], [p.Do / 2, p.t - 1], [p.Do / 2 - 1, p.t], [ri, p.t]])];
    if (p.h > p.t) s.push(lathe([[ri - p.th, p.t], [ri, p.t], [ri, p.h], [ri - p.th, p.h]]));
    const holes = boltCircle(p.nb, p.pcd, p.db); holes.push(circle(0, 0, p.bore / 2, 64));
    s.push(ext(circle(0, 0, ri - p.th + 0.01, 96), holes, Math.max(p.t, p.h) - p.th, p.th));
    return s;
  },
  fits: (p) => ({ [p.bore]: 'H8' }),
  notes: () => ['Friction faces parallel within 0.02, runout 0.05', 'Balance G16', 'Minimum thickness mark on hat'],
  dfa: { alpha: 360, beta: 360, ins: 'screw', essential: 'Wear part, rotates with hub' },
  fm: [
    ['Absorb braking energy', 'Overheating, cracking', 'Brake fade, longer stopping', 'Low thermal mass', 9, 'Energy calculation, dyno test', 'heat'],
    ['Stay attached', 'Bolt slip', 'Loss of braking', 'Low clamp capacity', 10, 'Clamp torque check, torque audit', 'clamp'],
  ],
  kc: () => [['Thickness variation ≤ 0.01', 'Micrometer, 8 points', '100%'], ['Face runout ≤ 0.05', 'Dial', '100%'], ['Hardness', 'Brinell', 'Per batch']],
});

// ---------------------------------------------------------------- hub
F({
  id: 'hub', name: 'Flanged hub / coupling hub', proc: 'forge_turned', mats: ['EN8', 'SG500', 'EN19', 'AL7075'], mat: 'EN8',
  req: [['T', 'Torque', 'N·m'], ['Fr', 'Radial load at flange', 'kN'], ['bore', 'Shaft bore', 'mm'], ['keyed', 'Keyed bore (1/0)', ''], ['sf', 'Safety factor', '']],
  params: [P('Df', 'Flange diameter', 'mm', 30, 1400, 5), P('tf', 'Flange thickness', 'mm', 3, 120, 1), P('pcd', 'Bolt circle', 'mm', 20, 1200, 1), P('nb', 'Bolts / studs', '', 3, 48, 1), P('db', 'Hole', 'mm', 6.6, 39, 1, { list: LISTS.hole }), P('Dh', 'Hub diameter', 'mm', 15, 600, 1), P('Lh', 'Hub length', 'mm', 8, 500, 1), P('bore', 'Bore', 'mm', 4, 400, 1, { fixed: true })],
  size(r, m) {
    const b = r.bore; const Dh = Math.round(Math.max(b * 1.6, b + 16)); const db = b < 20 ? 6.6 : b < 50 ? 13.5 : 17.5;
    const pcd = Math.round(Dh + db + 10); return { Df: R(pcd + 2 * db + 10, 5), tf: Math.max(4, Math.round(b * 0.35)), pcd, nb: 6, db, Dh, Lh: Math.round(Math.max(10, 1.2 * b)), bore: b };
  },
  norm(p) { p.Dh = Math.max(p.Dh, p.bore + 6); },
  checks(p, r, m) {
    const sf = sfOf(r), T = r.T * 1000, Fp = 0.75 * PROOF_88 * As(p.db); const out = [
      C('clamp', 'Bolt clamp torque capacity', (p.nb * Fp * 0.15 * p.pcd) / 2 / 1000, r.T * sf, 'N·m', '>=', { nb: 1, db: 1 }, 'T = n·Fp·μ·PCD/2'),
      C('tors', 'Hub barrel torsion', (16 * T * p.Dh) / (PI * (p.Dh ** 4 - p.bore ** 4)), (0.577 * m.Sy) / sf, 'MPa', '<=', { Dh: 1 }, 'τ = 16T·D / π(D⁴ − d⁴)'),
      C('flange', 'Flange root bending', (6 * (r.Fr || 0) * 1000 * ((p.Df - p.Dh) / 4)) / (PI * p.Dh * p.tf * p.tf), m.Sy / sf, 'MPa', '<=', { tf: 1 }, 'σ = 6F·e / (πD·t²)'),
      C('edge', 'Edge distance', (p.Df - p.pcd) / 2, p.db + 3, 'mm', '>=', { Df: 1 }, 'e ≥ hole + 3'),
      C('clear', 'Bolt circle clears hub', p.pcd, p.Dh + p.db + 6, 'mm', '>=', { pcd: 1, Df: 1 }, 'PCD ≥ D_hub + hole + 6'),
    ];
    if (r.keyed) { const w = Math.max(3, p.bore / 4); out.push(C('key', 'Key shear', (2 * T) / (p.bore * w * p.Lh), (0.577 * 350) / sf, 'MPa', '<=', { Lh: 1 }, 'τ = 2T/(d·w·L)')); }
    return out;
  },
  solids(p, r) {
    const hole = r && r.keyed ? keyBore(p.bore, Math.max(3, p.bore / 4), Math.max(1.2, p.bore / 12)) : circle(0, 0, p.bore / 2, 64);
    return [ext(circle(0, 0, p.Df / 2, 96), [...boltCircle(p.nb, p.pcd, p.db, PI / p.nb), hole], 0, p.tf), lathe([[p.bore / 2, p.tf], [p.Dh / 2, p.tf], [p.Dh / 2, p.tf + p.Lh - 1], [p.Dh / 2 - 1, p.tf + p.Lh], [p.bore / 2, p.tf + p.Lh]])];
  },
  fits: (p) => ({ [p.bore]: 'H7' }),
  notes: (p) => [`${p.nb} holes Ø${p.db} on PCD ${p.pcd}`, 'Faces square to bore within 0.03'],
  dfa: { alpha: 360, beta: 360, ins: 'press', essential: 'Joins shaft to wheel or coupling' },
  fm: [
    ['Transmit torque', 'Joint slip', 'Loss of drive', 'Low clamp, wrong torque', 9, 'Clamp capacity check, torque audit', 'clamp'],
    ['Carry radial load', 'Flange crack', 'Wheel or coupling separation', 'Thin flange', 9, 'Flange bending check', 'flange'],
  ],
  kc: (p) => [[`Bore Ø${p.bore} H7`, 'Bore gauge', '100%'], ['PCD position', 'CMM', '1 in 20'], ['Face runout', 'Dial', '1 in 5']],
});

// ---------------------------------------------------------------- helical spring
F({
  id: 'spring', name: 'Helical compression spring', proc: 'spring', mats: ['SPRING', 'SS304'], mat: 'SPRING',
  req: [['F', 'Maximum working load', 'kN'], ['k', 'Required rate', 'N/mm'], ['sf', 'Safety factor', '']],
  params: [P('d', 'Wire diameter', 'mm', 0.5, 80, 0.5), P('D', 'Mean coil diameter', 'mm', 3, 600, 1), P('n', 'Active coils', '', 2, 40, 0.5), P('L0', 'Free length', 'mm', 5, 2500, 1)],
  size(r, m) {
    const F = r.F * 1000, G = G_OF(m); let best = null;
    for (let C0 = 12; C0 >= 4; C0 -= 0.25) {
      const Kw = (4 * C0 - 1) / (4 * C0 - 4) + 0.615 / C0; const d = R(Math.sqrt((8 * F * C0 * Kw) / (PI * 0.43 * m.Su)), 0.5);
      const D = Math.round(C0 * d); const n = R((G * d ** 4) / (8 * D ** 3 * r.k), 0.5); best = { d, D, n: Math.max(2, n) }; if (n >= 3) break;
    }
    const Ls = (best.n + 2) * best.d; return { ...best, L0: Math.ceil(Ls + 1.25 * (F / r.k) + 2) };
  },
  checks(p, r, m) {
    const F = r.F * 1000, Cx = p.D / p.d, Kw = (4 * Cx - 1) / (4 * Cx - 4) + 0.615 / Cx, k = (G_OF(m) * p.d ** 4) / (8 * p.D ** 3 * p.n), Ls = (p.n + 2) * p.d, dF = F / k;
    return [
      C('tau', 'Shear stress at max load (Wahl)', (Kw * 8 * F * p.D) / (PI * p.d ** 3), 0.45 * m.Su, 'MPa', '<=', { d: 1 }, 'τ = Kw·8FD/πd³'),
      RG('index', 'Spring index D/d', Cx, 4, 12, '', { D: 1 }, { D: -1 }, 'C = D/d 4 to 12'),
      RG('rate', 'Rate vs required', k / r.k, 0.9, 1.1, '×', { n: -1, D: -1 }, { n: 1 }, 'k = Gd⁴/(8D³n), within ±10%'),
      C('clash', 'Working length above solid + 15%', p.L0 - dF, Ls + 0.15 * dF, 'mm', '>=', { L0: 1 }, 'L_work ≥ Ls + 0.15δ'),
      C('buckle', 'Slenderness L0/D', p.L0 / p.D, 5.2, '', '<=', { D: 1 }, 'L0/D ≤ 5.2 (fixed ends)'),
    ];
  },
  solids(p) { return [{ t: 'spring', D: p.D, d: p.d, n: p.n, L0: p.L0 }]; },
  fits: () => ({}),
  notes: (p) => [`Ends closed and ground, ${p.n + 2} total coils, right hand`, 'Shot peen and preset', 'Epoxy coat'],
  dfa: { alpha: 180, beta: 0, ins: 'slide', essential: 'Stores energy, different material' },
  fm: [
    ['Provide force', 'Fatigue break', 'Loss of preload or recoil', 'Stress high, no peening', 8, 'Wahl stress check, peening spec', 'tau'],
    ['Keep rate', 'Set or sag', 'Function drifts', 'No presetting', 5, 'Rate tolerance, presetting', 'rate'],
  ],
  kc: () => [['Free length', 'Height gauge', '100%'], ['Rate at test load', 'Spring tester', '1 in 10'], ['Squareness 2°', 'Square', '1 in 10']],
});

// ---------------------------------------------------------------- roller / drum pulley
F({
  id: 'roller', name: 'Drum pulley / roller', proc: 'fab_turned', mats: ['ST52', 'E250'], mat: 'ST52',
  req: [['F', 'Resultant radial load', 'kN'], ['T', 'Drive torque', 'N·m'], ['Lf', 'Face length', 'mm'], ['Dmin', 'Minimum diameter', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Shell diameter', 'mm', 60, 2000, 5), P('t', 'Shell wall', 'mm', 2, 40, 0.5), P('Lf', 'Face length', 'mm', 100, 3000, 5, { fixed: true }), P('ds', 'Shaft diameter', 'mm', 15, 300, 5), P('Ls', 'Shaft stub length', 'mm', 30, 600, 5), P('te', 'End disc thickness', 'mm', 4, 80, 1)],
  size(r) { const D = R(Math.max(r.Dmin || 100, 100), 5); const ds = R(Math.max(20, cb((32 * Math.max(r.F * 1000 * 60, (r.T || 0) * 1000) * 2.2) / (PI * 350)) * 1.15), 5); return { D, t: Math.max(3, R(D * 0.025, 0.5)), Lf: r.Lf, ds, Ls: Math.max(60, R(ds * 2.2, 5)), te: Math.max(8, Math.round(ds * 0.4)) }; },
  norm(p) { p.ds = Math.min(p.ds, p.D * 0.55); },
  checks(p, r, m) {
    const sf = sfOf(r), F = r.F * 1000, Do = p.D, Di = p.D - 2 * p.t, I = (PI * (Do ** 4 - Di ** 4)) / 64, Z = (2 * I) / Do, M = (F * p.Lf) / 8, dl = (5 * F * p.Lf ** 3) / (384 * m.E * I);
    const Ms = (F / 2) * (p.Ls * 0.45), Zs = (PI * p.ds ** 3) / 32, ss = vm(Ms / Zs, ((r.T || 0) * 1000) / (2 * Zs));
    return [
      C('shell', 'Shell bending stress', M / Z, m.Sy / sf, 'MPa', '<=', { t: 1 }, 'σ = (F·L/8)/Z'),
      C('defl', 'Shell deflection', dl, p.Lf / 1000, 'mm', '<=', { D: 1 }, 'δ = 5FL³/384EI ≤ L/1000'),
      C('shaft', 'Shaft stress at bearing (EN8)', ss, 350 / sf, 'MPa', '<=', { ds: 1 }, 'σv with M = F/2·0.45Ls'),
      C('disc', 'End disc thickness', p.te, 1.5 * p.t, 'mm', '>=', { te: 1 }, 'te ≥ 1.5t'),
      C('dia', 'Diameter for belt or rope', p.D, r.Dmin || 0, 'mm', '>=', { D: 1 }, 'D ≥ minimum for belt class'),
    ];
  },
  solids(p) {
    const ri = p.ds / 2, ro = p.D / 2, a = p.Ls, b = p.Ls + p.Lf, L = b + p.Ls;
    return [lathe([[0, 0], [ri - 1, 0], [ri, 1], [ri, L - 1], [ri - 1, L], [0, L]]), lathe([[ri, a], [ro, a], [ro, b], [ri, b], [ri, b - p.te], [ro - p.t, b - p.te], [ro - p.t, a + p.te], [ri, a + p.te]])];
  },
  fits: (p) => ({ [p.ds]: 'h7' }),
  notes: () => ['Shell crowned 0.5% for belt tracking', 'End discs welded to shell and hub, stress relieve', 'Dynamic balance G16'],
  dfa: { alpha: 360, beta: 0, ins: 'slide', essential: 'Rotates relative to frame' },
  fm: [
    ['Carry belt load', 'Shell to disc weld crack', 'Pulley failure, belt damage', 'Shell bending high', 8, 'Shell stress check, weld UT', 'shell'],
    ['Turn freely', 'Shaft fatigue at bearing', 'Conveyor stops', 'Small shaft', 8, 'Shaft stress check', 'shaft'],
  ],
  kc: (p) => [[`Shaft Ø${p.ds} h7 at bearings`, 'Micrometer', '100%'], ['Shell TIR ≤ 0.5', 'Dial', '100%'], ['Weld UT', 'Ultrasonic', '1 in 5']],
});

// ---------------------------------------------------------------- impeller
F({
  id: 'impeller', name: 'Centrifugal impeller (closed)', proc: 'cast_turned', mats: ['GG25', 'CF8M', 'BRONZE'], mat: 'GG25',
  req: [['Q', 'Flow', 'm³/h'], ['H', 'Head', 'm'], ['n', 'Speed', 'rpm'], ['bore', 'Shaft bore', 'mm']],
  params: [P('D2', 'Impeller diameter', 'mm', 80, 900, 1), P('b2', 'Outlet width', 'mm', 4, 150, 0.5), P('D1', 'Eye diameter', 'mm', 30, 500, 1), P('z', 'Blades', '', 4, 9, 1), P('ts', 'Shroud thickness', 'mm', 3, 25, 0.5), P('tb', 'Blade thickness', 'mm', 3, 25, 0.5), P('bore', 'Bore', 'mm', 10, 150, 1, { fixed: true })],
  size(r) {
    const u2 = Math.sqrt((2 * 9.81 * r.H) / 1.05) * 1.04, D2 = Math.round((60 * u2) / (PI * r.n) * 1000), q = r.Q / 3600, dh = (r.bore || 30) * 1.5;
    const D1 = Math.round(Math.sqrt((4 * q) / (PI * 3.2) * 1e6 + dh * dh)); const b2 = R(q / ((PI * D2) / 1000 * 0.9 * 0.1 * u2) * 1000, 0.5);
    return { D2, b2: Math.max(5, b2), D1, z: 6, ts: Math.max(4, R(D2 * 0.018, 0.5)), tb: Math.max(4, R(D2 * 0.015, 0.5)), bore: r.bore || 30 };
  },
  norm(p) { p.D1 = Math.min(p.D1, 0.7 * p.D2); },
  checks(p, r, m) {
    const u2 = (PI * p.D2 * r.n) / 60000, H = (1.05 * u2 * u2) / (2 * 9.81), q = r.Q / 3600, cm = q / ((PI * p.D2) / 1000 * (p.b2 / 1000) * 0.9), dh = p.bore * 1.5, c0 = q / ((PI / 4) * (p.D1 ** 2 - dh * dh) * 1e-6);
    const umax = { GG25: 35, CF8M: 50, BRONZE: 40 }[m.key] || 35;
    return [
      RG('head', 'Head produced vs duty', H / r.H, 1.0, 1.12, '×', { D2: 1 }, { D2: -1 }, 'H = ψ·u2²/2g, ψ = 1.05'),
      RG('phi', 'Outlet flow coefficient cm2/u2', cm / u2, 0.06, 0.16, '', { b2: -1 }, { b2: 1 }, 'φ2 0.06 to 0.16'),
      C('eye', 'Eye velocity (suction)', c0, 4.5, 'm/s', '<=', { D1: 1 }, 'c0 = Q / A_eye ≤ 4.5 m/s'),
      C('tip', 'Tip speed for material', u2, umax, 'm/s', '<=', {}, `u2 ≤ ${umax} m/s for this material`),
      C('cast', 'Minimum cast section', Math.min(p.tb, p.ts), 4, 'mm', '>=', { tb: 1, ts: 1 }, 'Sand cast ≥ 4 mm'),
    ];
  },
  solids(p) {
    const r2 = p.D2 / 2, r1 = p.D1 / 2, rh = p.bore * 0.75 + 6, ts = p.ts, b2 = p.b2, hub = Math.max(20, p.bore * 0.9);
    const s = [lathe([[p.bore / 2, -hub], [rh, -hub], [rh, 0], [r2, 0], [r2, ts], [p.bore / 2, ts]]), lathe([[r1, ts + b2], [r2, ts + b2], [r2, 2 * ts + b2], [r1 + ts, 2 * ts + b2 + 0.25 * p.D1 - ts], [r1 + ts, 2 * ts + b2 + 0.25 * p.D1], [r1, 2 * ts + b2 + 0.25 * p.D1]])];
    const rs = Math.max(rh + 2, r1 * 0.85), beta = (25 * PI) / 180, edgeA = [], edgeB = [];
    for (let i = 0; i <= 16; i++) { const rr = rs + (r2 - 1 - rs) * (i / 16), th = -Math.log(rr / rs) / Math.tan(beta), dth = p.tb / (2 * rr); edgeA.push([rr * Math.cos(th - dth), rr * Math.sin(th - dth)]); edgeB.push([rr * Math.cos(th + dth), rr * Math.sin(th + dth)]); }
    const blade = ccw([...edgeA, ...edgeB.reverse()]);
    for (let k = 0; k < p.z; k++) s.push(ext(blade, [], ts, b2, (k / p.z) * 2 * PI, 'blade'));
    return s;
  },
  fits: (p) => ({ [p.bore]: 'H7' }),
  notes: (p) => [`${p.z} backward curved blades, outlet angle 25°`, 'Balance to ISO 21940 G6.3, trim D2 to duty', 'Wear ring land on front shroud'],
  dfa: { alpha: 360, beta: 360, ins: 'press', essential: 'Rotates, does the pumping' },
  fm: [
    ['Deliver head and flow', 'Duty not met', 'Process short of flow', 'Wrong D2 or b2', 8, 'Head check, performance test', 'head'],
    ['Avoid cavitation', 'Cavitation erosion', 'Noise, impeller loss', 'High eye velocity', 7, 'Eye velocity check, NPSH test', 'eye'],
  ],
  kc: (p) => [[`D2 Ø${p.D2}`, 'Vernier', '100%'], ['Residual unbalance G6.3', 'Balancing machine', '100%'], [`Bore Ø${p.bore} H7`, 'Bore gauge', '100%']],
});

// ---------------------------------------------------------------- link / lever
F({
  id: 'link', name: 'Link / lever', proc: 'forge_machined', mats: ['EN19', 'EN8', 'ST52', 'AL7075'], mat: 'EN19',
  req: [['F', 'Axial load', 'kN'], ['c', 'Pin centres', 'mm'], ['d1', 'Eye 1 bore', 'mm'], ['d2', 'Eye 2 bore', 'mm'], ['comp', 'Can be in compression (1/0)', ''], ['pa', 'Allowable bearing pressure', 'MPa'], ['sf', 'Safety factor', '']],
  params: [P('c', 'Centre distance', 'mm', 20, 4000, 1, { fixed: true }), P('d1', 'Eye 1 bore', 'mm', 5, 200, 1, { fixed: true }), P('d2', 'Eye 2 bore', 'mm', 5, 200, 1, { fixed: true }), P('R1', 'Eye 1 radius', 'mm', 6, 250, 1), P('R2', 'Eye 2 radius', 'mm', 6, 250, 1), P('t', 'Thickness', 'mm', 3, 200, 1)],
  size(r, m) { const t = Math.ceil(Math.max(6, (r.F * 1000) / (Math.max(r.d1, r.d2) * (r.pa || 120)))); return { c: r.c, d1: r.d1, d2: r.d2, R1: Math.ceil(r.d1 * 0.95), R2: Math.ceil(r.d2 * 0.95), t }; },
  checks(p, r, m) {
    const sf = sfOf(r), F = r.F * 1000; const net = (R, d) => F / ((2 * R - d) * p.t), so = (R, d) => F / (2 * (R - d / 2) * p.t);
    const out = [
      C('net1', 'Net section at eye 1', net(p.R1, p.d1), m.Sy / sf, 'MPa', '<=', { R1: 1 }, 'σ = F / ((2R − d)·t)'),
      C('net2', 'Net section at eye 2', net(p.R2, p.d2), m.Sy / sf, 'MPa', '<=', { R2: 1 }, 'σ = F / ((2R − d)·t)'),
      C('shear1', 'Shear out at eye 1', so(p.R1, p.d1), (0.577 * m.Sy) / sf, 'MPa', '<=', { R1: 1 }, 'τ = F / (2(R − d/2)·t)'),
      C('bear', 'Bearing pressure in eyes', F / (Math.min(p.d1, p.d2) * p.t), Math.min(r.pa || 120, (1.2 * m.Sy) / sf), 'MPa', '<=', { t: 1 }, 'p = F / (d·t)'),
    ];
    if (r.comp) { const w = 2 * Math.min(p.R1, p.R2) * 0.9, I = (w * p.t ** 3) / 12; out.push(C('buckle', 'Buckling margin about thin axis', (PI * PI * m.E * I) / (p.c * p.c) / F, 3, '×', '>=', { t: 1 }, 'Pcr = π²EI/L²')); }
    return out;
  },
  solids(p) { const o = hull([...circle(-p.c / 2, 0, p.R1, 48), ...circle(p.c / 2, 0, p.R2, 48)]); return [ext(o, [circle(-p.c / 2, 0, p.d1 / 2, 48), circle(p.c / 2, 0, p.d2 / 2, 48)], 0, p.t)]; },
  fits: (p) => ({ [p.d1]: 'H8', [p.d2]: 'H8' }),
  notes: (p) => [`Centres ${p.c} ±0.1`, 'Eyes square to faces within 0.05', 'Forged, remove flash, shot blast'],
  dfa: { alpha: 180, beta: 180, ins: 'slide', essential: 'Moves relative to neighbours' },
  fm: [
    ['Transfer load', 'Eye fracture', 'Linkage collapse', 'Net section undersize', 9, 'Lug checks, proof load', 'net1'],
    ['Keep alignment', 'Link buckles', 'Mechanism jams', 'Thin section in compression', 8, 'Buckling check', 'bear'],
  ],
  kc: (p) => [[`Centre distance ${p.c} ±0.1`, 'CMM', '1 in 10'], [`Eye bores Ø${p.d1}/${p.d2} H8`, 'Bore gauge', '100%'], ['Thickness', 'Micrometer', '1 in 10']],
});

// ---------------------------------------------------------------- bracket
F({
  id: 'bracket', name: 'Mounting bracket', proc: 'plate', mats: ['ST52', 'E250', 'AL6061', 'SG500'], mat: 'ST52',
  req: [['F', 'Load at hole', 'kN'], ['h', 'Height of load hole above base', 'mm'], ['ho', 'Load hole', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('w', 'Base width', 'mm', 30, 1500, 5), P('h', 'Load height', 'mm', 20, 1500, 1, { fixed: true }), P('t', 'Thickness', 'mm', 3, 100, 1), P('ho', 'Load hole', 'mm', 6, 120, 1, { fixed: true }), P('nb', 'Base bolts', '', 2, 8, 1), P('db', 'Bolt hole', 'mm', 6.6, 33, 1, { list: LISTS.hole })],
  size(r, m) { const sf = sfOf(r); const t = Math.max(6, Math.ceil((r.F * 1000) / (r.ho * 0.6 * m.Sy / sf))); const w = R(Math.max(3 * r.ho, Math.sqrt((6 * r.F * 1000 * r.h * sf) / (t * m.Sy))), 5); return { w, h: r.h, t, ho: r.ho, nb: 2, db: r.F > 40 ? 17.5 : 13.5 }; },
  checks(p, r, m) {
    const sf = sfOf(r), F = r.F * 1000, Rt = 1.1 * p.ho; const xs = []; for (let i = 0; i < p.nb; i++) xs.push(-0.4 * p.w + (0.8 * p.w * i) / Math.max(1, p.nb - 1));
    const Sx2 = xs.reduce((a, x) => a + x * x, 0) || 1; const Fm = (F * p.h * 0.4 * p.w) / Sx2; const Fbolt = Math.sqrt(sq(F / p.nb) + sq(Fm));
    return [
      C('root', 'In plane bending at base', (6 * F * p.h) / (p.t * p.w * p.w), m.Sy / sf, 'MPa', '<=', { w: 1, t: 1 }, 'σ = 6F·h / (t·w²)'),
      C('net', 'Net section at load hole', F / ((2 * Rt - p.ho) * p.t), m.Sy / sf, 'MPa', '<=', { t: 1 }, 'σ = F / ((2R − d)·t)'),
      C('bear', 'Bearing at load hole', F / (p.ho * p.t), (0.9 * m.Sy) / sf, 'MPa', '<=', { t: 1 }, 'p = F / (d·t)'),
      C('bolt', 'Most loaded base bolt shear (8.8)', (Fbolt * sf) / As(p.db), 0.4 * PROOF_88, 'MPa', '<=', { nb: 1, db: 1 }, 'Direct + moment share, τ = F·SF/As'),
      C('space', 'Bolt spacing', (0.8 * p.w) / Math.max(1, p.nb - 1), 2.5 * p.db, 'mm', '>=', { w: 1 }, 'Pitch ≥ 2.5 hole'),
    ];
  },
  solids(p) {
    const Rt = 1.1 * p.ho, hb = 3 * p.db; const o = hull([...circle(0, p.h, Rt, 40), [-p.w / 2, 0], [p.w / 2, 0], [-p.w / 2, hb], [p.w / 2, hb]]);
    const holes = [circle(0, p.h, p.ho / 2, 40)]; for (let i = 0; i < p.nb; i++) holes.push(circle(-0.4 * p.w + (0.8 * p.w * i) / Math.max(1, p.nb - 1), 1.5 * p.db, p.db / 2, 24));
    return [ext(o, holes, 0, p.t)];
  },
  fits: (p) => ({ [p.ho]: 'H9' }),
  notes: () => ['Laser or plasma cut, deburr all edges', 'Holes drilled after cutting where tolerance H9 applies', 'Primer and paint, RAL 7016'],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Joins two separate assemblies' },
  fm: [
    ['Hold mounted unit', 'Root crack', 'Unit falls or misaligns', 'Bending stress high, vibration', 8, 'Root bending check, vibration test', 'root'],
    ['Stay bolted', 'Bolt shear or loosening', 'Unit loose', 'Too few bolts', 7, 'Bolt group check, torque', 'bolt'],
  ],
  kc: (p) => [['Hole positions', 'CMM or template', 'First off + 1 in 20'], ['Thickness', 'Vernier', 'Per sheet'], ['Flatness 0.5', 'Feeler', '1 in 10']],
});

// ---------------------------------------------------------------- plate
F({
  id: 'plate', name: 'Plate (base, edge, drawbar, frame)', proc: 'plate', mats: ['ST52', 'E250', 'HARDOX', 'AL6061', 'CFRP'], mat: 'ST52',
  req: [['F', 'Load', 'kN'], ['span', 'Unsupported span', 'mm'], ['W0', 'Width', 'mm'], ['hc', 'Centre hole (0 none)', 'mm'], ['wear', 'Wear allowance', 'mm'], ['dr', 'Deflection limit span/', ''], ['sf', 'Safety factor', '']],
  params: [P('L', 'Length', 'mm', 30, 4000, 5), P('W', 'Width', 'mm', 20, 2500, 5), P('t', 'Thickness', 'mm', 1, 120, 0.5), P('nb', 'Holes per row', '', 2, 16, 1), P('db', 'Hole', 'mm', 3.4, 33, 1, { list: [3.4, 4.5, 5.5, ...LISTS.hole] }), P('hc', 'Centre hole', 'mm', 0, 200, 1, { fixed: true })],
  size(r, m) { const sf = sfOf(r), W = r.W0 || 200, F = r.F * 1000, M = (F * r.span) / 4; const t = R(Math.sqrt((6 * M * sf) / (W * m.Sy)) + (r.wear || 0), m.form === 'layup' ? 0.5 : 1); return { L: R(r.span + 60, 5), W, t: Math.max(m.form === 'layup' ? 1.5 : 3, t), nb: Math.max(2, Math.round(r.span / 250) + 1), db: W < 100 ? 4.5 : m.form === 'layup' ? 5.5 : W < 300 ? 13.5 : 17.5, hc: r.hc || 0 }; },
  checks(p, r, m) {
    const sf = sfOf(r), F = r.F * 1000, te = p.t - (r.wear || 0), light = m.form === 'layup' || m.key === 'AL6061' ? 0.8 : 1, M = (F * r.span) / 4, I = (light * p.W * te ** 3) / 12;
    const out = [
      C('bend', 'Bending stress over span', (6 * M) / (light * p.W * te * te), m.Sy / sf, 'MPa', '<=', { t: 1 }, 'σ = 6M/(W·t²), M = F·span/4'),
      C('defl', 'Deflection', (F * r.span ** 3) / (48 * m.E * I), r.span / (r.dr || 300), 'mm', '<=', { t: 1 }, 'δ = FL³/48EI'),
      C('fit', 'Span fits between holes', p.L - 3 * p.db, r.span, 'mm', '>=', { L: 1 }, 'L − 3·hole ≥ span'),
      C('edge', 'Hole edge distance', 1.5 * p.db, Math.min(Math.max(1.5 * p.db, p.t), 58.5), 'mm', '>=', { db: 1 }, 'e ≥ 1.5d and ≥ t (to 58.5 mm)'),
    ];
    if (p.hc > 0) out.push(C('pinbear', 'Bearing at centre hole', F / (p.hc * te), (0.9 * m.Sy) / sf, 'MPa', '<=', { t: 1 }, 'p = F/(d·t)'));
    return out;
  },
  solids(p, r, m) {
    const c = Math.min(10, 0.08 * p.W), holes = [], e = 1.5 * p.db; for (const y of [-p.W / 2 + e, p.W / 2 - e]) for (let i = 0; i < p.nb; i++) holes.push(circle(-p.L / 2 + e + ((p.L - 2 * e) * i) / Math.max(1, p.nb - 1), y, p.db / 2, 24));
    if (p.hc > 0) holes.push(circle(0, 0, p.hc / 2, 48));
    if (m && (m.form === 'layup' || m.key === 'AL6061') && p.W > 60) { const n = Math.max(1, Math.floor((p.L - 4 * e) / (p.W * 0.55))); const rl = Math.min(p.W * 0.18, (p.L - 4 * e) / (2.6 * n)); for (let i = 0; i < n; i++) { const x = -((n - 1) * p.W * 0.55) / 2 + i * p.W * 0.55; if (!(p.hc > 0 && Math.abs(x) < p.hc)) holes.push(circle(x, 0, rl, 32)); } }
    return [ext(rect(0, 0, p.L, p.W, c), holes, 0, p.t)];
  },
  fits: (p) => (p.hc ? { [p.hc]: 'H11' } : {}),
  notes: (p, m) => [m && m.form === 'layup' ? 'CNC router cut, seal edges with epoxy' : 'Laser or plasma cut, deburr', `${2 * p.nb} holes Ø${p.db}`, 'Flatness 1 mm per metre'],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Structural base or replaceable wear part' },
  fm: [
    ['Carry load', 'Plate yields or cracks', 'Unit sags, misalignment', 'Thin plate', 7, 'Bending and deflection check', 'bend'],
    ['Stay fixed', 'Holes elongate', 'Loose joint', 'Edge distance small', 5, 'Edge distance rule', 'edge'],
  ],
  kc: (p) => [['Thickness', 'Micrometer', 'Per sheet'], ['Hole pattern', 'Template or CMM', 'First off'], ['Flatness', 'Straight edge', '1 in 10']],
});

// ---------------------------------------------------------------- box beam
F({
  id: 'beam', name: 'Welded box beam', proc: 'fab', mats: ['ST52', 'E250', 'AL6061'], mat: 'ST52',
  req: [['F', 'Design load', 'kN'], ['L', 'Length', 'mm'], ['V', 'Shear force', 'kN'], ['ss', 'Simply supported (1) or cantilever (0)', ''], ['dr', 'Deflection limit L/', ''], ['sf', 'Safety factor', '']],
  params: [P('H', 'Depth', 'mm', 40, 2000, 5), P('B', 'Width', 'mm', 30, 1500, 5), P('tf', 'Flange plate', 'mm', 3, 80, 1), P('tw', 'Web plate', 'mm', 3, 60, 1), P('L', 'Length', 'mm', 200, 40000, 5, { fixed: true })],
  size(r, m) { const sf = sfOf(r), M = r.F * 1000 * r.L / (r.ss ? 4 : 1); const H = R(cb((M * sf * 6) / m.Sy) * 1.6, 5); return { H, B: R(H * 0.6, 5), tf: Math.max(5, Math.round(H / 30)), tw: Math.max(4, Math.round(H / 45)), L: r.L }; },
  checks(p, r, m) {
    const sf = sfOf(r), I = (p.B * p.H ** 3 - (p.B - 2 * p.tw) * (p.H - 2 * p.tf) ** 3) / 12, M = (r.F * 1000 * p.L) / (r.ss ? 4 : 1), dl = r.ss ? (r.F * 1000 * p.L ** 3) / (48 * m.E * I) : (r.F * 1000 * p.L ** 3) / (3 * m.E * I);
    return [
      C('bend', 'Bending stress', (M * p.H) / 2 / I, m.Sy / sf, 'MPa', '<=', { H: 1, tf: 1 }, 'σ = M·y/I'),
      C('shear', 'Web shear', ((r.V || r.F) * 1000) / (2 * p.tw * (p.H - 2 * p.tf)), (0.577 * m.Sy) / sf, 'MPa', '<=', { tw: 1 }, 'τ = V / (2·tw·hw)'),
      C('defl', 'Deflection', dl, p.L / (r.dr || 250), 'mm', '<=', { H: 1 }, r.ss ? 'δ = FL³/48EI' : 'δ = FL³/3EI'),
      C('fl', 'Flange plate slenderness', (p.B - 2 * p.tw) / p.tf, 40, '', '<=', { tf: 1 }, 'b/t ≤ 40'),
      C('wb', 'Web plate slenderness', (p.H - 2 * p.tf) / p.tw, 60, '', '<=', { tw: 1 }, 'h/t ≤ 60'),
      RG('hb', 'Depth to width', p.H / p.B, 1, 3, '', { B: -1 }, { B: 1 }, 'H/B 1 to 3'),
    ];
  },
  solids(p) { const inner = rect(0, 0, p.B - 2 * p.tw, p.H - 2 * p.tf); return [ext(rect(0, 0, p.B, p.H), [inner], 0, p.L), ext(inner, [], 0, p.tf, 0, 'end'), ext(inner, [], p.L - p.tf, p.tf, 0, 'end')]; },
  fits: () => ({}),
  notes: (p) => [`Flanges ${p.tf} mm, webs ${p.tw} mm, fillet welds a = ${Math.max(4, Math.round(0.7 * Math.min(p.tf, p.tw)))} continuous`, 'Weld to ISO 5817 level C, MPI 10%', p.tf > 25 ? 'Preheat 100 °C for plates over 25 mm' : 'Stress relieve after welding if machined'],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Main structure' },
  fm: [
    ['Carry bending load', 'Weld toe fatigue crack', 'Structure fails', 'High stress range at weld', 9, 'Stress check, weld class, MPI', 'bend'],
    ['Stay stiff', 'Local plate buckling', 'Loss of stiffness', 'Thin plates', 7, 'Slenderness limits', 'fl'],
  ],
  kc: () => [['Overall length and straightness', 'Tape and string', '100%'], ['Weld size', 'Weld gauge', '100%'], ['MPI on critical welds', 'MPI', '10%']],
});

// ---------------------------------------------------------------- track shoe
F({
  id: 'shoe', name: 'Track shoe (single grouser)', proc: 'rolled', mats: ['B30', 'ST52'], mat: 'B30',
  req: [['Wm', 'Machine mass', 't'], ['Lt', 'Track length on ground', 'mm'], ['gp', 'Allowed ground pressure', 'kPa'], ['p', 'Link pitch', 'mm'], ['gauge', 'Link rail width', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('W', 'Shoe width', 'mm', 200, 1200, 50), P('p', 'Pitch', 'mm', 100, 300, 1, { fixed: true }), P('t', 'Plate thickness', 'mm', 6, 40, 1), P('hg', 'Grouser height', 'mm', 10, 80, 1), P('tg', 'Grouser thickness', 'mm', 8, 40, 1), P('db', 'Bolt hole', 'mm', 13.5, 26, 1, { list: [13.5, 17.5, 22, 26] })],
  size(r) { const W = R((r.Wm * 9.81 * 1000) / (2 * r.Lt * (r.gp / 1000)), 50); return { W: Math.max(300, W), p: r.p, t: Math.round(r.p * 0.065), hg: Math.round(r.p * 0.13), tg: Math.round(r.p * 0.1), db: r.p > 180 ? 22 : 17.5 }; },
  checks(p, r, m) {
    const gpa = (r.Wm * 9.81 * 1000) / (2 * r.Lt * p.W); const a = Math.max(10, (p.W - r.gauge) / 2), q = gpa * p.p * 2.5, M = (q * a * a) / 2;
    const A1 = p.p * p.t, y1 = p.t / 2, A2 = p.tg * p.hg, y2 = p.t + p.hg / 2, yc = (A1 * y1 + A2 * y2) / (A1 + A2); const I = (p.p * p.t ** 3) / 12 + A1 * sq(yc - y1) + (p.tg * p.hg ** 3) / 12 + A2 * sq(y2 - yc);
    const Zmin = I / Math.max(yc, p.t + p.hg - yc);
    return [
      C('gp', 'Ground pressure', gpa * 1000, r.gp, 'kPa', '<=', { W: 1 }, 'p = m·g / (2·L·W)'),
      C('bend', 'Shoe overhang bending, impact ×2.5', M / Zmin, m.Sy / sfOf(r, 1.5), 'MPa', '<=', { t: 1 }, 'M = q·a²/2 on plate + grouser section'),
      RG('grouser', 'Grouser height to pitch', p.hg / p.p, 0.1, 0.3, '', { hg: 1 }, { hg: -1 }, 'hg/p 0.10 to 0.30'),
      C('wid', 'Width within 4.5× link assembly width', p.W / r.gauge, 4.5, '×', '<=', {}, 'Wide shoes twist the links'),
    ];
  },
  solids(p, r) {
    const g = (r && r.gauge) || p.W * 0.4; const holes = []; for (const x of [-g * 0.42, g * 0.42]) for (const y of [-p.p * 0.22, p.p * 0.22]) holes.push(circle(x, y, p.db / 2, 24));
    holes.push(roundRect(0, -p.p * 0.05, g * 0.22, p.p * 0.16, p.p * 0.06));
    return [ext(rect(0, 0, p.W, p.p, 4), holes, 0, p.t), ext(rect(0, p.p / 2 - p.tg / 2 - p.p * 0.06, p.W, p.tg, 2), [], p.t, p.hg)];
  },
  fits: () => ({}),
  notes: () => ['Rolled section, through hardened 40 to 45 HRC', 'Bolt holes punched or drilled, countersunk for track bolts', 'Mud hole for self cleaning'],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Wear part, replaceable' },
  fm: [
    ['Spread machine weight', 'Ground pressure too high', 'Machine sinks, poor traction', 'Narrow shoe', 6, 'Ground pressure check', 'gp'],
    ['Survive rock impact', 'Shoe bends or cracks', 'Track damage', 'Thin section', 7, 'Overhang bending check', 'bend'],
  ],
  kc: () => [['Hardness 40 to 45 HRC', 'Rockwell', '1 per batch'], ['Hole pitch', 'Template', '1 in 20'], ['Flatness', 'Surface plate', '1 in 20']],
});

// ---------------------------------------------------------------- bucket tooth
F({
  id: 'tooth', name: 'Bucket tooth (point)', proc: 'casting', mats: ['CASTMN', 'HARDOX'], mat: 'CASTMN',
  req: [['F', 'Breakout load per tooth', 'kN'], ['wv', 'Wear volume needed', 'cm³'], ['mmax', 'Maximum mass for hand change', 'kg'], ['sf', 'Safety factor', '']],
  params: [P('Lt', 'Length', 'mm', 80, 600, 5), P('Bt', 'Width', 'mm', 40, 250, 5), P('Ht', 'Height at adapter', 'mm', 30, 200, 1), P('tt', 'Tip thickness', 'mm', 6, 40, 1), P('wp', 'Pocket wall', 'mm', 6, 40, 1)],
  size(r, m) { const Ht = Math.round(cb(r.F * 1000 * 0.55 * 6 * sfOf(r) / (m.Sy * 0.7)) * 1.6); return { Lt: R(Math.max(2.2 * Ht, 120), 5), Bt: R(Math.max(0.9 * Ht, 60), 5), Ht, tt: Math.max(8, Math.round(0.2 * Ht)), wp: Math.max(8, Math.round(0.18 * Ht)) }; },
  checks(p, r, m) {
    const Hp = Math.max(1, p.Ht - 2 * p.wp), Bp = Math.max(1, p.Bt - 2 * p.wp), Z = (p.Bt * p.Ht ** 3 - Bp * Hp ** 3) / (6 * p.Ht), M = r.F * 1000 * 0.55 * p.Lt;
    const wear = (((p.Ht + p.tt) / 2) * (p.Lt * 0.5) * p.Bt) / 1000;
    return [
      C('bend', 'Bending at adapter nose', M / Z, m.Sy / sfOf(r, 1.5), 'MPa', '<=', { Ht: 1, wp: 1 }, 'σ = M/Z, hollow nose section'),
      C('wear', 'Wear material ahead of pocket', wear, r.wv, 'cm³', '>=', { Lt: 1 }, 'V = mean height × wear length × width'),
      C('wall', 'Pocket wall for casting', p.wp, 0.15 * p.Ht, 'mm', '>=', { wp: 1 }, 'wall ≥ 0.15H'),
    ];
  },
  solids(p) {
    const L = p.Lt, H = p.Ht, Hp = H - 2 * p.wp, Lp = 0.45 * L, x0 = -L / 2;
    const full = [[x0, -H / 2], [x0 + L - 6, -p.tt / 2], [x0 + L, -p.tt / 2 + 3], [x0 + L, p.tt / 2], [x0 + L * 0.55, H * 0.35], [x0, H / 2]];
    const mid = [[x0 + Lp, -Hp * 0.28], [x0 + Lp, Hp * 0.28], [x0, Hp / 2], [x0, H / 2], [x0 + L * 0.55, H * 0.35], [x0 + L, p.tt / 2], [x0 + L, -p.tt / 2 + 3], [x0 + L - 6, -p.tt / 2], [x0, -H / 2], [x0, -Hp / 2]];
    const pin = circle(x0 + Lp * 0.55, 0, Math.max(6, H * 0.09), 32);
    return [ext(ccw(full), [pin], 0, p.wp), ext(ccw(mid), [], p.wp, p.Bt - 2 * p.wp), ext(ccw(full), [pin], p.Bt - p.wp, p.wp)];
  },
  fits: () => ({}),
  notes: () => ['Cast, harden and temper 47 to 52 HRC', 'Pocket to fit adapter nose, pin retained', 'Lifting eye or grip marked'],
  dfa: { alpha: 360, beta: 360, ins: 'slide', essential: 'Wear part, changed in the field' },
  fm: [
    ['Penetrate ground', 'Tooth breaks at adapter', 'Bucket damage, downtime', 'Bending overload', 8, 'Nose bending check', 'bend'],
    ['Last for planned hours', 'Wears through early', 'Frequent change', 'Low wear volume', 5, 'Wear volume check', 'wear'],
  ],
  kc: () => [['Hardness 47 to 52 HRC', 'Rockwell', '1 per heat'], ['Pocket fit to adapter gauge', 'Go gauge', '100%'], ['Casting soundness', 'Cut section', 'First article']],
});

// ---------------------------------------------------------------- tube (arm, leg, strut)
F({
  id: 'tube', name: 'Tube arm / strut', proc: 'composite', mats: ['CFRP', 'AL6061', 'AL7075', 'ST52'], mat: 'CFRP',
  req: [['F', 'Tip load', 'N'], ['L', 'Length', 'mm'], ['mtip', 'Mass at tip', 'kg'], ['rpm', 'Rotor speed (0 none)', 'rpm'], ['dmax', 'Tip deflection limit', '% of L'], ['sf', 'Safety factor', '']],
  params: [P('Do', 'Outside diameter', 'mm', 6, 300, 1), P('t', 'Wall', 'mm', 0.5, 20, 0.5), P('L', 'Length', 'mm', 50, 3000, 5, { fixed: true })],
  size(r, m) { const Do = Math.round(Math.max(12, cb((32 * r.F * r.L * sfOf(r)) / (PI * m.Sy * 0.4)))); return { Do, t: Math.max(1, R(Do * 0.06, 0.5)), L: r.L }; },
  checks(p, r, m) {
    const sf = sfOf(r), Di = p.Do - 2 * p.t, I = (PI * (p.Do ** 4 - Di ** 4)) / 64, Z = (2 * I) / p.Do, A = (PI * (p.Do ** 2 - Di ** 2)) / 4, mb = A * p.L * m.rho * 1e-9;
    const out = [
      C('bend', 'Root bending stress', (r.F * p.L) / Z, m.Sy / sf, 'MPa', '<=', { Do: 1 }, 'σ = F·L/Z'),
      C('defl', 'Tip deflection', ((r.F * p.L ** 3) / (3 * m.E * I) / p.L) * 100, r.dmax || 1.5, '% L', '<=', { Do: 1 }, 'δ = FL³/3EI'),
      C('crush', 'Clamp crushing D/t', p.Do / p.t, 35, '', '<=', { t: 1 }, 'D/t ≤ 35 at clamps'),
    ];
    if (r.rpm) { const f = (1 / (2 * PI)) * Math.sqrt((3 * m.E * 1e6 * I * 1e-12) / ((r.mtip + 0.24 * mb) * (p.L / 1000) ** 3)); const f1 = r.rpm / 60; out.push(C('freq', 'Arm frequency vs rotor 1P', Math.abs(f - f1) / f1, 0.2, '', '>=', { Do: 1 }, `f = ${f.toFixed(0)} Hz vs 1P ${f1.toFixed(0)} Hz, keep ≥ 20% apart`)); }
    return out;
  },
  solids(p) { const ro = p.Do / 2, ri = ro - p.t; return [lathe([[ri, 0], [ro, 0], [ro, p.L], [ri, p.L]])]; },
  fits: (p) => ({ [p.Do]: 'h9' }),
  notes: (p, m) => [m && m.form === 'layup' ? 'Roll wrapped 0/90 and ±45 plies, sand clamp zones' : 'Cut to length, deburr', 'Bonded aluminium end fittings, Araldite 2015'],
  dfa: { alpha: 360, beta: 0, ins: 'screw', essential: 'Main structure' },
  fm: [
    ['Hold motor rigid', 'Arm resonance', 'Vibration, poor control', 'Frequency near rotor 1P', 7, 'Frequency check, tap test', 'defl'],
    ['Carry thrust', 'Arm breaks at clamp', 'Crash', 'Crushing at clamp', 9, 'D/t limit, clamp design', 'bend'],
  ],
  kc: (p) => [[`OD Ø${p.Do} h9`, 'Micrometer', '1 in 5'], ['Wall', 'Micrometer', '1 in 10'], ['Straightness 0.5/m', 'Surface plate', '1 in 10']],
});

// ---------------------------------------------------------------- tank
F({
  id: 'tank', name: 'Tank (cylinder with dished ends)', proc: 'rotomold', mats: ['HDPE', 'CRCA', 'AL6061', 'SS304'], mat: 'HDPE',
  req: [['V', 'Capacity', 'L'], ['P', 'Test pressure', 'bar'], ['tmin', 'Minimum wall for process', 'mm'], ['Dmax', 'Maximum diameter', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('D', 'Diameter', 'mm', 100, 2000, 5), P('Lc', 'Straight length', 'mm', 20, 4000, 5), P('t', 'Wall', 'mm', 0.8, 20, 0.5), P('dn', 'Neck / filler', 'mm', 20, 250, 5)],
  size(r) { const V = r.V * 1e6; const D = R(Math.min(r.Dmax || 1e9, cb((V / (PI / 4 * 1.6 + PI / 12)))), 5); const Lc = R(Math.max(20, (V - (PI * D ** 3) / 12) / ((PI / 4) * D * D)), 5); return { D, Lc, t: Math.max(r.tmin || 2, 2), dn: R(Math.max(40, D * 0.18), 5) }; },
  checks(p, r, m) {
    const Di = p.D - 2 * p.t, Vc = ((PI / 4) * Di * Di * p.Lc + (PI * Di ** 3) / 12) / 1e6;
    return [
      RG('cap', 'Capacity vs required', Vc / r.V, 1.0, 1.15, '×', { Lc: 1 }, { Lc: -1 }, 'V = πD²L/4 + πD³/12'),
      C('hoop', 'Hoop stress at test pressure', ((r.P / 10) * p.D) / (2 * p.t), m.Sy / sfOf(r, 2), 'MPa', '<=', { t: 1 }, 'σ = pD/2t'),
      C('wall', 'Minimum wall for process', p.t, r.tmin || 1.5, 'mm', '>=', { t: 1 }, 'Rotomould ≥ 3 mm, sheet ≥ 1.2 mm'),
      C('dia', 'Diameter within envelope', p.D, r.Dmax || 1e9, 'mm', '<=', { D: -1 }, 'Fits frame or chassis space'),
    ];
  },
  solids(p) {
    const R0 = p.D / 2, h = p.D / 4, t = p.t, rn = p.dn / 2, hn = Math.max(15, p.D * 0.06), pts = []; const N = 14;
    for (let i = 0; i <= N; i++) { const a = (-PI / 2) + (i / N) * (PI / 2); pts.push([R0 * Math.cos(a), h + h * Math.sin(a)]); }
    const zt = h + p.Lc; const aN = Math.acos(Math.min(0.999, rn / R0));
    for (let i = 0; i <= N; i++) { const a = (i / N) * aN; pts.push([R0 * Math.cos(a), zt + h * Math.sin(a)]); }
    const zn = zt + h * Math.sin(aN); pts.push([rn, zn + hn], [rn - t, zn + hn]);
    const Ri = R0 - t, hi = h - t, aNi = Math.acos(Math.min(0.999, (rn - t) / Ri));
    for (let i = N; i >= 0; i--) { const a = (i / N) * aNi; pts.push([Ri * Math.cos(a), zt + hi * Math.sin(a)]); }
    for (let i = N; i >= 0; i--) { const a = (-PI / 2) + (i / N) * (PI / 2); pts.push([Ri * Math.cos(a), h + hi * Math.sin(a)]); }
    return [lathe(pts.map(([x, z]) => [Math.max(0, x), z]))];
  },
  fits: () => ({}),
  notes: (p, m) => [m && m.form === 'rotomold' ? 'Rotomoulded, UV stabilised, wall ±15%' : 'Rolled shell and pressed dished ends, seam welded', `Filler neck Ø${p.dn} with screw cap and vent`, 'Leak test 0.3 bar air, 5 min'],
  dfa: { alpha: 360, beta: 360, ins: 'screw', essential: 'Holds fluid' },
  fm: [
    ['Hold fluid', 'Leak', 'Fluid loss, fire risk if fuel', 'Thin wall, weld or moulding defect', 8, 'Wall check, 100% leak test', 'hoop'],
    ['Give capacity', 'Capacity short', 'Shorter run time', 'Length wrong', 4, 'Capacity check', 'cap'],
  ],
  kc: () => [['Leak test', 'Pressure decay', '100%'], ['Wall thickness', 'Ultrasonic', '1 per shift'], ['Capacity', 'Fill test', 'First article']],
});

// ---------------------------------------------------------------- flanged bearing housing
const BRG = BEARINGS.slice().sort((a, b) => a[1] - b[1] || a[4] - b[4]);
export const BRG_TABLE = BRG;
F({
  id: 'housing', name: 'Flanged bearing housing', proc: 'cast_turned', mats: ['GG25', 'SG500', 'ST52'], mat: 'GG25',
  req: [['Fr', 'Radial load', 'kN'], ['n', 'Speed', 'rpm'], ['ds', 'Shaft diameter', 'mm'], ['life', 'Required bearing life', 'h'], ['sf', 'Safety factor', '']],
  params: [P('bi', 'Bearing (table index)', '', 0, BRG.length - 1, 1), P('A', 'Flange square', 'mm', 60, 900, 5), P('tf', 'Flange thickness', 'mm', 6, 100, 1), P('Dh', 'Boss diameter', 'mm', 40, 700, 5), P('Lh', 'Boss length', 'mm', 15, 300, 1), P('s', 'Bolt square', 'mm', 40, 850, 1), P('db', 'Bolt hole', 'mm', 9, 33, 1, { list: LISTS.hole })],
  size(r) {
    let bi = BRG.findIndex((b) => b[1] >= r.ds); if (bi < 0) bi = BRG.length - 1; const B = BRG[bi]; const Dh = R(B[2] * 1.35, 5);
    const db = B[2] > 150 ? 22 : 17.5; const s = Math.ceil((Dh / 2 + db / 2 + 6) * Math.SQRT2 * 1.0 + 2); return { bi, A: R(s + 3 * db, 5), tf: Math.max(12, Math.round(B[2] * 0.18)), Dh, Lh: B[3] + 18, s, db };
  },
  norm(p) { const B = BRG[p.bi]; p.Dh = Math.max(p.Dh, B[2] + 16); p.Lh = Math.max(p.Lh, B[3] + 12); },
  checks(p, r, m) {
    const B = BRG[p.bi], pe = B[5] === 'ball' ? 3 : 10 / 3; const L10 = Math.pow(B[4] / Math.max(0.01, r.Fr), pe) * 1e6 / (60 * Math.max(1, r.n));
    const M = r.Fr * 1000 * (p.Lh / 2 + p.tf), Fb = M / p.s / 2 + (r.Fr * 1000) / 8;
    return [
      C('bore', 'Bearing bore fits shaft', B[1], r.ds, 'mm', '>=', { bi: 1 }, `Bearing ${B[0]}, d = ${B[1]}`),
      C('life', `Bearing L10 life (${B[0]})`, L10, r.life || 20000, 'h', '>=', { bi: 1 }, 'L10h = (C/P)^p·10⁶ / 60n'),
      C('seat', 'Seat wall', (p.Dh - B[2]) / 2, Math.max(8, 0.12 * B[2]), 'mm', '>=', { Dh: 1 }, 'Wall ≥ 0.12·D'),
      C('bolt', 'Bolt tension from overturning (8.8)', (Fb * sfOf(r)) / As(p.db), 0.75 * PROOF_88, 'MPa', '<=', { db: 1, s: 1 }, 'Fb = M/s/2 + F/8'),
      C('clear', 'Bolts clear the boss', (p.s / Math.SQRT2), p.Dh / 2 + p.db / 2 + 3, 'mm', '>=', { s: 1 }, 'Diagonal ≥ boss + hole + 3'),
      C('edge', 'Flange edge distance', (p.A - p.s) / 2, 1.2 * p.db, 'mm', '>=', { A: 1 }, 'e ≥ 1.2 hole'),
    ];
  },
  solids(p) {
    const B = BRG[p.bi], Do = B[2], h = p.s / 2; const holes = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => circle(x, y, p.db / 2, 24)); holes.push(circle(0, 0, Do / 2 - 4, 64));
    return [ext(roundRect(0, 0, p.A, p.A, p.A * 0.14), holes, 0, p.tf), lathe([[Do / 2, p.tf], [p.Dh / 2, p.tf], [p.Dh / 2, p.tf + p.Lh - 1.5], [p.Dh / 2 - 1.5, p.tf + p.Lh], [Do / 2, p.tf + p.Lh]])];
  },
  fits: (p) => ({ [BRG[p.bi][2]]: 'H7' }),
  notes: (p) => [`Bearing ${BRG[p.bi][0]} (d ${BRG[p.bi][1]}, D ${BRG[p.bi][2]}), seat Ø${BRG[p.bi][2]} H7`, 'Grease nipple M8 radial, labyrinth seal cover', 'Bolt holes for 4 × M' + boltFor(p.db)],
  dfa: { alpha: 360, beta: 90, ins: 'screw', essential: 'Holds bearing, separate from frame for service' },
  fm: [
    ['Hold bearing', 'Bearing early failure', 'Shaft stops, damage', 'Life under requirement, contamination', 7, 'L10 check, seal design', 'life'],
    ['Stay fixed to frame', 'Bolts loosen', 'Misalignment', 'Overturning moment', 6, 'Bolt check, torque', 'bolt'],
  ],
  kc: (p) => [[`Seat Ø${BRG[p.bi][2]} H7`, 'Bore gauge', '100%'], ['Face square to seat 0.03', 'CMM', '1 in 20'], ['Casting soundness', 'Visual and cut section', 'First article']],
});

// ---------------------------------------------------------------- chassis side rail (cold formed C channel)
const cProps = (p) => { const I = (p.B * p.H ** 3 - (p.B - p.t) * (p.H - 2 * p.t) ** 3) / 12; return { I, Z: (2 * I) / p.H, A: p.t * (p.H + 2 * p.B - 2 * p.t) }; };
F({
  id: 'rail', name: 'Chassis side rail (C channel)', proc: 'pressed', mats: ['S500MC', 'ST52'], mat: 'S500MC',
  req: [['F', 'Load carried by this rail', 'kN'], ['L', 'Frame length', 'mm'], ['span', 'Wheelbase', 'mm'], ['kd', 'Dynamic factor', ''], ['dr', 'Deflection limit span/', ''], ['sf', 'Safety factor', '']],
  params: [P('H', 'Web depth', 'mm', 100, 400, 1), P('B', 'Flange width', 'mm', 40, 120, 1), P('t', 'Thickness', 'mm', 3, 12, 0.5), P('L', 'Length', 'mm', 2000, 12000, 10, { fixed: true })],
  size(r, m) { const sf = sfOf(r, 1.5); const M = (r.F * 1000 * (r.kd || 2.5) * r.span) / 8; let H = 120; for (; H <= 400; H += 5) { const p = { H, B: R(H * 0.3, 1), t: Math.max(4, R(H / 42, 0.5)) }; if (cProps(p).Z * m.Sy >= M * sf) break; } return { H, B: R(H * 0.3, 1), t: Math.max(4, R(H / 42, 0.5)), L: r.L }; },
  checks(p, r, m) {
    const sf = sfOf(r, 1.5), w = (r.F * 1000) / r.span, kd = r.kd || 2.5, { I, Z } = cProps(p), M = (w * kd * r.span * r.span) / 8;
    return [
      C('bend', `Bending at mid wheelbase, dynamic ×${kd}`, M / Z, m.Sy / sf, 'MPa', '<=', { H: 1, t: 1 }, 'M = w·kd·Lw²/8, σ = M/Z'),
      C('defl', 'Static deflection over wheelbase', (5 * w * r.span ** 4) / (384 * m.E * I), r.span / (r.dr || 500), 'mm', '<=', { H: 1 }, 'δ = 5wL⁴/384EI'),
      C('fl', 'Flange width to thickness', p.B / p.t, 15, '', '<=', { t: 1 }, 'b/t ≤ 15, flange local buckling'),
      C('web', 'Web depth to thickness', p.H / p.t, 60, '', '<=', { t: 1 }, 'h/t ≤ 60'),
      C('form', 'Thickness within press brake capacity', p.t, 10, 'mm', '<=', { H: 1 }, 't ≤ 10 mm on 400 t brake over 8 m'),
      RG('hb', 'Web to flange ratio', p.H / p.B, 2.5, 4.2, '', { B: -1 }, { B: 1 }, 'H/B 2.5 to 4.2'),
    ];
  },
  solids(p) {
    const H = p.H, B = p.B, t = p.t, o = [[0, -H / 2], [B, -H / 2], [B, -H / 2 + t], [t, -H / 2 + t], [t, H / 2 - t], [B, H / 2 - t], [B, H / 2], [0, H / 2]];
    return [ext(o, [], 0, p.L)];
  },
  fits: () => ({}),
  notes: (p) => [`Cold formed C ${p.H}×${p.B}×${p.t}, inside bend radius ${Math.max(1.5 * p.t, 6)} mm`, 'Holes punched to frame drilling pattern, no flame cut holes in flanges', 'No welding on flanges; cross members bolted or huck bolted to web', 'E-coat black, 25 µm'],
  dfa: { alpha: 360, beta: 180, ins: 'screw', essential: 'Main structure, carries all loads' },
  fm: [
    ['Carry body and payload', 'Flange crack at hole or notch', 'Frame breaks', 'High stress at bump, hole in flange', 9, 'Bending check, no holes in flanges', 'bend'],
    ['Stay straight', 'Frame sag', 'Body and driveline misalign', 'Low stiffness', 6, 'Deflection check', 'defl'],
    ['Keep section shape', 'Flange buckles', 'Loss of strength', 'Thin wide flange', 7, 'b/t limit', 'fl'],
  ],
  kc: (p) => [[`Web depth ${p.H} ±1`, 'Gauge', '1 in 5'], ['Straightness 2 mm per 3 m', 'String line', '100%'], ['Hole pattern', 'Template', 'First off + 1 in 10']],
});

// ---------------------------------------------------------------- excavator bucket (welded)
export const bucketGeo = (p) => { // side profile: hinge lugs on the top back, mouth facing forward (+x), lip at 330°
  const Rb = p.Rb, t = p.t, arc = (r, a0, a1, n = 44) => { const pts = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * PI) / 180; pts.push([r * Math.cos(a), r * Math.sin(a)]); } return pts; };
  const a0 = 127, a1 = 330; const outer = arc(Rb, a0, a1), inner = arc(Rb - t, a1, a0);
  const lip = [Rb * Math.cos((a1 * PI) / 180), Rb * Math.sin((a1 * PI) / 180)], back = [Rb * Math.cos((a0 * PI) / 180), Rb * Math.sin((a0 * PI) / 180)], front = [0.25 * Rb, 0.97 * Rb];
  const side = [...outer, front, [0.25 * Rb, 1.32 * Rb], [back[0], 1.32 * Rb]];
  const nx = -(front[1] - back[1]), ny = front[0] - back[0], nl = Math.hypot(nx, ny); const top = [back, front, [front[0] - (nx / nl) * t, front[1] - (ny / nl) * t], [back[0] - (nx / nl) * t, back[1] - (ny / nl) * t]];
  return { outer, inner, side, top, lip, lipDir: a1 + 90, h1: [-0.33 * Rb, 1.16 * Rb], h2: [0.1 * Rb, 1.16 * Rb], Rb };
};
F({
  id: 'bucket', name: 'Excavator bucket (welded)', proc: 'weldment', mats: ['ST52', 'HARDOX'], mat: 'ST52',
  req: [['V', 'Heaped capacity', 'm³'], ['Wb', 'Width at lip', 'mm'], ['F', 'Breakout force', 'kN'], ['d', 'Hinge pin', 'mm'], ['sf', 'Safety factor', '']],
  params: [P('W', 'Width', 'mm', 400, 2500, 10), P('Rb', 'Shell radius', 'mm', 200, 1200, 5), P('t', 'Shell plate', 'mm', 6, 40, 1), P('ts', 'Side plate', 'mm', 6, 40, 1), P('d', 'Hinge bore', 'mm', 30, 160, 1, { fixed: true })],
  size(r) { const W = r.Wb; const Rb = R(Math.sqrt((r.V * 1e9) / (1.15 * W * 2.9)), 5); return { W, Rb, t: Math.max(8, Math.round(Rb / 40)), ts: Math.max(8, Math.round(Rb / 45)), d: r.d }; },
  checks(p, r, m) {
    const g = bucketGeo(p), sf = sfOf(r, 1.5), F = r.F * 1000, V = (Math.abs(area(g.side)) * (p.W - 2 * p.ts) * 1.15) / 1e9;
    return [
      C('cap', 'Heaped capacity, SAE J296 style', V, r.V, 'm³', '>=', { Rb: 1 }, 'V = side area × inside width × 1.15'),
      C('tmin', 'Shell plate for abrasion', p.t, Math.max(8, p.Rb / 45), 'mm', '>=', { t: 1 }, 't ≥ R/45'),
      C('boss', 'Hinge boss bearing (bosses 1.5× side plate)', (1.3 * F) / (p.d * 2 * 1.5 * p.ts), 120 / sf * 1.5, 'MPa', '<=', { ts: 1 }, 'p = 1.3F / (d·2·1.5ts)'),
      C('side', 'Side plate bending under breakout', (3 * F) / (p.ts * 1.2 * p.Rb), m.Sy / sf, 'MPa', '<=', { ts: 1 }, 'σ = 6(F/2)(1.2R)/(ts(1.2R)²)'),
      RG('wr', 'Width to shell radius', p.W / p.Rb, 1.3, 2.8, '', { Rb: -1 }, { Rb: 1 }, 'W/R 1.3 to 2.8'),
    ];
  },
  solids(p) {
    const g = bucketGeo(p), hole = (c) => circle(c[0], c[1], p.d / 2, 40);
    return [ext([...g.outer, ...g.inner], [], p.ts, p.W - 2 * p.ts), ext(g.top, [], p.ts, p.W - 2 * p.ts), ext(g.side, [hole(g.h1), hole(g.h2)], 0, p.ts), ext(g.side, [hole(g.h1), hole(g.h2)], p.W - p.ts, p.ts)];
  },
  fits: (p) => ({ [p.d]: 'H8' }),
  notes: (p) => [`Shell ${p.t} mm rolled to R${p.Rb}, side plates ${p.ts} mm`, 'Hinge bosses line bored after welding, Ø' + p.d + ' H8', 'Wear plate 400 HB on lip and side cutters', 'MPI on boss welds'],
  dfa: { alpha: 360, beta: 180, ins: 'slide', essential: 'Separate tool, changed for the job' },
  fm: [
    ['Hold and dig material', 'Boss weld crack', 'Bucket drops off hinge', 'Bearing stress at boss', 9, 'Boss check, MPI', 'boss'],
    ['Resist wear', 'Shell wears through', 'Loss of capacity, leaks', 'Thin shell, abrasive rock', 6, 'Shell thickness rule', 'tmin'],
    ['Carry rated load', 'Under capacity', 'Productivity short', 'Profile too small', 5, 'Capacity check', 'cap'],
  ],
  kc: (p) => [[`Hinge bores Ø${p.d} H8, coaxial 0.2`, 'Line bore bar gauge', '100%'], [`Width ${p.W} ±3`, 'Tape', '100%'], ['Weld size and MPI', 'Gauge, MPI', '100% bosses']],
});

// ---------------------------------------------------------------- monobloc rail wheel (bogie and crane wheels)
F({
  id: 'wheel', name: 'Monobloc rail wheel', proc: 'wheel', mats: ['R8T', 'EN19'], mat: 'R8T',
  req: [['P', 'Static wheel load', 'kN'], ['D0', 'Nominal tread diameter', 'mm'], ['v', 'Speed', 'km/h'], ['bore', 'Wheel seat diameter', 'mm'], ['wr', 'Rim width', 'mm'], ['Rc', 'Rail head crown radius', 'mm'], ['mu', 'Braking adhesion', ''], ['sf', 'Safety factor', '']],
  params: [P('D', 'Tread diameter', 'mm', 200, 1300, 5), P('tr', 'Rim thickness (radial)', 'mm', 15, 120, 1), P('tw', 'Web thickness', 'mm', 10, 80, 1), P('Dh', 'Hub diameter', 'mm', 60, 500, 5), P('Lh', 'Hub length', 'mm', 40, 300, 1), P('wr', 'Rim width', 'mm', 40, 160, 1, { fixed: true }), P('bore', 'Bore', 'mm', 30, 300, 1, { fixed: true })],
  size(r) { const D = r.D0; return { D, tr: Math.round(0.075 * D), tw: Math.max(14, Math.round(0.03 * D)), Dh: R(1.55 * r.bore, 5), Lh: Math.max(r.wr + 20, Math.round(0.95 * r.bore)), wr: r.wr, bore: r.bore }; },
  checks(p, r, m) {
    const sf = sfOf(r), Pn = r.P * 1000, Es = m.E / (2 * (1 - 0.09)), Re = Math.sqrt((p.D / 2) * (r.Rc || 300)); const p0 = Math.cbrt((6 * Pn * Es * Es) / (PI ** 3 * Re * Re));
    const H = 0.4 * Pn * 1.3, arm = p.D / 2 - p.tr - p.Dh / 2; const sw = (6 * H * arm) / (PI * (p.Dh / 2 + arm / 2) * p.tw * p.tw);
    const d = p.bore, dl = 0.0012 * d, pf = ((m.E * dl) / (2 * d)) * (1 - (d / p.Dh) ** 2); const Th = (pf * PI * d * p.Lh * 0.12 * d) / 2; const Tb = (r.mu || 0.3) * r.P * 1000 * (p.D / 2);
    return [
      C('hertz', 'Wheel rail contact pressure, static wheel load', p0, 2.5 * m.Sy, 'MPa', '<=', { D: 1 }, 'Hertz, R_e = √(R_wheel · rail crown)'),
      C('web', 'Web bending under flange force H = 0.4P', sw, m.Sy / sf, 'MPa', '<=', { tw: 1 }, 'σ = 6·H·a / (π·r_m·t²)'),
      C('rim', 'Rim thickness for wear and reprofiling', p.tr, Math.max(25, 0.07 * p.D), 'mm', '>=', { tr: 1 }, 'Radial rim ≥ 0.07 D'),
      C('press', 'Press fit holds braking torque', Th / Tb, 2, '×', '>=', { Lh: 1, Dh: 1 }, 'T = p·π·d·L·μ·d/2, δ = 0.0012 d, μ 0.12'),
      RG('hub', 'Hub to bore ratio', p.Dh / p.bore, 1.4, 2.4, '', { Dh: 1 }, { Dh: -1 }, 'Dh/d 1.4 to 2.0'),
    ];
  },
  solids(p) {
    const rb = p.bore / 2, rh = p.Dh / 2, R0 = p.D / 2, rr = R0 - p.tr, zc = p.Lh / 2, w = p.wr / 2, t = p.tw / 2, fh = Math.max(12, 0.034 * p.D);
    return [lathe([[rb, 0], [rh, 0], [rh, zc - t], [rr, zc - t], [rr, zc - w], [R0 + fh, zc - w], [R0 + fh, zc - w + 0.35 * fh], [R0, zc - w + 1.25 * fh], [R0, zc + w], [rr, zc + w], [rr, zc + t], [rh, zc + t], [rh, p.Lh], [rb, p.Lh]])];
  },
  fits: (p) => ({ [p.bore]: 'Press fit, δ 0.0012d' }),
  notes: (p) => ['Forged and rolled, rim quenched, 255 to 300 HB in rim', `Tread profile to worn wheel profile, flange height ${Math.round(Math.max(12, 0.034 * p.D))} mm`, 'Ultrasonic test of rim and hub 100%', 'Residual unbalance ≤ 75 g·m'],
  dfa: { alpha: 360, beta: 360, ins: 'press', essential: 'Runs on rail, wear part' },
  fm: [
    ['Carry wheel load', 'Rolling contact fatigue, shelling', 'Tread spalls, derailment risk', 'Contact pressure high', 9, 'Hertz check, UT', 'hertz'],
    ['Stay on axle', 'Wheel moves on axle', 'Gauge loss, derailment', 'Low interference', 10, 'Press fit check, press on curve record', 'press'],
    ['Guide on rail', 'Web crack', 'Wheel fails', 'Flange force on thin web', 8, 'Web check', 'web'],
  ],
  kc: (p) => [[`Tread diameter ${p.D} ±0.5`, 'Wheel gauge', '100%'], [`Bore Ø${p.bore} for interference`, 'Bore gauge', '100%'], ['Rim UT', 'Ultrasonic', '100%']],
});

for (const [k, f] of Object.entries(FAMILIES)) f.key = k;
for (const [k, m] of Object.entries(MATERIALS)) m.key = k;
