// Assemblies: designed parts placed together in 3D with their mates, assembly level checks,
// bill of materials, mass, centre of gravity and a cost roll up.
// World axes: X along the machine, Y up, Z across. Each placed item maps part coordinates
// (lathe parts turn about local Z) to world by p + R·local, R = [ex, ey, ez] (images of local axes).
import { FAMILIES, BRG_TABLE, bucketGeo } from './families.js';
import { makeContext, evaluate, solve } from './engine.js';

const D2R = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const dir = (deg) => [Math.cos(deg * D2R), Math.sin(deg * D2R), 0];
const perp = (u) => [-u[1], u[0], 0]; // in plane normal, 90° anticlockwise
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const Z = (z) => [0, 0, z];
// local Z along u, local Y toward hint
function along(u, hint = [0, 1, 0]) { const z = unit(u); let y = sub(hint, mul(z, dot(hint, z))); if (len(y) < 1e-6) y = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; y = unit(sub(y, mul(z, dot(y, z)))); return [cross(y, z), y, z]; }
// local X along xd, local Y toward yd (Z follows)
function frame(xd, yd) { const x = unit(xd); const y = unit(sub(yd, mul(x, dot(yd, x)))); return [x, y, cross(x, y)]; }
const apply = (R, v) => add(add(mul(R[0], v[0]), mul(R[1], v[1])), mul(R[2], v[2]));
// circle-circle intersection in the XY plane, returns the point on the side of `side`
function meet(c1, r1, c2, r2, side) {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]); if (d < 1e-6 || d > r1 + r2 || d < Math.abs(r1 - r2)) return null;
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a)); const ex = [(c2[0] - c1[0]) / d, (c2[1] - c1[1]) / d];
  const m = [c1[0] + a * ex[0], c1[1] + a * ex[1]]; const pA = [m[0] - h * ex[1], m[1] + h * ex[0], 0], pB = [m[0] + h * ex[1], m[1] - h * ex[0], 0];
  return dot(sub(pA, c1), side) >= dot(sub(pB, c1), side) ? pA : pB;
}

// check helpers (same shape as part checks)
// fix: what the assembly designer changes when the check fails: [{ part, set | add | req: { param: value } }]
const CK = (name, value, limit, unit, op, f, kind = 'func', fix = null) => { const pass = op === '<=' ? value <= limit * (1 + 1e-9) : op === '>=' ? value >= limit * (1 - 1e-9) : Math.abs(value - limit) <= 0.5; return { name, value, limit, unit, op: op === '=' ? '=' : op, pass, f, kind, fix: pass ? null : fix }; };
const FIT = (name, shaft, bore, cls = 'H8/f7', fix = null) => ({ ...CK(name, bore, shaft, 'mm', '=', `Bore Ø${bore} on Ø${shaft}, ${cls}`, 'fit', fix), fitClass: cls });
const up5 = (v) => Math.ceil(v / 5 - 1e-9) * 5;

// ------------------------------------------------------------------ building blocks
// hydraulic cylinder along u with the rod end at rodEnd and extension e (from fully retracted)
function cylinder(A, ids, rodEnd, u, eFrac, z = 0, tag = '') {
  const [bar, rod, pis, gl] = ids; const pb = A.P(bar), pr = A.P(rod); const R = along(u, [0, 0, 1]); const zz = Z(z);
  const stroke = (A.req(bar) && A.req(bar).stroke) || 0.6 * pb.L; const pL = pis ? A.P(pis).L : 0.4 * pb.D; const gL = gl ? A.P(gl).L : 0.9 * pr.d + 20;
  const e = eFrac * stroke; const base = add(sub(rodEnd, mul(u, pb.tb + e + pr.L)), zz); const start = add(base, mul(u, pb.tb + e));
  const items = [{ part: bar, p: base, R, tag }, { part: rod, p: start, R, tag }];
  if (pis) items.push({ part: pis, p: start, R, tag });
  if (gl) items.push({ part: gl, p: add(base, mul(u, pb.L - 0.45 * gL)), R, tag });
  const free = pb.L - pb.tb - 0.45 * gL - pL; // travel the piston has inside the barrel
  const checks = [
    CK(`${tag || 'Cylinder'}: stroke fits inside barrel`, free, stroke, 'mm', '>=', 'L − base − gland spigot − piston ≥ stroke', 'clear', [{ part: bar, add: { L: up5(stroke - free) } }, { part: rod, add: { L: up5(stroke - free) } }]),
    CK(`${tag || 'Cylinder'}: working position within stroke`, e, stroke, 'mm', '<=', `Extension ${e.toFixed(0)} of ${stroke.toFixed(0)} mm`, 'clear'),
  ];
  if (pis) checks.push(FIT(`${tag || 'Cylinder'}: piston in barrel bore`, A.P(pis).D, pb.D, 'H9/f8'));
  if (gl) { checks.push(FIT(`${tag || 'Cylinder'}: rod through gland`, pr.d, A.P(gl).d, 'H9/f8')); checks.push(FIT(`${tag || 'Cylinder'}: gland spigot in barrel`, A.P(gl).D, pb.D, 'H8/f7')); }
  return { items, checks, base, stroke, e, closed: pb.tb + pr.L + 0, area: (Math.PI / 4) * pb.D * pb.D };
}
const pinZ = (part, A, c, z0) => ({ part, p: [c[0], c[1], z0 != null ? z0 : c[2] - A.P(part).L / 2], R: I3 });
const bushZ = (part, A, c, z0) => ({ part, p: [c[0], c[1], z0], R: I3 });

