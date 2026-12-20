// A3 engineering drawing from the same solids as the 3D model.
// First angle projection, section A-A through the part axis, end or plan view,
// automatic dimensions with fits, notes and an Audecy title block.
import { crossX0, subtractIntervals, rotPts, area } from './geom.js';

const SCALES = [5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01];
const scaleLabel = (s) => (s >= 1 ? `${s}:1` : `1:${Math.round(1 / s)}`);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

function latheRange(pts, z) { // min and max radius of the profile at height z
  const rs = [];
  for (let i = 0; i < pts.length; i++) { const [r1, z1] = pts[i], [r2, z2] = pts[(i + 1) % pts.length]; if ((z1 <= z && z2 > z) || (z2 <= z && z1 > z)) rs.push(r1 + ((z - z1) * (r2 - r1)) / (z2 - z1)); }
  return rs.length ? [Math.min(...rs), Math.max(...rs)] : null;
}

export function makeDrawing(o) {
  // o: {solids, params, fits, notes, title, pn, rev, matName, ht, mass, product, sub, drawnBy, approvedBy, date, released, logo, snapshot}
  const S = o.solids; const prims = { A: [], B: [] }; // model space primitives for DXF
  // ---- extents
  let zmin = 1e9, zmax = -1e9, ymin = 1e9, ymax = -1e9, xmin = 1e9, xmax = -1e9;
  for (const s of S) {
    if (s.t === 'lathe') for (const [r, z] of s.pts) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); ymax = Math.max(ymax, r); ymin = Math.min(ymin, -r); xmax = Math.max(xmax, r); xmin = Math.min(xmin, -r); }
    if (s.t === 'ext') { for (const [x, y] of rotPts(s.outer, s.rot)) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); } zmin = Math.min(zmin, s.z0); zmax = Math.max(zmax, s.z0 + s.d); }
    if (s.t === 'spring') { const R = s.D / 2 + s.d / 2; zmin = Math.min(zmin, 0); zmax = Math.max(zmax, s.L0); ymin = Math.min(ymin, -R); ymax = Math.max(ymax, R); xmin = Math.min(xmin, -R); xmax = Math.max(xmax, R); }
  }
  const dz = zmax - zmin, dx = xmax - xmin, dy = ymax - ymin;
  const plateLike = dz < 0.4 * Math.max(dx, dy) && S.some((s) => s.t === 'ext');
  // view sizes in model units: A is (z by y), B is (x by y)
  const wA = dz, wB = dx, h = dy;
  const avW = 300, avH = 168;
  let sc = SCALES[SCALES.length - 1]; for (const s of SCALES) { if ((wA + wB) * s <= avW && h * s <= avH) { sc = s; break; } }
  // layout: main view left, second view right (first angle: view from left placed on right)
  const mainIsA = !plateLike; const W1 = (mainIsA ? wA : wB) * sc, W2 = (mainIsA ? wB : wA) * sc, H = h * sc;
  const gap = 40; const totalW = W1 + gap + W2; const x0 = 30 + Math.max(0, (340 - totalW) / 2); const cy = 26 + 100;
  const view = { A: { ox: 0, oy: cy, u0: zmin }, B: { ox: 0, oy: cy, u0: xmin } };
  if (mainIsA) { view.A.ox = x0; view.B.ox = x0 + W1 + gap; } else { view.B.ox = x0; view.A.ox = x0 + W1 + gap; }
  const yc = (ymax + ymin) / 2; const P = (v, u, w) => [view[v].ox + (u - view[v].u0) * sc, view[v].oy - (w - yc) * sc];
  const out = []; const thick = 'stroke="#111" stroke-width="0.5" fill="none"', thin = 'stroke="#111" stroke-width="0.18" fill="none"', ctr = 'stroke="#111" stroke-width="0.18" fill="none" stroke-dasharray="6 1.2 1 1.2"';
  const poly = (v, pts, attr) => { out.push(`<polygon points="${pts.map(([u, w]) => P(v, u, w).map((q) => q.toFixed(2)).join(',')).join(' ')}" ${attr}/>`); prims[v].push({ t: 'poly', pts }); };
  const line = (v, a, b, attr) => { const [x1, y1] = P(v, a[0], a[1]), [x2, y2] = P(v, b[0], b[1]); out.push(`<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" ${attr}/>`); if (!/dasharray/.test(attr)) prims[v].push({ t: 'line', a, b }); };
  const circ = (v, cx, cyy, r, attr) => { const [x, y] = P(v, cx, cyy); out.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * sc).toFixed(2)}" ${attr}/>`); if (!/dasharray/.test(attr)) prims[v].push({ t: 'circle', c: [cx, cyy], r }); };
  const hatchFill = 'fill="url(#hatch)" stroke="#111" stroke-width="0.5"';

  // ---- VIEW A: section A-A through the axis (u = z, w = y)
  let anyAxis = false;
  for (const s of S) {
    if (s.t === 'lathe') { anyAxis = true; poly('A', s.pts.map(([r, z]) => [z, r]), hatchFill); poly('A', s.pts.map(([r, z]) => [z, -r]), hatchFill); }
    if (s.t === 'ext') {
      const outer = rotPts(s.outer, s.rot), holes = s.holes.map((hh) => rotPts(hh, s.rot));
      const ys = outer.map((q) => q[1]); const yl = Math.min(...ys), yh = Math.max(...ys);
      const solid = subtractIntervals(crossX0(outer), holes.flatMap((hh) => crossX0(hh)));
      if (s.tag !== 'blade') poly('A', [[s.z0, yl], [s.z0 + s.d, yl], [s.z0 + s.d, yh], [s.z0, yh]], thick);
      for (const [a, b] of solid) poly('A', [[s.z0, a], [s.z0 + s.d, a], [s.z0 + s.d, b], [s.z0, b]], hatchFill);
      for (const hh of holes) { const hx = hh.map((q) => q[0]), hy = hh.map((q) => q[1]); const cx = (Math.max(...hx) + Math.min(...hx)) / 2, cyh = (Math.max(...hy) + Math.min(...hy)) / 2; if (Math.abs(cx) > 0.5 && hh.length > 16) line('A', [s.z0 - 2 / sc, cyh], [s.z0 + s.d + 2 / sc, cyh], ctr); }
    }
    if (s.t === 'spring') {
      anyAxis = true; const nt = s.n + 2, pitch = (s.L0 - 2 * s.d) / (s.n + 1), R = s.D / 2;
      for (let i = 0; i < nt; i++) { const z = Math.min(s.L0 - s.d / 2, s.d / 2 + i * pitch); const z2 = Math.min(s.L0 - s.d / 2, z + pitch / 2); circ('A', z, R, s.d / 2, hatchFill); circ('A', z2, -R, s.d / 2, hatchFill); if (i < nt - 1) { line('A', [z, R + s.d / 2], [z2, -R + s.d / 2], thin); line('A', [z, R - s.d / 2], [z2, -R - s.d / 2], thin); } }
      line('A', [0, -R - s.d / 2], [0, R + s.d / 2], thick); line('A', [s.L0, -R - s.d / 2], [s.L0, R + s.d / 2], thick);
    }
  }
  if (anyAxis) line('A', [zmin - 4 / sc, 0], [zmax + 4 / sc, 0], ctr);

  // ---- VIEW B: end or plan view (u = x, w = y)
  const radii = new Set(); let hasExt = false;
  for (const s of S) {
    if (s.t === 'lathe') for (const [r] of s.pts) if (r > 0.3) radii.add(+r.toFixed(2));
    if (s.t === 'ext') { hasExt = true; if (s.tag === 'end') continue; poly('B', rotPts(s.outer, s.rot), thick); for (const hh of s.holes) poly('B', rotPts(hh, s.rot), thick); }
    if (s.t === 'spring') { circ('B', 0, 0, s.D / 2 + s.d / 2, thick); circ('B', 0, 0, s.D / 2 - s.d / 2, thick); }
  }
  const rl = [...radii].sort((a, b) => b - a); const keep = []; for (const r of rl) if (!keep.some((k) => Math.abs(k - r) * sc < 0.6)) keep.push(r);
  for (const r of keep.slice(0, 14)) circ('B', 0, 0, r, thick);
  if (anyAxis || o.params.pcd) { const R = Math.max(xmax, ymax) + 4 / sc; line('B', [-R, 0], [R, 0], ctr); line('B', [0, -R], [0, R], ctr); }
  if (o.params.pcd) circ('B', 0, 0, o.params.pcd / 2, ctr);

  // ---- dimensions
  const dims = []; const fits = o.fits || {}; const fitOf = (d) => { for (const [k, v] of Object.entries(fits)) if (Math.abs(+k - d) < 0.6) return ' ' + v; return ''; };
  const arrow = (x, y, ang) => { const a = 2.4, b = 0.7; const c = Math.cos(ang), s = Math.sin(ang); return `<polygon points="${x},${y} ${x - a * c + b * s},${y - a * s - b * c} ${x - a * c - b * s},${y - a * s + b * c}" fill="#111"/>`; };
  const txt = (x, y, t, rot = 0, anchor = 'middle', size = 2.6) => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size}" text-anchor="${anchor}" font-family="Arial, Helvetica, sans-serif" ${rot ? `transform="rotate(${rot} ${x.toFixed(2)} ${y.toFixed(2)})"` : ''}>${esc(t)}</text>`;
  function dimH(v, u1, u2, wFeat1, wFeat2, wLine, t) { const [x1, yf1] = P(v, u1, wFeat1), [x2, yf2] = P(v, u2, wFeat2), [, yl] = P(v, 0, wLine) ; const yy = yl; dims.push(`<line x1="${x1}" y1="${yf1 + Math.sign(yy - yf1) * 1}" x2="${x1}" y2="${yy + Math.sign(yy - yf1) * 1.5}" ${thin}/><line x1="${x2}" y1="${yf2 + Math.sign(yy - yf2) * 1}" x2="${x2}" y2="${yy + Math.sign(yy - yf2) * 1.5}" ${thin}/><line x1="${x1}" y1="${yy}" x2="${x2}" y2="${yy}" ${thin}/>${arrow(x1, yy, Math.PI)}${arrow(x2, yy, 0)}${txt((x1 + x2) / 2, yy - 0.9, t)}`); }
  function dimHpaper(v, u1, u2, wFeat, yy, t) { const [x1, yf] = P(v, u1, wFeat), [x2] = P(v, u2, wFeat); const sg = Math.sign(yy - yf) || 1; const short = Math.abs(x2 - x1) < 7; dims.push(`<line x1="${x1}" y1="${yf + sg}" x2="${x1}" y2="${yy + sg * 1.5}" ${thin}/><line x1="${x2}" y1="${yf + sg}" x2="${x2}" y2="${yy + sg * 1.5}" ${thin}/><line x1="${short ? x1 - 5 : x1}" y1="${yy}" x2="${short ? x2 + 5 : x2}" y2="${yy}" ${thin}/>${short ? arrow(x1, yy, 0) + arrow(x2, yy, Math.PI) : arrow(x1, yy, Math.PI) + arrow(x2, yy, 0)}${txt((x1 + x2) / 2, yy - 0.9, t)}`); }
  function dimVpaper(v, u, w1, w2, xx, t) { const [xf, y1] = P(v, u, w1), [, y2] = P(v, u, w2); const sg = Math.sign(xx - xf) || 1; dims.push(`<line x1="${xf + sg}" y1="${y1}" x2="${xx + sg * 1.5}" y2="${y1}" ${thin}/><line x1="${xf + sg}" y1="${y2}" x2="${xx + sg * 1.5}" y2="${y2}" ${thin}/><line x1="${xx}" y1="${y1}" x2="${xx}" y2="${y2}" ${thin}/>${arrow(xx, Math.max(y1, y2), Math.PI / 2)}${arrow(xx, Math.min(y1, y2), -Math.PI / 2)}${txt(xx - 0.9, (y1 + y2) / 2, t, -90)}`); }
  function dimDiaInside(v, u, r, t) { const [x, y1] = P(v, u, r), [, y2] = P(v, u, -r); const tw = t.length * 1.5 + 1; dims.push(`<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" ${thin}/>${arrow(x, y1, -Math.PI / 2)}${arrow(x, y2, Math.PI / 2)}<rect x="${x - 3.3}" y="${(y1 + y2) / 2 - tw / 2}" width="3.6" height="${tw}" fill="#fff"/>${txt(x - 0.8, (y1 + y2) / 2, t, -90)}`); }
  function leader(v, u, w, t, dxp = 10, dyp = -8) { const [x, y] = P(v, u, w); const x2 = x + dxp, y2 = y + dyp; const tl = t.length * 1.45 + 2; dims.push(`<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" ${thin}/><line x1="${x2}" y1="${y2}" x2="${x2 + Math.sign(dxp) * tl}" y2="${y2}" ${thin}/>${arrow(x, y, Math.atan2(y - y2, x - x2))}${txt(x2 + Math.sign(dxp) * 1, y2 - 0.8, t, 0, dxp > 0 ? 'start' : 'end')}`); }

  const [, aTop] = P('A', 0, ymax), [, aBot] = P('A', 0, ymin);
  // overall length in view A
  dimHpaper('A', zmin, zmax, ymin, aBot + 9, n1(dz));
  // lathe contour dims
  const lat = S.filter((s) => s.t === 'lathe');
  if (lat.length) {
    const zs = new Set(); for (const s of lat) for (const [, z] of s.pts) zs.add(+z.toFixed(2)); const zl = [...zs].sort((a, b) => a - b);
    const segs = []; for (let i = 0; i + 1 < zl.length; i++) { const zm = (zl[i] + zl[i + 1]) / 2; let rmax = 0, rmin = 1e9; for (const s of lat) { const rg = latheRange(s.pts, zm); if (rg) { rmax = Math.max(rmax, rg[1]); rmin = Math.min(rmin, rg[0]); } } if (rmax > 0) segs.push({ z0: zl[i], z1: zl[i + 1], rmax, rmin }); }
    const merged = []; for (const sg of segs) { const l = merged[merged.length - 1]; if (l && Math.abs(l.rmax - sg.rmax) < 0.05) { l.z1 = sg.z1; } else merged.push({ ...sg }); }
    const big = merged.filter((m) => (m.z1 - m.z0) * sc >= 3.2 && (m.z1 - m.z0) >= 0.025 * dz);
    const done = new Set(); let k = 0;
    for (const m of big.slice().sort((a, b) => (b.z1 - b.z0) - (a.z1 - a.z0))) { const d = 2 * m.rmax; const key = n1(d); if (done.has(key) || k >= 6) continue; done.add(key); k++; dimDiaInside('A', (m.z0 + m.z1) / 2 + (k % 2 ? 0.12 : -0.12) * (m.z1 - m.z0), m.rmax, 'Ø' + key + fitOf(d)); }
    if (big.length >= 2 && big.length <= 9) { let lev = 0; for (const m of big) { dimHpaper('A', m.z0, m.z1, m.rmax, aTop - 7 - (lev % 2) * 6, n1(m.z1 - m.z0)); lev++; } }
    const bores = merged.filter((m) => m.rmin > 0.6 && (m.z1 - m.z0) * sc > 2); const bd = new Set(); for (const m of bores.sort((a, b) => (b.z1 - b.z0) - (a.z1 - a.z0))) { const key = n1(2 * m.rmin); if (bd.has(key) || bd.size >= 2) continue; bd.add(key); leader('A', (m.z0 + m.z1) / 2, -m.rmin, 'Ø' + key + fitOf(2 * m.rmin), 12, 10 + bd.size * 4); }
  }
  // ext dims: thickness in A, overall and holes in B
  const exs = S.filter((s) => s.t === 'ext' && s.tag !== 'blade' && s.tag !== 'end');
  if (exs.length) {
    const depths = new Set(); let lv = 0; for (const s of exs) { const key = n1(s.d); if (depths.has(key) || s.d === dz) continue; depths.add(key); dimHpaper('A', s.z0, s.z0 + s.d, ymax, aTop - 7 - lv * 6, key); lv++; }
    const [, bBot] = P('B', 0, ymin); const [bRight] = P('B', xmax, 0);
    if (!(lat.length && !plateLike)) { dimHpaper('B', xmin, xmax, ymin, bBot + 9, n1(dx)); dimVpaper('B', xmax, ymin, ymax, bRight + 9, n1(dy)); }
    const groups = {}; for (const s of exs) for (const hh of s.holes) { const hr = rotPts(hh, s.rot); const xs = hr.map((q) => q[0]), ys = hr.map((q) => q[1]); const d = Math.max(...xs) - Math.min(...xs); const key = n1(d); (groups[key] = groups[key] || []).push([(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, d, hh.length > 20]); }
    let gi = 0; for (const [key, hs] of Object.entries(groups).sort((a, b) => +b[0] - +a[0]).slice(0, 4)) { const [cx, cyh, d, round] = hs[0]; if (!round) continue; const t = (hs.length > 1 ? hs.length + ' × ' : '') + 'Ø' + key + fitOf(d) + (o.params.pcd && hs.length > 2 ? ' on PCD ' + n1(o.params.pcd) : ''); leader('B', cx + (d / 2) * 0.7, cyh + (d / 2) * 0.7, t, 12, -10 - gi * 5); gi++; }
    if (o.params.c && groups) { const [, bTop] = P('B', 0, ymax); dimHpaper('B', -o.params.c / 2, o.params.c / 2, 0, bTop - 8, n1(o.params.c)); }
  }
  if (lat.length && !hasExt && keep.length && mainIsA) { const [, bBot] = P('B', 0, -keep[0]); dimHpaper('B', -keep[0], keep[0], -keep[0], bBot + 9, 'Ø' + n1(2 * keep[0]) + fitOf(2 * keep[0])); }

  // ---- sheet furniture
  const T = [];
  const vA = view.A, vB = view.B; const labA = mainIsA ? 'SECTION A-A' : 'SECTION A-A'; const labB = mainIsA ? 'VIEW B' : 'PLAN VIEW';
  T.push(txt(vA.ox + (wA * sc) / 2, cy + (h * sc) / 2 + 22, labA, 0, 'middle', 3.2));
  T.push(txt(vB.ox + (wB * sc) / 2, cy + (h * sc) / 2 + 22, labB, 0, 'middle', 3.2));
  const notes = (o.notes || []).slice(0, 7);
  const nb = [`<text x="26" y="242" font-size="3" font-weight="bold" font-family="Arial">NOTES</text>`];
  const nl = [`Material: ${o.matName}`, `Heat treatment: ${o.ht}`, 'General tolerances ISO 2768 mK unless stated', 'Remove burrs, break sharp edges 0.5 × 45°', ...notes];
  nl.slice(0, 10).forEach((t, i) => nb.push(txt(26, 247 + i * 3.8, `${i + 1}. ${t}`, 0, 'start', 2.4)));
  const tb = []; const X = 232, Y = 232, Wt = 178, Ht = 55;
  tb.push(`<rect x="${X}" y="${Y}" width="${Wt}" height="${Ht}" ${thick}/>`);
  const hl = [11, 22, 33, 44]; for (const yy of hl) tb.push(`<line x1="${X}" y1="${Y + yy}" x2="${X + Wt}" y2="${Y + yy}" ${thin}/>`);
  tb.push(`<line x1="${X + 52}" y1="${Y}" x2="${X + 52}" y2="${Y + Ht}" ${thin}/><line x1="${X + 118}" y1="${Y + 11}" x2="${X + 118}" y2="${Y + Ht}" ${thin}/><line x1="${X + 148}" y1="${Y + 22}" x2="${X + 148}" y2="${Y + Ht}" ${thin}/>`);
  if (o.logo) tb.push(`<image href="${o.logo}" x="${X + 2}" y="${Y + 1.5}" width="8" height="8"/>`);
  tb.push(txt(X + 12, Y + 5, 'AUDECY AI', 0, 'start', 3.2), txt(X + 12, Y + 9, 'TECHNOLOGIES PVT. LTD.', 0, 'start', 1.9));
  tb.push(txt(X + 55, Y + 4, 'TITLE', 0, 'start', 1.7), `<text x="${X + 55}" y="${Y + 9}" font-size="3.6" font-weight="bold" font-family="Arial">${esc(o.title.toUpperCase().slice(0, 44))}</text>`);
  const cell = (cx, cyy, label, val, sz = 2.8) => { tb.push(txt(cx, cyy + 3.6, label, 0, 'start', 1.7)); tb.push(`<text x="${cx}" y="${cyy + 8.8}" font-size="${sz}" font-family="Arial">${esc(val)}</text>`); };
  cell(X + 2, Y + 11, 'PRODUCT', (o.product || '').slice(0, 30), 2.3); cell(X + 55, Y + 11, 'SUB ASSEMBLY', (o.sub || '').slice(0, 34), 2.4); cell(X + 120, Y + 11, 'DRAWING NO.', o.pn || 'TBD', 2.6);
  cell(X + 2, Y + 22, 'MATERIAL', (o.matName || '').slice(0, 28), 2.1); cell(X + 55, Y + 22, 'MASS', (o.mass >= 1 ? o.mass.toFixed(2) : o.mass.toFixed(3)) + ' kg'); cell(X + 120, Y + 22, 'SCALE', scaleLabel(sc)); cell(X + 150, Y + 22, 'REV', o.rev || 'A');
  cell(X + 2, Y + 33, 'DRAWN', o.drawnBy || 'Design agent', 2.4); cell(X + 55, Y + 33, 'CHECKED', o.checkedBy || '', 2.4); cell(X + 120, Y + 33, 'SHEET', 'A3  1 of 1', 2.4); cell(X + 150, Y + 33, 'UNITS', 'mm', 2.4);
  cell(X + 2, Y + 44, 'APPROVED', o.approvedBy || '', 2.4); cell(X + 55, Y + 44, 'DATE', o.date || '', 2.4);
  // first angle symbol
  const sx = X + 128, sy = Y + 49; tb.push(`<circle cx="${sx + 14}" cy="${sy}" r="2.6" ${thin}/><circle cx="${sx + 14}" cy="${sy}" r="1.2" ${thin}/><polygon points="${sx},${sy - 2.6} ${sx + 7},${sy - 1.3} ${sx + 7},${sy + 1.3} ${sx},${sy + 2.6}" ${thin}/>`);
  tb.push(txt(X + 150, Y + 47.5, 'FIRST', 0, 'start', 1.9), txt(X + 150, Y + 51, 'ANGLE', 0, 'start', 1.9));
  const snap = o.snapshot ? `<rect x="338" y="14" width="70" height="52" fill="#fff" stroke="#111" stroke-width="0.18"/><image href="${o.snapshot}" x="339" y="15" width="68" height="50"/>${txt(373, 69, 'ISOMETRIC, NOT TO SCALE', 0, 'middle', 1.8)}` : '';
  const draft = o.released ? '' : `<text x="210" y="150" font-size="16" fill="#C9A84C" fill-opacity="0.13" text-anchor="middle" font-family="Arial" font-weight="bold" transform="rotate(-18 210 150)">DRAFT, ENGINEER TO REVIEW</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" width="420mm" height="297mm" style="background:#fff">
<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="1.8" height="1.8" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.8" stroke="#111" stroke-width="0.16"/></pattern></defs>
<rect x="0" y="0" width="420" height="297" fill="#fff"/>
<rect x="20" y="10" width="390" height="277" stroke="#111" stroke-width="0.7" fill="none"/>
${draft}
${out.join('\n')}
${dims.join('\n')}
${T.join('\n')}
${nb.join('\n')}
${tb.join('\n')}
${snap}
</svg>`;
  return { svg, scale: sc, scaleLabel: scaleLabel(sc), prims, views: view, ext: { dz, dx, dy } };
}

// Minimal DXF (R12) of both views at 1:1, side by side
export function toDXF(dr) {
  const L = ['0', 'SECTION', '2', 'ENTITIES']; const off = { A: [0, 0], B: [dr.ext.dz + 60, 0] };
  const ent = (v, p) => {
    const [ox, oy] = off[v];
    if (p.t === 'line') L.push('0', 'LINE', '8', 'VIEW_' + v, '10', (p.a[0] + ox).toFixed(3), '20', (p.a[1] + oy).toFixed(3), '11', (p.b[0] + ox).toFixed(3), '21', (p.b[1] + oy).toFixed(3));
    if (p.t === 'circle') L.push('0', 'CIRCLE', '8', 'VIEW_' + v, '10', (p.c[0] + ox).toFixed(3), '20', (p.c[1] + oy).toFixed(3), '40', p.r.toFixed(3));
    if (p.t === 'poly') for (let i = 0; i < p.pts.length; i++) { const a = p.pts[i], b = p.pts[(i + 1) % p.pts.length]; L.push('0', 'LINE', '8', 'VIEW_' + v, '10', (a[0] + ox).toFixed(3), '20', (a[1] + oy).toFixed(3), '11', (b[0] + ox).toFixed(3), '21', (b[1] + oy).toFixed(3)); }
  };
  for (const v of ['A', 'B']) for (const p of dr.prims[v]) ent(v, p);
  L.push('0', 'ENDSEC', '0', 'EOF'); return L.join('\n');
}
void area;