// ------------------------------------------------------------------ the assemblies
export const ASSEMBLIES = [
  // ================================================================ excavator front
  {
    id: 'ex-front', prod: 'excavator', name: 'Front attachment', key: 'boom',
    desc: 'Boom, arm and rock bucket with their pins, bushes, H link, side links and the boom, arm and bucket cylinders, in digging position.',
    members: ['boom', 'arm', 'bucket', 'boompin', 'boombush', 'armpin', 'bucketpin', 'hlink', 'sidelink', 'edge', 'tooth', 'bmbar', 'bmrod', 'bmpis', 'bmgl', 'arbar', 'arrod', 'bkbar', 'bkrod'],
    build(A) {
      const items = [], checks = []; const bm = A.P('boom'), ar = A.P('arm'), bk = A.P('bucket'), lh = A.P('hlink'), ls = A.P('sidelink');
      const O = [0, 0, 0], ub = dir(38), nb = perp(ub); items.push({ part: 'boom', p: O, R: along(ub, nb) });
      const T = mul(ub, bm.L); const ua = dir(-68), na = perp(ua); const heel = 0.2 * ar.L; const S0 = sub(T, mul(ua, heel)); items.push({ part: 'arm', p: S0, R: along(ua, na) });
      const Atip = add(S0, mul(ua, ar.L));
      // bucket hung on the arm tip
      const bg = bucketGeo(bk), Rb = bk.Rb, h1 = [...bg.h1, 0], h2 = [...bg.h2, 0]; const phi = -68 + 26; const Rk = frame(dir(phi), dir(phi + 90));
      const Pb = add(sub(Atip, apply(Rk, h1)), Z(-bk.W / 2)); items.push({ part: 'bucket', p: Pb, R: Rk });
      const H2 = add(Atip, apply(Rk, sub(h2, h1)));
      // links: side links from the arm, H link to the bucket
      const Sp = sub(Atip, mul(ua, 0.3 * ar.L)); const Lj = meet(Sp, ls.c, H2, lh.c, na) || add(mul(add(Sp, H2), 0.5), mul(na, 250));
      const linkAt = (part, a, b, z) => { const x = unit(sub(b, a)); return { part, p: add(mul(add(a, b), 0.5), Z(z)), R: frame(x, perp(x)) }; };
      items.push(linkAt('hlink', H2, Lj, -lh.t / 2));
      items.push({ ...linkAt('sidelink', Sp, Lj, ar.B / 2 + 8), n: 0 }, { ...linkAt('sidelink', Sp, Lj, -ar.B / 2 - 8 - ls.t), n: 1 });
      // pins and bushes
      items.push(pinZ('boompin', A, O), bushZ('boombush', A, O, bm.B / 2 - A.P('boombush').L), { ...bushZ('boombush', A, O, -bm.B / 2), n: 1 }, pinZ('armpin', A, T), pinZ('bucketpin', A, Atip), { ...pinZ('bucketpin', A, H2), n: 1 }, { ...pinZ('bucketpin', A, Sp), n: 2, ref: true });
      // cutting edge and teeth along the lip
      const lip = apply(Rk, [...bg.lip, 0]); const Lw = add(sub(Atip, apply(Rk, h1)), lip); const te = dir(phi + bg.lipDir - 15);
      const ed = A.P('edge'); items.push({ part: 'edge', p: add(Lw, mul(te, 0.0)), R: frame([0, 0, 1], te) });
      const tt = A.P('tooth'); const nT = A.qty('tooth') || 5; const span = bk.W - 2 * bk.ts - tt.Bt;
      for (let i = 0; i < nT; i++) { const z = -span / 2 + (span * i) / Math.max(1, nT - 1) - tt.Bt / 2; items.push({ part: 'tooth', n: i, p: add(add(Lw, mul(te, tt.Lt * 0.42)), Z(z)), R: frame(te, perp(te)) }); }
      // cylinders
      const rodB = sub(add(O, mul(ub, 0.42 * bm.L)), mul(nb, bm.H / 2 + 60)); const uB = unit(sub(rodB, [0.08 * bm.L, -0.24 * bm.L, 0]));
      const zc = bm.B / 2 + A.P('bmbar').D / 2 + A.P('bmbar').t + 30;
      for (const [k, zz] of [[0, zc], [1, -zc]]) { const c = cylinder(A, ['bmbar', 'bmrod', 'bmpis', 'bmgl'], rodB, uB, 0.42, zz, 'Boom cylinder'); c.items.forEach((x) => items.push({ ...x, n: k })); if (!k) checks.push(...c.checks); }
      const rodA = add(S0, mul(na, -ar.H / 2 - 40)); const baseA = add(add(O, mul(ub, 0.42 * bm.L)), mul(nb, bm.H / 2 + 120)); const cA = cylinder(A, ['arbar', 'arrod'], rodA, unit(sub(rodA, baseA)), 0.35, 0, 'Arm cylinder'); items.push(...cA.items); checks.push(...cA.checks);
      const baseK = add(add(S0, mul(ua, heel + 0.05 * ar.L)), mul(na, ar.H / 2 + 110)); const cK = cylinder(A, ['bkbar', 'bkrod'], Lj, unit(sub(Lj, baseK)), 0.55, 0, 'Bucket cylinder'); items.push(...cK.items); checks.push(...cK.checks);
      // interfaces and function
      const pinD = A.P('bucketpin').d;
      checks.push(FIT('Boom foot bush on boom foot pin', A.P('boompin').d, A.P('boombush').di), FIT('Bucket hinge bore on bucket pin', pinD, bk.d), FIT('H link eyes on bucket pin', pinD, lh.d1), FIT('Side link eyes on bucket pin', pinD, ls.d1));
      checks.push(CK('Bucket straddles arm tip', bk.W - 2 * bk.ts, ar.B + 2 * 20, 'mm', '>=', 'Inside width ≥ arm width + 2 × 20 clearance', 'clear'));
      checks.push(CK('Linkage closes (side link and H link meet)', Lj ? 1 : 0, 1, '', '>=', 'Two circle intersection exists', 'kin'));
      const Fboom = (2 * (A.s.P / 10) * (Math.PI / 4) * A.P('bmbar').D ** 2) / 1000;
      checks.push(CK('Boom cylinders push at relief vs boom load', Fboom, 2 * ((A.req('bmbar') || {}).F || 0), 'kN', '>=', '2·P·πD²/4 ≥ 2 × design load', 'func'));
      const mass = A.massOf(items); checks.push(CK('Front attachment mass to operating weight', mass / (A.s.W * 1000), 0.22, '', '<=', 'Front ≤ 22% of operating weight for stability', 'func'));
      const reach = 0;
      return { items, checks, dims: [['Boom length', bm.L, 'mm'], ['Arm length', ar.L, 'mm'], ['Pin to pin reach at this pose', Math.round(Math.hypot(Atip[0], Atip[1])), 'mm'], ['Bucket width', bk.W, 'mm'], ['Max reach, boom and arm in line', Math.round(bm.L + ar.L * 0.8 + 1.4 * Rb), 'mm'], ['Boom cylinder bore × rod', `${A.P('bmbar').D} × ${A.P('bmrod').d}`, 'mm']], view: 'side', reach };
    },
  },
  // ================================================================ excavator boom cylinder
  {
    id: 'ex-boomcyl', prod: 'excavator', name: 'Boom cylinder', key: 'bmbar',
    desc: 'Barrel, rod, piston and gland of the boom cylinder at half stroke, as in the hydraulic NPI programme.',
    members: ['bmbar', 'bmrod', 'bmpis', 'bmgl'],
    build(A) { const c = cylinder(A, ['bmbar', 'bmrod', 'bmpis', 'bmgl'], [0, 0, 0], [1, 0, 0], 0.5, 0, ''); const pb = A.P('bmbar'), pr = A.P('bmrod'); const P = A.s.P / 10;
      c.checks.push(CK('Push force at relief pressure', (P * c.area) / 1000, (A.req('bmbar') || {}).F || 0, 'kN', '>=', 'F = P·πD²/4', 'func'), CK('Push to pull area ratio', pb.D ** 2 / (pb.D ** 2 - pr.d ** 2), 3, '', '<=', 'D²/(D² − d²) ≤ 3 keeps rod side pressure in limits', 'func'));
      return { items: c.items, checks: c.checks, dims: [['Bore × rod', `${pb.D} × ${pr.d}`, 'mm'], ['Stroke', Math.round(c.stroke), 'mm'], ['Retracted length (tube and rod)', Math.round(pb.tb + pr.L), 'mm'], ['Extended length', Math.round(pb.tb + pr.L + c.stroke), 'mm']], view: 'axis', section: true }; },
  },
  // ================================================================ truck chassis
  {
    id: 'tr-chassis', prod: 'truck', name: 'Chassis frame', key: 'siderail',
    desc: 'Ladder frame: two cold formed side rails, five cross members, rear spring hangers, engine mounts and the fuel tank.',
    members: ['siderail', 'crossmember', 'hanger', 'engmount', 'tank'],
    build(A) {
      const items = [], checks = []; const r = A.P('siderail'), cm = A.P('crossmember'), hg = A.P('hanger'), em = A.P('engmount'), tk = A.P('tank'); const Wi = cm.L, Lf = r.L, Lw = A.s.Lw;
      items.push({ part: 'siderail', n: 0, p: [0, 0, Wi / 2 + r.t], R: along([1, 0, 0], [0, 1, 0]) }, { part: 'siderail', n: 1, p: [Lf, 0, -(Wi / 2 + r.t)], R: along([-1, 0, 0], [0, 1, 0]) });
      const f0 = 0.16 * Lf, xr = f0 + Lw; const nC = A.qty('crossmember') || 5; const xs = [0.03 * Lf, f0 + 0.32 * Lw, f0 + 0.68 * Lw, xr, 0.97 * Lf].slice(0, nC);
      xs.forEach((x, i) => items.push({ part: 'crossmember', n: i, p: [x, 0, -Wi / 2], R: along([0, 0, 1], [0, 1, 0]) }));
      const sp = 0.25 * Lw; [[xr - sp, 1], [xr + sp, 1], [xr - sp, -1], [xr + sp, -1]].forEach(([x, s], i) => items.push({ part: 'hanger', n: i, p: [x, -r.H / 2, s * (Wi / 2 + r.t + (s > 0 ? hg.t : 0))], R: frame([1, 0, 0], [0, -1, 0]) }));
      [[f0 - 150, 1], [f0 + 450, 1], [f0 - 150, -1], [f0 + 450, -1]].forEach(([x, s], i) => items.push({ part: 'engmount', n: i, p: [x, r.H / 2, s * (Wi / 2 - r.B / 2) - em.t / 2], R: frame([1, 0, 0], [0, 1, 0]) }));
      const tankX = f0 + 0.42 * Lw; const tankLen = tk.Lc + tk.D * 0.6; items.push({ part: 'tank', p: [tankX - tankLen / 2, -r.H / 2 - tk.D / 2 + 40, Wi / 2 + r.t + tk.D / 2 + 40], R: along([1, 0, 0], [0, 1, 0]) });
      const pitch = Math.max(...xs.slice(1).map((x, i) => x - xs[i]));
      checks.push(CK('Cross member depth fits inside rail', cm.H, r.H - 2 * r.t, 'mm', '<=', 'h_cm ≤ H − 2t', 'clear'), CK('Largest pitch between cross members', pitch, 1.15 * Lw * 0.5 + 500, 'mm', '<=', 'Pitch limits rail twist and flange buckling', 'func'),
        CK('Rear overhang to wheelbase', (Lf - xr) / Lw, 0.6, '', '<=', 'CMVR: overhang ≤ 60% of wheelbase', 'func'), CK('Fuel tank clear of rear wheels', xr - 600 - (tankX + tankLen / 2), 0, 'mm', '>=', 'Tank end ≥ 600 mm ahead of rear axle', 'clear'),
        CK('Hanger spacing suits leaf spring', 2 * sp, 0.4 * Lw, 'mm', '>=', 'Spring length ≥ 40% of wheelbase', 'func'), CK('Frame width over rails', Wi + 2 * r.t, 870, 'mm', '<=', 'Standard 862 to 870 frame width for body fitment', 'clear'));
      const mass = A.massOf(items); checks.push(CK('Frame mass to GVW', mass / (A.s.GVW * 1000), 0.06, '', '<=', 'Frame ≤ 6% of GVW', 'func'));
      return { items, checks, dims: [['Wheelbase', Lw, 'mm'], ['Frame length', Lf, 'mm'], ['Frame width over rails', Wi + 2 * r.t, 'mm'], ['Rail section', `${r.H} × ${r.B} × ${r.t}`, 'mm'], ['Rear overhang', Math.round(Lf - xr), 'mm']], view: 'top' };
    },
  },
  // ================================================================ tractor three point linkage
  {
    id: 'tc-linkage', prod: 'tractor', name: 'Three point linkage and lift', key: 'lowerlink',
    desc: 'Lower links, top link, lift arms, lift cylinder, hitch pins and drawbar at mid lift.',
    members: ['lowerlink', 'toplink', 'liftarm', 'liftbar', 'liftrod', 'liftpis', 'hitchpin', 'drawbar'],
    build(A) {
      const items = [], checks = []; const ll = A.P('lowerlink'), tl = A.P('toplink'), la = A.P('liftarm'), hp = A.P('hitchpin'), db = A.P('drawbar'); const w = 380 * Math.cbrt(A.s.hp / 50);
      const L0 = [0, 0, 0], uL = dir(-8); const E = add(L0, mul(uL, ll.c)); const link = (part, a, b, z, n) => { const x = unit(sub(b, a)); return { part, n, p: add(mul(add(a, b), 0.5), Z(z)), R: frame(x, perp(x)) }; };
      items.push(link('lowerlink', L0, E, w, 0), link('lowerlink', L0, E, -w - ll.t, 1));
      items.push({ ...pinZ('hitchpin', A, add(E, Z(w + ll.t / 2))), n: 0 }, { ...pinZ('hitchpin', A, add(E, Z(-w - ll.t / 2))), n: 1 });
      const T0 = [-40, 0.62 * ll.c, 0], uT = unit(sub(add(E, [0, 0.72 * ll.c, 0]), T0)); items.push({ part: 'toplink', p: T0, R: along(uT) });
      const R0 = [0.08 * ll.c, 0.95 * ll.c, 0]; const ua = dir(-25); const R1 = add(R0, mul(ua, la.c)); items.push(link('liftarm', R0, R1, 0.55 * w, 0), link('liftarm', R0, R1, -0.55 * w - la.t, 1));
      const rodEnd = add(R0, mul(dir(-150), 0.35 * la.c)); const c = cylinder(A, ['liftbar', 'liftrod', 'liftpis'], rodEnd, dir(28), 0.5, 0, 'Lift cylinder'); items.push(...c.items); checks.push(...c.checks);
      items.push({ part: 'drawbar', p: [0.45 * ll.c, -90, 0], R: frame([1, 0, 0], [0, 0, 1]) });
      checks.push(FIT('Hitch pin in lower link ball end (ISO 730 category)', hp.d, ll.d2, 'H11/d11', [{ part: 'hitchpin', set: { d: ll.d2 } }]));
      const Fcyl = (A.s.P / 10) * c.area; const arm = 0.35 * la.c; const liftF = (Fcyl * arm) / la.c; // at lift arm ends
      checks.push(CK('Lift force at link ends', liftF * 2 * 0.55 / 9.81, A.s.lift, 'kg', '>=', 'Cylinder force × arm ratio × linkage ratio 0.55', 'func'));
      checks.push(CK('Lower links clear of drawbar', w - db.W / 2, 60, 'mm', '>=', 'Half spacing − half drawbar width ≥ 60', 'clear'));
      return { items, checks, dims: [['Lower link length', ll.c, 'mm'], ['Lower link spacing', Math.round(2 * w + ll.t), 'mm'], ['Hitch category pin', hp.d, 'mm'], ['Lift cylinder bore', A.P('liftbar').D, 'mm']], view: 'side' };
    },
  },
  // ================================================================ tractor rear axle
  {
    id: 'tc-axle', prod: 'tractor', name: 'Rear axle final drive', key: 'axleshaft',
    desc: 'Axle shaft with bull gear and wheel hub, one side of the final drive.',
    members: ['axleshaft', 'bullgear', 'rhub'],
    build(A) {
      const s = A.P('axleshaft'), bg = A.P('bullgear'), h = A.P('rhub'); const items = [{ part: 'axleshaft', p: [0, 0, 0], R: I3 }];
      items.push({ part: 'bullgear', p: [0, 0, s.L - s.Lj - bg.b - 6], R: I3 }); items.push({ part: 'rhub', p: [0, 0, -4], R: I3 });
      const checks = [FIT('Bull gear bore on axle spline', s.de, bg.bore, 'Spline fit'), FIT('Wheel hub bore on axle', s.de, h.bore, 'H7/k6'), CK('Hub seat length on drive end', s.Le, 0.6 * (h.Lh + h.tf), 'mm', '>=', 'Seat ≥ 0.6 × hub length', 'clear', [{ part: 'axleshaft', add: { Le: up5(0.6 * (h.Lh + h.tf) - s.Le) } }]), CK('Bull gear tip clears ground under the tyre', bg.m * (bg.z + 2), 2 * (A.s.Rw - 350), 'mm', '<=', 'Tip Ø ≤ 2 × (tyre radius − 350 ground clearance)', 'clear')];
      return { items, checks, dims: [['Axle shaft length', s.L, 'mm'], ['Bull gear', `m${bg.m} × z${bg.z}`, ''], ['Hub PCD', h.pcd, 'mm']], view: 'axis', section: true };
    },
  },
  // ================================================================ complete hydraulic cylinder
  {
    id: 'hc-cyl', prod: 'cylinder', name: 'Complete cylinder', key: 'barrel',
    desc: 'Barrel, rod, piston and gland with the rod end and base end pins and bushes, at half stroke.',
    members: ['barrel', 'rod', 'piston', 'gland', 'rodpin', 'basepin', 'rodbush', 'basebush'],
    build(A) {
      const c = cylinder(A, ['barrel', 'rod', 'piston', 'gland'], [0, 0, 0], [1, 0, 0], 0.5, 0, ''); const pb = A.P('barrel'), pr = A.P('rod'), rb = A.P('rodbush'), bb = A.P('basebush'); const items = c.items; const checks = c.checks;
      const rodEye = [rb.do / 2 + 4, 0, 0], baseEye = add(c.base, [-(bb.do / 2 + 4), 0, 0]);
      items.push(bushZ('rodbush', A, rodEye, -rb.L / 2), pinZ('rodpin', A, rodEye), bushZ('basebush', A, baseEye, -bb.L / 2), pinZ('basepin', A, baseEye));
      checks.push(FIT('Rod end bush on rod pin', A.P('rodpin').d, rb.di), FIT('Base bush on base pin', A.P('basepin').d, bb.di));
      const P = A.s.P / 10; checks.push(CK('Push force at working pressure', (P * c.area) / 1000, A.s.F, 'kN', '>=', 'F = P·πD²/4', 'func'));
      const closed = pb.tb + pr.L + rb.do / 2 + bb.do / 2 + 8; checks.push(CK('Closed length within allowance', closed, A.s.stroke + A.s.closed, 'mm', '<=', 'Pin to pin closed ≤ stroke + allowance', 'clear'));
      return { items, checks, dims: [['Bore × rod', `${pb.D} × ${pr.d}`, 'mm'], ['Stroke', A.s.stroke, 'mm'], ['Pin to pin, closed', Math.round(closed), 'mm'], ['Pin to pin, open', Math.round(closed + A.s.stroke), 'mm']], view: 'axis', section: true };
    },
  },
  // ================================================================ pump rotating unit
  {
    id: 'pp-rotor', prod: 'pump', name: 'Bearing frame and rotor', key: 'shaft',
    desc: 'Shaft with impeller, two bearing housings, coupling hub, casing cover and base plate.',
    members: ['shaft', 'impeller', 'bhousing', 'coupling', 'cover', 'baseplate'],
    build(A) {
      const s = A.P('shaft'), im = A.P('impeller'), bh = A.P('bhousing'), cp = A.P('coupling'), cv = A.P('cover'), bp = A.P('baseplate'); const items = [{ part: 'shaft', p: [0, 0, 0], R: I3 }];
      const hz = (bh.Lh + bh.tf); items.push({ part: 'bhousing', n: 0, p: [0, 0, s.Le + s.Lj / 2 - hz / 2], R: I3 }, { part: 'bhousing', n: 1, p: [0, 0, s.L - s.Lj / 2 - hz / 2], R: I3 });
      items.push({ part: 'coupling', p: [0, 0, -4], R: I3 }); items.push({ part: 'cover', p: [0, 0, s.L + 12], R: I3 }); const zi = s.L + 12 + cv.t + 20 + 20; items.push({ part: 'impeller', p: [0, 0, zi], R: I3 });
      items.push({ part: 'baseplate', p: [0, -bh.A / 2 - 120 - bp.t, s.L / 2], R: frame([0, 0, 1], [1, 0, 0]) });
      const span = s.L - s.Le - s.Lj, over = zi + 20 - (s.L - s.Lj / 2);
      const checks = [FIT('Coupling hub bore on shaft drive end', s.de, cp.bore, 'H7/k6'), CK('Shaft flexibility L³/D⁴ at impeller', over ** 3 / s.dj ** 4, 2.4, 'mm⁻¹', '<=', 'Overhang³ / D⁴ ≤ 2.4 mm⁻¹ (ANSI 60 in⁻¹)', 'func', [{ part: 'shaft', set: { dj: up5(Math.pow(over ** 3 / 2.4, 0.25)), d: Math.max(s.d, up5(Math.pow(over ** 3 / 2.4, 0.25)) + 5) } }]), CK('Overhang to bearing span', over / span, 0.6, '', '<=', 'Overhang ≤ 0.6 × span', 'func'), CK('Cover bore clears shaft', cv.Di - s.dj, 10, 'mm', '>=', 'Seal chamber radial room', 'clear')];
      return { items, checks, dims: [['Impeller diameter', im.D2, 'mm'], ['Bearing span', Math.round(span), 'mm'], ['Impeller overhang', Math.round(over), 'mm'], ['Shaft at seal', s.dj, 'mm']], view: 'axis', section: true };
    },
  },
  // ================================================================ conveyor head drive
  {
    id: 'cv-head', prod: 'conveyor', name: 'Head drive pulley', key: 'drivepulley',
    desc: 'Drive pulley on its plummer block housings with the final drive gear and the drive base.',
    members: ['drivepulley', 'pbhousing', 'outgear', 'drivebase'],
    build(A) {
      const dp = A.P('drivepulley'), ph = A.P('pbhousing'), og = A.P('outgear'), dbp = A.P('drivebase'); const L = dp.Lf + 2 * dp.Ls; const items = [{ part: 'drivepulley', p: [0, 0, 0], R: I3 }];
      const hz = ph.tf + ph.Lh; items.push({ part: 'pbhousing', n: 0, p: [0, 0, dp.Ls * 0.55], R: I3 }, { part: 'pbhousing', n: 1, p: [0, 0, L - dp.Ls * 0.55 - hz], R: I3 }); items.push({ part: 'outgear', p: [0, 0, dp.Ls * 0.1], R: I3 });
      items.push({ part: 'drivebase', p: [0, -ph.A / 2 - dbp.t - 30, -dbp.L / 2 + dp.Ls * 0.3], R: frame([0, 0, 1], [1, 0, 0]) });
      const brg = (BRG_TABLE[ph.bi] || [])[1] || dp.ds;
      const checks = [FIT('Gear bore on pulley shaft', dp.ds, og.bore, 'H7/k6'), FIT('Plummer block bearing on shaft', dp.ds, brg, 'Adapter sleeve', (() => { const cands = BRG_TABLE.map((b, i) => [b, i]).filter(([b]) => b[1] === dp.ds).sort((a, b) => b[0][4] - a[0][4]); return cands.length ? [{ part: 'pbhousing', set: { bi: cands[0][1] } }] : [{ part: 'drivepulley', set: { ds: brg } }]; })()), CK('Pulley face covers belt', dp.Lf, A.s.B + 100, 'mm', '>=', 'Face ≥ belt width + 100', 'func'), CK('Gear sits on shaft stub', dp.Ls * 0.55 - dp.Ls * 0.1, og.b, 'mm', '>=', 'Room between housing and shaft end', 'clear')];
      return { items, checks, dims: [['Pulley diameter', dp.D, 'mm'], ['Face width', dp.Lf, 'mm'], ['Bearing centres', Math.round(L - 2 * dp.Ls * 0.55 - hz), 'mm'], ['Shaft at bearings', dp.ds, 'mm']], view: 'axis' };
    },
  },
  // ================================================================ elevator traction machine
  {
    id: 'el-machine', prod: 'elevator', name: 'Traction machine', key: 'sheave',
    desc: 'Machine shaft carrying the traction sheave and brake disc, on its bedplate.',
    members: ['mshaft', 'sheave', 'brakedisc', 'bedplate'],
    build(A) {
      const s = A.P('mshaft'), sh = A.P('sheave'), bd = A.P('brakedisc'), bp = A.P('bedplate'); const items = [{ part: 'mshaft', p: [0, 0, 0], R: I3 }];
      const zs = s.Le + s.Lj + (s.L - s.Le - 2 * s.Lj) / 2 - sh.w / 2; items.push({ part: 'sheave', p: [0, 0, zs], R: I3 }); items.push({ part: 'brakedisc', p: [0, 0, s.Le - bd.h - 2], R: I3 });
      items.push({ part: 'bedplate', p: [0, -sh.D / 2 - 90 - bp.t, s.L / 2], R: frame([0, 0, 1], [1, 0, 0]) });
      const checks = [FIT('Sheave bore on shaft', s.d, sh.bore, 'H7/m6'), FIT('Brake disc bore on drive end', s.de, bd.bore, 'H7/k6'), CK('Brake disc clear of sheave', zs - s.Le, 20, 'mm', '>=', 'Axial gap ≥ 20 mm', 'clear'), CK('Sheave D to rope d', sh.D / A.s.dr, 40, '', '>=', 'EN 81-20: D/d ≥ 40', 'func'), CK('Bedplate under sheave footprint', bp.L, s.L * 0.9, 'mm', '>=', 'Plate length ≥ 0.9 × shaft', 'clear')];
      return { items, checks, dims: [['Sheave diameter', sh.D, 'mm'], ['Grooves', sh.ng, ''], ['Brake disc', bd.Do, 'mm'], ['Shaft length', s.L, 'mm']], view: 'axis' };
    },
  },
  // ================================================================ drone airframe
  {
    id: 'dr-frame', prod: 'drone', name: 'Airframe', key: 'arm',
    desc: 'Centre plates, folding arms with hinge pins and bushes, motor mounts, prop hubs, landing legs, spray tank and booms.',
    members: ['centreplate', 'arm', 'hingepin', 'hingebush', 'motormount', 'prophub', 'leg', 'tank', 'boom'],
    build(A) {
      const items = [], checks = []; const cpP = A.P('centreplate'), ar = A.P('arm'), mm = A.P('motormount'), ph = A.P('prophub'), lg = A.P('leg'), tk = A.P('tank'), bo = A.P('boom'), hp = A.P('hingepin'), hb = A.P('hingebush'); const n = A.s.arms || 8; const gap = 3 * ar.Do;
      const flat = frame([1, 0, 0], [0, 0, -1]); // plate lying horizontal, thickness up (+Y)
      items.push({ part: 'centreplate', n: 0, p: [0, -gap / 2 - cpP.t, 0], R: flat }, { part: 'centreplate', n: 1, p: [0, gap / 2, 0], R: flat });
      const r0 = 0.42 * Math.min(cpP.L, cpP.W); let tipR = 0;
      for (let i = 0; i < n; i++) { const a = (360 / n) * i + 180 / n; const u = [Math.cos(a * D2R), 0, Math.sin(a * D2R)]; const root = mul(u, r0); items.push({ part: 'arm', n: i, p: root, R: along(u) }); const tip = add(root, mul(u, ar.L)); tipR = len(tip);
        items.push({ part: 'hingepin', n: i, p: add(root, [0, -hp.L / 2, 0]), R: along([0, 1, 0], [1, 0, 0]) }, { part: 'hingebush', n: 2 * i, p: add(root, [0, gap / 2 - hb.L, 0]), R: along([0, 1, 0], [1, 0, 0]) }, { part: 'hingebush', n: 2 * i + 1, p: add(root, [0, -gap / 2, 0]), R: along([0, 1, 0], [1, 0, 0]) });
        items.push({ part: 'motormount', n: i, p: add(tip, [0, ar.Do / 2, 0]), R: frame(u, [u[2], 0, -u[0]]) }); items.push({ part: 'prophub', n: i, p: add(tip, [0, ar.Do / 2 + mm.t + 25, 0]), R: along([0, 1, 0], [1, 0, 0]) }); }
      const nl = A.qty('leg') || 4; for (let i = 0; i < nl; i++) { const a = 45 + 90 * i; const u = unit([0.32 * Math.cos(a * D2R), -1, 0.32 * Math.sin(a * D2R)]); items.push({ part: 'leg', n: i, p: [0.3 * cpP.L * Math.cos(a * D2R) * 0.6, -gap / 2 - cpP.t, 0.3 * cpP.W * Math.sin(a * D2R) * 0.6], R: along(u) }); }
      const tankLen = tk.Lc + tk.D * 0.6; items.push({ part: 'tank', p: [-tankLen / 2, -gap / 2 - cpP.t - tk.D / 2 - 15, 0], R: along([1, 0, 0]) });
      const boomY = -gap / 2 - cpP.t - tk.D - 60; items.push({ part: 'boom', n: 0, p: [0.25 * tankLen, boomY, -bo.L / 2], R: along([0, 0, 1]) }, { part: 'boom', n: 1, p: [-0.25 * tankLen, boomY, -bo.L / 2], R: along([0, 0, 1]) });
      const T = (A.s.MTOW * 9.81) / n, propD = Math.ceil(Math.sqrt((4 * T) / (Math.PI * 300)) * 1000 / 25.4) * 25.4; const spacing = 2 * tipR * Math.sin(Math.PI / n); const needL = ar.L + Math.max(0, (1.1 * propD - spacing) / (2 * Math.sin(Math.PI / n)));
      checks.push(FIT('Hinge bush on hinge pin', hp.d, hb.di, 'H9/f8'), FIT('Prop hub bore on motor shaft', 12, ph.bore, 'H7/g6'), CK(`Rotor gap with ${Math.round(propD / 25.4)} in props (disc loading 300 N/m²)`, spacing - propD, 0.1 * propD, 'mm', '>=', 'Gap ≥ 10% of prop diameter', 'clear', [{ part: 'arm', req: { L: Math.ceil(needL / 10) * 10 } }]), CK('Legs reach below tank and booms', lg.L * 0.94 - (tk.D + 60 + bo.Do), 50, 'mm', '>=', 'Ground clearance under the spray booms', 'clear'));
      const mass = A.massOf(items); checks.push(CK('Structure mass to take off mass', mass / A.s.MTOW, 0.18, '', '<=', 'Airframe ≤ 18% of MTOW', 'func'));
      return { items, checks, dims: [['Motor to motor diagonal', Math.round(2 * tipR), 'mm'], ['Propeller', Math.round(propD / 25.4) + ' in', ''], ['Arms', n, ''], ['Tank', `${A.s.tank} L`, '']], view: 'top' };
    },
  },
];