// A3 assembly drawing: rendered view with item balloons, parts list, key dimensions, title block.
// o: { title, pn, rev, product, sub, mass, date, drawnBy, checkedBy, approvedBy, released, logo, snap: {url, aspect, pts}, bom: [{item, pn, name, n, mat, mass}], dims: [[label, value, unit]], notes }
export function assemblySheet(o) {
  const thick = 'stroke="#111" stroke-width="0.5" fill="none"', thin = 'stroke="#111" stroke-width="0.18" fill="none"';
  const txt = (x, y, t, anchor = 'start', size = 2.4, bold) => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size}" text-anchor="${anchor}" font-family="Arial, Helvetica, sans-serif"${bold ? ' font-weight="bold"' : ''}>${esc(t)}</text>`;
  const out = [];
  // view area
  const VX = 24, VY = 14, VW = 268, VH = Math.min(214, 268 / (o.snap ? o.snap.aspect : 1.36));
  if (o.snap) { out.push(`<image href="${o.snap.url}" x="${VX}" y="${VY}" width="${VW}" height="${VH}" preserveAspectRatio="xMidYMid meet"/>`);
    const cx = VX + VW / 2, cy = VY + VH / 2; const used = [];
    for (const p of o.snap.pts) { const ax = VX + p.x * VW, ay = VY + p.y * VH; let dx = ax - cx, dy = ay - cy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      let bx = Math.min(VX + VW - 6, Math.max(VX + 6, ax + dx * 22)), by = Math.min(VY + VH - 5, Math.max(VY + 5, ay + dy * 16));
      for (let k = 0; k < 12 && used.some(([ux, uy]) => Math.hypot(ux - bx, uy - by) < 8.5); k++) { by += 8.5 * (dy >= 0 ? 1 : -1); if (by > VY + VH - 5 || by < VY + 5) { by = Math.min(VY + VH - 5, Math.max(VY + 5, by)); bx += 9; } }
      used.push([bx, by]); const ex = bx - (bx - ax) * (4 / Math.hypot(bx - ax, by - ay || 1));
      out.push(`<line x1="${ax.toFixed(2)}" y1="${ay.toFixed(2)}" x2="${(bx + (ax - bx) * 4 / (Math.hypot(bx - ax, by - ay) || 1)).toFixed(2)}" y2="${(by + (ay - by) * 4 / (Math.hypot(bx - ax, by - ay) || 1)).toFixed(2)}" ${thin}/><circle cx="${ax.toFixed(2)}" cy="${ay.toFixed(2)}" r="0.6" fill="#111"/><circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="4" fill="#fff" stroke="#111" stroke-width="0.3"/>${txt(bx, by + 1.1, String(p.item), 'middle', 3.2, true)}`); void ex; }
  }
  out.push(txt(VX + VW / 2, VY + VH + 6, 'ASSEMBLY VIEW, NOT TO SCALE', 'middle', 2.6));
  // parts list (top right), grows downward
  const BX = 298, BW = 112; const cols = [[0, 'ITEM', 9], [9, 'PART NO.', 27], [36, 'DESCRIPTION', 50], [86, 'QTY', 9], [95, 'KG', 17]];
  let y = 14; out.push(`<rect x="${BX}" y="${y}" width="${BW}" height="7" fill="#f3efe4" stroke="#111" stroke-width="0.3"/>`); cols.forEach(([x, l]) => out.push(txt(BX + x + 1.2, y + 4.8, l, 'start', 2, true))); y += 7;
  const rows = o.bom.slice(0, 30); const rh = rows.length > 22 ? 5.2 : 6;
  for (const r of rows) { out.push(`<rect x="${BX}" y="${y}" width="${BW}" height="${rh}" ${thin}/>`); cols.forEach(([x], i) => i && out.push(`<line x1="${BX + x}" y1="${y}" x2="${BX + x}" y2="${y + rh}" ${thin}/>`));
    out.push(txt(BX + 4.5, y + rh - 1.6, String(r.item), 'middle', 2.2), txt(BX + 10, y + rh - 1.6, String(r.pn).slice(0, 15), 'start', 1.9), txt(BX + 37, y + rh - 1.6, String(r.name).slice(0, 30), 'start', 2), txt(BX + 90.5, y + rh - 1.6, String(r.n), 'middle', 2.2), txt(BX + BW - 1.5, y + rh - 1.6, (r.mass * r.n).toFixed(r.mass * r.n < 10 ? 2 : 1), 'end', 2.1)); y += rh; }
  out.push(`<rect x="${BX}" y="${14}" width="${BW}" height="${y - 14}" ${thick}/>`);
  // key dimensions and notes (bottom left)
  const NY = Math.max(VY + VH + 12, 236); out.push(txt(26, NY, 'KEY DIMENSIONS', 'start', 3, true));
  (o.dims || []).slice(0, 7).forEach((d, i) => out.push(txt(26, NY + 5 + i * 3.8, `${d[0]}: ${d[1]}${d[2] ? ' ' + d[2] : ''}`, 'start', 2.4)));
  out.push(txt(120, NY, 'NOTES', 'start', 3, true)); (o.notes || []).slice(0, 7).forEach((t, i) => out.push(txt(120, NY + 5 + i * 3.8, `${i + 1}. ${t}`, 'start', 2.3)));
  // title block (same layout as part drawings)
  const X = 232, Y = 232, Wt = 178, Ht = 55; const tb = [`<rect x="${X}" y="${Y}" width="${Wt}" height="${Ht}" fill="#fff" stroke="#111" stroke-width="0.5"/>`];
  for (const yy of [11, 22, 33, 44]) tb.push(`<line x1="${X}" y1="${Y + yy}" x2="${X + Wt}" y2="${Y + yy}" ${thin}/>`);
  tb.push(`<line x1="${X + 52}" y1="${Y}" x2="${X + 52}" y2="${Y + Ht}" ${thin}/><line x1="${X + 118}" y1="${Y + 11}" x2="${X + 118}" y2="${Y + Ht}" ${thin}/><line x1="${X + 148}" y1="${Y + 22}" x2="${X + 148}" y2="${Y + Ht}" ${thin}/>`);
  if (o.logo) tb.push(`<image href="${o.logo}" x="${X + 2}" y="${Y + 1.5}" width="8" height="8"/>`);
  tb.push(txt(X + 12, Y + 5, 'AUDECY AI', 'start', 3.2), txt(X + 12, Y + 9, 'TECHNOLOGIES PVT. LTD.', 'start', 1.9), txt(X + 55, Y + 4, 'TITLE', 'start', 1.7), txt(X + 55, Y + 9, o.title.toUpperCase().slice(0, 44), 'start', 3.6, true));
  const cell = (cx, cy, l, v, sz = 2.4) => tb.push(txt(cx, cy + 3.6, l, 'start', 1.7), txt(cx, cy + 8.8, String(v || ''), 'start', sz));
  cell(X + 2, Y + 11, 'PRODUCT', (o.product || '').slice(0, 30), 2.3); cell(X + 55, Y + 11, 'TYPE', 'ASSEMBLY DRAWING'); cell(X + 120, Y + 11, 'DRAWING NO.', o.pn, 2.6);
  cell(X + 2, Y + 22, 'PARTS', `${o.bom.length} items, ${o.bom.reduce((a, b) => a + b.n, 0)} pieces`); cell(X + 55, Y + 22, 'MASS', o.mass.toFixed(1) + ' kg'); cell(X + 120, Y + 22, 'SCALE', 'NTS'); cell(X + 150, Y + 22, 'REV', o.rev || 'A');
  cell(X + 2, Y + 33, 'DRAWN', o.drawnBy || 'Assembly agent'); cell(X + 55, Y + 33, 'CHECKED', o.checkedBy || ''); cell(X + 120, Y + 33, 'SHEET', 'A3  1 of 1'); cell(X + 150, Y + 33, 'UNITS', 'mm');
  cell(X + 2, Y + 44, 'APPROVED', o.approvedBy || ''); cell(X + 55, Y + 44, 'DATE', o.date || '');
  const draft = o.released ? '' : `<text x="160" y="130" font-size="16" fill="#C9A84C" fill-opacity="0.13" text-anchor="middle" font-family="Arial" font-weight="bold" transform="rotate(-18 160 130)">DRAFT, ENGINEER TO REVIEW</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" width="420mm" height="297mm" style="background:#fff">\n<rect x="0" y="0" width="420" height="297" fill="#fff"/>\n<rect x="20" y="10" width="390" height="277" stroke="#111" stroke-width="0.7" fill="none"/>\n${draft}\n${out.join('\n')}\n${tb.join('\n')}\n</svg>`;
  return { svg };
}