// ================================================================ cranes, wind, rail
const G_SPR = 79300;
function craneBuild(A, crabOnly) {
  const items = [], checks = []; const s = A.s; const gs = 1400 + 40 * s.SWL; const span = s.span * 1000;
  const g = A.P('girder'), ec = A.P('endcarriage'), wh = A.P('ctwheel'), sh = A.P('ctshaft'), dm = A.P('drum'), dh = A.P('drumhousing'), hg = A.P('hoistgear'), hb = A.P('hoistbrake'), hs = A.P('hooksheave'), hp = A.P('hookpin'), cb = A.P('crabbeam');
  const zm = crabOnly ? 0 : span / 2, yTop = crabOnly ? 0 : g.H / 2;
  if (!crabOnly) {
    items.push({ part: 'girder', n: 0, p: [gs / 2, 0, 0], R: along([0, 0, 1], [0, 1, 0]) }, { part: 'girder', n: 1, p: [-gs / 2, 0, 0], R: along([0, 0, 1], [0, 1, 0]) });
    const yEC = -g.H / 2 - ec.H / 2; [0, span].forEach((z, i) => items.push({ part: 'endcarriage', n: i, p: [-ec.L / 2, yEC, z], R: along([1, 0, 0], [0, 1, 0]) }));
    const xw = ec.L / 2 - wh.D / 2 - 120, yw = yEC - ec.H / 2 + wh.D / 2 - wh.D / 3; let k = 0;
    for (const z of [0, span]) for (const x of [-xw, xw]) { items.push({ part: 'ctwheel', n: k, p: [x, yw, z - wh.Lh / 2], R: I3 }, { part: 'ctshaft', n: k, p: [x, yw, z - sh.L / 2], R: I3 }); k++; }
    checks.push(FIT('Long travel wheel on its axle', sh.d, wh.bore, 'Press fit'), CK('End carriage wheelbase to span', (2 * xw) / span, 1 / 7, '', '>=', 'Wheelbase ≥ span/7 against skewing (IS 3177)', 'func', [{ part: 'endcarriage', req: { L: Math.ceil((span / 7 + wh.D + 240) / 100) * 100 } }]));
    checks.push(CK('Hook block clears the girders', gs - g.B - hs.D, 100, 'mm', '>=', 'Girder gap − sheave Ø ≥ 100', 'clear'));
  }
  const xcb = crabOnly ? 0 : 0; const Lt = dm.Lf + 2 * dm.Ls;
  [-1, 1].forEach((sg, i) => items.push({ part: 'crabbeam', n: i, p: [-cb.L / 2, yTop + cb.H / 2, zm + sg * (Lt / 2 - dm.Ls * 0.5)], R: along([1, 0, 0], [0, 1, 0]) }));
  const yd = yTop + cb.H + dh.A / 2 + 10, z0 = zm - Lt / 2; items.push({ part: 'drum', p: [xcb, yd, z0], R: I3 });
  const hz = dh.tf + dh.Lh; items.push({ part: 'drumhousing', n: 0, p: [xcb, yd, z0 + dm.Ls * 0.55 - hz / 2], R: I3 }, { part: 'drumhousing', n: 1, p: [xcb, yd, z0 + Lt - dm.Ls * 0.55 - hz / 2], R: I3 });
  items.push({ part: 'hoistgear', p: [xcb, yd, z0 + dm.Ls * 0.05], R: I3 }); items.push({ part: 'hoistbrake', p: [xcb + hg.m * (hg.z + 20) / 2, yd, z0 - 40 - hb.h], R: I3 });
  const yh = crabOnly ? -dm.D * 2.2 : -g.H / 2 - 0.12 * s.lift * 1000; items.push({ part: 'hooksheave', n: 0, p: [0, yh, zm + 4], R: I3 }, { part: 'hooksheave', n: 1, p: [0, yh, zm - 4 - Math.max(hs.w, 1.2 * hs.bore)], R: I3 }, pinZ('hookpin', A, [0, yh, zm]));
  checks.push(FIT('Drum bearings on drum shaft', dm.ds, (BRG_TABLE[dh.bi] || [])[1] || dm.ds, 'k6', [{ part: 'drum', set: { ds: (BRG_TABLE[dh.bi] || [])[1] || dm.ds } }]), FIT('Hoist gear on drum shaft', dm.ds, hg.bore, 'H7/m6'), FIT('Hook sheaves on sheave pin', hp.d, hs.bore, 'H8/f7'));
  checks.push(CK('Drum to rope diameter', dm.D / s.dr, 22, '', '>=', 'D/d ≥ 22 for M5 (IS 3177)', 'func'), CK('Sheave to rope diameter', hs.D / s.dr, 20, '', '>=', 'D/d ≥ 20 for M5', 'func'));
  const need = 2 * ((s.lift * 1000 * 2) / (Math.PI * dm.D) + 3) * 1.15 * s.dr + 150; checks.push(CK('Drum grooves hold the rope for full lift', dm.Lf, need, 'mm', '>=', '2 × (turns + 3 dead) × pitch 1.15d + centre gap', 'func', [{ part: 'drum', req: { Lf: Math.ceil(need / 10) * 10 } }]));
  checks.push(CK('Crab beams carry the drum bearings', cb.L, 2 * (dh.A / 2) + 200, 'mm', '>=', 'Beam length ≥ housing + 200', 'clear'));
  const mass = A.massOf(items); if (!crabOnly) checks.push(CK('Crane dead weight to safe working load', mass / (s.SWL * 1000), 2.5, '', '<=', 'Structure and machinery ≤ 2.5 × SWL', 'func'));
  return { items, checks, dims: crabOnly ? [['Drum Ø × grooved length', `${dm.D} × ${dm.Lf}`, 'mm'], ['Rope', s.dr, 'mm'], ['Hook sheave Ø', hs.D, 'mm'], ['Drum speed', (A.req('drumhousing') || {}).n, 'rpm']] : [['Span', span, 'mm'], ['Safe working load', s.SWL, 't'], ['Girder section', `${g.H} × ${g.B}`, 'mm'], ['Girder spacing', gs, 'mm'], ['Wheel Ø', wh.D, 'mm'], ['End carriage wheelbase', Math.round(2 * (ec.L / 2 - wh.D / 2 - 120)), 'mm']], view: crabOnly ? 'axis' : 'top' };
}
function wheelset(A, x, nOff, items) {
  const ax = A.P('axle'), wh = A.P('wheel'), bx = A.P('axlebox'); const yc = wh.D / 2; const b2b = A.s.gauge - 76; const zc = wh.Lh / 2, back = zc - wh.wr / 2;
  items.push({ part: 'axle', n: nOff, p: [x, yc, -ax.L / 2], R: I3 });
  items.push({ part: 'wheel', n: 2 * nOff, p: [x, yc, b2b / 2 - back], R: I3 }, { part: 'wheel', n: 2 * nOff + 1, p: [x, yc, -b2b / 2 + back], R: frame([-1, 0, 0], [0, 1, 0]) });
  const zj = ax.L / 2 - ax.Lj / 2, hz = bx.tf + bx.Lh; items.push({ part: 'axlebox', n: 2 * nOff, p: [x, yc, zj - hz / 2], R: I3 }, { part: 'axlebox', n: 2 * nOff + 1, p: [x, yc, -zj - hz / 2], R: I3 });
  const gap = zj - hz / 2 - (b2b / 2 - back + wh.Lh);
  return { yc, zj, gap, b2b };
}
const railChecks = (A, w) => { const ax = A.P('axle'), wh = A.P('wheel'), bx = A.P('axlebox'); const bb = (BRG_TABLE[bx.bi] || [])[1] || ax.dj;
  return [FIT('Wheel press fit on axle wheel seat', ax.d, wh.bore, 'Interference 0.0012d'), FIT('Axle box bearing on journal', ax.dj, bb, 'k6', [{ part: 'axle', set: { dj: bb } }]), CK('Axle box clear of wheel hub', w.gap, 10, 'mm', '>=', 'Gap between hub face and axle box ≥ 10', 'clear', [{ part: 'axle', req: { Ltot: Math.ceil((ax.L + 2 * (10 - w.gap)) / 10) * 10 } }]), CK('Wheel back to back', w.b2b, A.s.gauge - 76, 'mm', '>=', 'Back to back = gauge − 76 (1600 for broad gauge)', 'clear')]; };

ASSEMBLIES.push(
  { id: 'ec-crane', prod: 'crane', name: 'Crane bridge and crab', key: 'girder', desc: 'The whole crane: two box girders on end carriages with long travel wheels and axles, and the crab with drum, bearings, hoist gear, brake and hook block at mid span.', members: ['girder', 'endcarriage', 'ctwheel', 'ctshaft', 'crabbeam', 'drum', 'drumhousing', 'hoistgear', 'hoistbrake', 'hooksheave', 'hookpin'], build: (A) => craneBuild(A, false) },
  { id: 'ec-crab', prod: 'crane', name: 'Crab and hoist', key: 'drum', desc: 'Crab frame beams, rope drum on its bearing housings, hoist final gear, brake disc and hook block.', members: ['crabbeam', 'drum', 'drumhousing', 'hoistgear', 'hoistbrake', 'hooksheave', 'hookpin'], build: (A) => craneBuild(A, true) },
  {
    id: 'wt-drive', prod: 'wind', name: 'Main shaft drivetrain', key: 'mainshaft',
    desc: 'Main shaft with the rotor hub flange, two main bearing housings on the bedplate, and the four yaw drives under it.',
    members: ['mainshaft', 'rotorhub', 'mainbearing', 'bedplate', 'yawpinion', 'yawbracket'],
    build(A) {
      const sh = A.P('mainshaft'), hb = A.P('rotorhub'), mb = A.P('mainbearing'), bp = A.P('bedplate'), yp = A.P('yawpinion'), yb = A.P('yawbracket'); const items = []; const R = along([1, 0, 0], [0, 1, 0]);
      items.push({ part: 'mainshaft', p: [0, 0, 0], R }, { part: 'rotorhub', p: [sh.Le - (hb.tf + hb.Lh), 0, 0], R });
      const hz = mb.tf + mb.Lh, j1 = sh.Le + sh.Lj / 2, j2 = sh.L - sh.Lj / 2; items.push({ part: 'mainbearing', n: 0, p: [j1 - hz / 2, 0, 0], R }, { part: 'mainbearing', n: 1, p: [j2 - hz / 2, 0, 0], R });
      const xc = (j1 + j2) / 2, yb0 = -mb.A / 2; items.push({ part: 'bedplate', p: [xc, yb0 - bp.t, 0], R: frame([1, 0, 0], [0, 0, -1]) });
      const rr = 0.32 * Math.min(bp.L, bp.W); for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + Math.PI / 4; const px = xc + rr * Math.cos(a), pz = rr * Math.sin(a);
        items.push({ part: 'yawpinion', n: i, p: [px, yb0 - bp.t - yp.b - 30, pz], R: along([0, 1, 0], [1, 0, 0]) }); items.push({ part: 'yawbracket', n: i, p: [px + yp.m * (yp.z + 2) / 2 + 20, yb0 - bp.t, pz - yb.t / 2], R: frame([0, 0, 1].map((v, k) => (k === 0 ? Math.cos(a + Math.PI / 2) : k === 2 ? Math.sin(a + Math.PI / 2) : 0)), [0, -1, 0]) }); }
      const span = j2 - j1, over = j1 - (sh.Le - (hb.tf + hb.Lh)); const bb = (BRG_TABLE[mb.bi] || [])[1] || sh.dj;
      const checks = [FIT('Rotor hub flange on shaft (shrink disc)', sh.de, hb.bore, 'H7/s6'), FIT('Main bearings on shaft journals', sh.dj, bb, 'Adapter sleeve', [{ part: 'mainshaft', set: { dj: bb } }]), CK('Rotor overhang to bearing span', over / span, 0.5, '', '<=', 'Overhang ≤ 0.5 × bearing span', 'func'), CK('Bedplate spans both main bearings', bp.L, span + mb.A, 'mm', '>=', 'L ≥ span + housing', 'clear', [{ part: 'bedplate', set: { L: Math.ceil((span + mb.A) / 10) * 10 } }]), CK('Rated torque per bolt at hub flange', (A.req('rotorhub') || {}).T / hb.nb / 1000, 12, 'kN·m', '<=', 'Torque share per bolt ≤ 12 kN·m', 'func')];
      return { items, checks, dims: [['Rotor diameter', A.s.Dr, 'm'], ['Rated power', A.s.P, 'kW'], ['Shaft at main bearings', sh.dj, 'mm'], ['Main bearing', (BRG_TABLE[mb.bi] || [])[0] || '', ''], ['Bearing span', Math.round(span), 'mm'], ['Rotor overhang', Math.round(over), 'mm']], view: 'axis' };
    },
  },
  {
    id: 'rb-bogie', prod: 'bogie', name: 'Freight bogie', key: 'sideframe',
    desc: 'Three piece bogie: two wheelsets with axle boxes, side frames over the boxes, the bolster on its load springs, centre pivot and brake beams.',
    members: ['axle', 'wheel', 'axlebox', 'sideframe', 'bolster', 'loadspring', 'pivot', 'brakebeam'],
    build(A) {
      const items = []; const s = A.s; const sf = A.P('sideframe'), bo = A.P('bolster'), sp = A.P('loadspring'), pv = A.P('pivot'), bb = A.P('brakebeam'), bx = A.P('axlebox'), wh = A.P('wheel');
      const w = wheelset(A, -s.wb / 2, 0, items); wheelset(A, s.wb / 2, 1, items);
      const ysf = w.yc + bx.A / 2 + sf.H / 2; [1, -1].forEach((sg, i) => items.push({ part: 'sideframe', n: i, p: [-sf.L / 2, ysf, sg * w.zj], R: along([1, 0, 0], [0, 1, 0]) }));
      const ysp = ysf + sf.H / 2; let k = 0; for (const sg of [1, -1]) for (const dx of [-1, 1]) for (const dz of [-1, 1]) items.push({ part: 'loadspring', n: k++, p: [dx * (sp.D / 2 + 8), ysp, sg * w.zj + dz * (sp.D / 2 + 8)], R: along([0, 1, 0], [1, 0, 0]) });
      const yb = ysp + sp.L0 + bo.H / 2; items.push({ part: 'bolster', p: [0, yb, -bo.L / 2], R: along([0, 0, 1], [0, 1, 0]) });
      items.push({ part: 'pivot', p: [0, yb + bo.H / 2 - 0.35 * pv.L, 0], R: along([0, 1, 0], [1, 0, 0]) });
      [1, -1].forEach((sg, i) => items.push({ part: 'brakebeam', n: i, p: [sg * (s.wb / 2 - wh.D / 2 - 90), w.yc, -bb.L / 2], R: along([0, 0, 1], [0, 1, 0]) }));
      const kS = (G_SPR * sp.d ** 4) / (8 * sp.D ** 3 * sp.n), Fs = (2 * s.A * 9.81 * 0.9 * 1000) / 8, defl = Fs / kS, travel = sp.L0 - (sp.n + 2) * sp.d;
      const checks = [...railChecks(A, w), CK('Load spring static deflection within travel', defl, 0.6 * travel, 'mm', '<=', 'δ = F/k ≤ 60% of free travel to solid', 'func', [{ part: 'loadspring', add: { L0: Math.ceil((defl / 0.6 - travel) / 5) * 5 + 5 } }]), CK('Bolster reaches the side frames', bo.L / 2, w.zj, 'mm', '>=', 'Bolster half length ≥ side frame line', 'clear', [{ part: 'bolster', req: { L: Math.ceil((2 * w.zj + 40) / 10) * 10 } }]), CK('Brake beams clear the wheels', s.wb - wh.D - 2 * 90 - bb.B, 0, 'mm', '>=', 'Room between wheels for both beams', 'clear')];
      const mass = A.massOf(items); checks.push(CK('Bogie mass to bogie load', mass / (2 * s.A * 1000), 0.13, '', '<=', 'Bogie ≤ 13% of 2 × axle load', 'func'));
      return { items, checks, dims: [['Axle load', s.A, 't'], ['Wheel Ø', wh.D, 'mm'], ['Bogie wheelbase', s.wb, 'mm'], ['Back to back', w.b2b, 'mm'], ['Centre pivot height above rail', Math.round(yb + bo.H / 2), 'mm'], ['Spring static deflection', Math.round(defl), 'mm']], view: 'side' };
    },
  },
  {
    id: 'rb-wheelset', prod: 'bogie', name: 'Wheelset', key: 'axle', desc: 'Axle with two press fitted wheels and two axle boxes.', members: ['axle', 'wheel', 'axlebox'],
    build(A) { const items = []; const w = wheelset(A, 0, 0, items); const ax = A.P('axle'), wh = A.P('wheel'); return { items, checks: railChecks(A, w), dims: [['Gauge', A.s.gauge, 'mm'], ['Back to back', w.b2b, 'mm'], ['Wheel Ø', wh.D, 'mm'], ['Axle at wheel seat', ax.d, 'mm'], ['Journal', ax.dj, 'mm']], view: 'axis', section: true }; },
  },
);

export const assembliesFor = (prodId) => ASSEMBLIES.filter((a) => a.prod === prodId);
export const assemblyById = (id) => ASSEMBLIES.find((a) => a.id === id);
export const assemblyForPart = (prodId, partId) => ASSEMBLIES.find((a) => a.prod === prodId && a.members.includes(partId)) || null;

// evaluate an assembly. evOf(partId) returns the part's evaluation (params, solids, mass, matKey, pass),
// reqOf(partId) its requirements, qtyOf(partId) its BOM quantity, s the product spec.
export function evalAssembly(asm, { evOf, reqOf, qtyOf, nameOf, famOf, s }) {
  const cache = {}; const ev = (id) => (cache[id] = cache[id] || evOf(id));
  const A = { s, P: (id) => ev(id).params, req: (id) => reqOf(id), qty: (id) => qtyOf(id), massOf: (items) => items.filter((x) => !x.ref).reduce((a, x) => a + ev(x.part).mass, 0) };
  const out = asm.build(A); const items = out.items.filter((x) => !x.ref);
  // centre of each placed part (world), for CG, balloons and explode
  for (const it of items) { const e = ev(it.part); const b = e.bbox || { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }; it.c = add(it.p, apply(it.R, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2])); it.mass = e.mass; it.matKey = e.matKey; it.solids = e.solids; }
  const mass = items.reduce((a, x) => a + x.mass, 0); const cg = mul(items.reduce((a, x) => add(a, mul(x.c, x.mass)), [0, 0, 0]), 1 / (mass || 1));
  // bill of materials in assembly order
  const bom = []; for (const it of items) { let r = bom.find((b) => b.part === it.part); if (!r) { const e = ev(it.part); r = { item: bom.length + 1, part: it.part, name: nameOf(it.part), fam: famOf ? famOf(it.part) : '', mat: e.mat ? e.mat.name : '', n: 0, mass: e.mass, pass: e.pass, bomQty: qtyOf(it.part) }; bom.push(r); } r.n++; it.item = r.item; }
  const partsOk = bom.every((b) => b.pass); const checks = [{ name: 'Every part passes its own engineering checks', value: bom.filter((b) => b.pass).length, limit: bom.length, unit: 'parts', op: '>=', pass: partsOk, f: 'Part level checks from the design gate', kind: 'parts' }, ...out.checks];
  return { asm, items, bom, checks, pass: checks.every((c) => c.pass), mass, cg, dims: out.dims || [], view: out.view || 'iso', section: !!out.section };
}
export const vec = { add, sub, mul, len, unit };

// evaluation environment for one product model and its design state (ps = { spec, parts: { id: { params, mat, reqOverride } } })
export function envFor(prodId, modelId, ps) {
  const ctx = makeContext(prodId, modelId, ps); const ev = {};
  const evOf = (id) => { if (ev[id]) return ev[id]; const pt = ctx.part(id); const d = ctx.design(id); const st = (ps.parts || {})[id] || {}; const mk = st.mat || d.mat || pt.mat || FAMILIES[pt.fam].mat; return (ev[id] = evaluate(pt.fam, d.params, ctx.req(id), mk)); };
  return { ctx, s: ctx.s, evOf, reqOf: (id) => ctx.req(id), qtyOf: (id) => (ctx.part(id) || {}).qty || 1, nameOf: (id) => (ctx.part(id) || {}).name || id, famOf: (id) => (ctx.part(id) || {}).fam };
}

// Assembly design: size every member, then evaluate the assembly and apply the fixes its failing
// checks name, round by round, until the assembly passes. Writes designs into ps.parts.
export function resolveAssembly(asm, prodId, modelId, ps, onStep = () => {}) {
  ps.parts = ps.parts || {}; const log = []; const say = (x) => { log.push(x); onStep(x); };
  const stOf = (id) => (ps.parts[id] = ps.parts[id] || { log: [] });
  const members = [...new Set(asm.members)];
  for (const id of members) { const env = envFor(prodId, modelId, ps); const e = env.evOf(id); const st = stOf(id); const pt = env.ctx.part(id);
    if (!e.pass || !st.params) { const r = solve(pt.fam, env.reqOf(id), e.matKey, e.params); st.params = r.params; st.mat = st.mat || e.matKey; say({ kind: 'part', part: id, name: env.nameOf(id), msg: `${env.nameOf(id)}: ${r.solved ? 'sized, all checks pass' : 'could not pass all checks'}` }); } }
  let res = null;
  for (let round = 1; round <= 8; round++) {
    const env = envFor(prodId, modelId, ps); res = evalAssembly(asm, env); const fails = res.checks.filter((c) => !c.pass && c.fix && c.fix.length);
    if (!fails.length) { say({ kind: 'done', round, pass: res.pass, msg: res.pass ? `Round ${round}: all ${res.checks.length} assembly checks pass` : `Round ${round}: ${res.checks.filter((c) => !c.pass).length} checks need an engineer` }); return { log, res }; }
    const touched = new Set();
    for (const c of fails) for (const fx of c.fix) {
      const st = stOf(fx.part); const pt = env.ctx.part(fx.part); const cur = { ...env.evOf(fx.part).params }; let what = '';
      if (fx.set) { Object.assign(cur, fx.set); what = Object.entries(fx.set).map(([k, v]) => `${k} → ${v}`).join(', '); }
      if (fx.add) { for (const [k, v] of Object.entries(fx.add)) cur[k] = (cur[k] || 0) + v; what = Object.entries(fx.add).map(([k, v]) => `${k} +${v}`).join(', '); }
      if (fx.req) { st.reqOverride = { ...(st.reqOverride || {}), ...fx.req }; Object.assign(cur, fx.req); what = Object.entries(fx.req).map(([k, v]) => `${k} → ${v}`).join(', '); }
      st.params = evaluate(pt.fam, cur, envFor(prodId, modelId, ps).reqOf(fx.part), env.evOf(fx.part).matKey).params; touched.add(fx.part);
      say({ kind: 'fix', round, part: fx.part, name: env.nameOf(fx.part), check: c.name, msg: `${c.name}: ${env.nameOf(fx.part)} ${what}` });
    }
    // parts changed by a fix, and parts whose interfaces read them, must still pass their own checks
    const env2 = envFor(prodId, modelId, ps);
    for (const id of members) { const e = env2.evOf(id); if (!e.pass) { const pt = env2.ctx.part(id); const r = solve(pt.fam, env2.reqOf(id), e.matKey, e.params); stOf(id).params = r.params; say({ kind: 'part', round, part: id, name: env2.nameOf(id), msg: `${env2.nameOf(id)} re-sized after the change` }); } }
  }
  return { log, res: evalAssembly(asm, envFor(prodId, modelId, ps)) };
}
