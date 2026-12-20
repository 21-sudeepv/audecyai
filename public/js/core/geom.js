// Geometry kernel. Every part is a list of solids sharing one axis (Z).
//  lathe:  closed profile [[r,z],...] revolved about Z
//  ext:    planar shape {outer:[[x,y]], holes:[[[x,y]]]} extruded along Z from z0 by d, optionally rotated about Z
//  spring: helical coil (D mean, d wire, n active, L0 free length)
// The same data feeds the 3D viewer, the 2D drawing, mass and the STL export.
export const PI = Math.PI;

export const lathe = (pts, tag) => ({ t: 'lathe', pts, tag });
export const ext = (outer, holes, z0, d, rot = 0, tag) => ({ t: 'ext', outer, holes: holes || [], z0, d, rot, tag });

export function circle(cx, cy, r, seg = 56) {
  const p = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * 2 * PI; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p;
}
export function rect(cx, cy, w, h, c = 0) { // c = corner chamfer
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  if (!c) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
}
export function roundRect(cx, cy, w, h, r, seg = 8) {
  r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01); const p = [];
  const cs = [[cx + w / 2 - r, cy - h / 2 + r, -PI / 2], [cx + w / 2 - r, cy + h / 2 - r, 0], [cx - w / 2 + r, cy + h / 2 - r, PI / 2], [cx - w / 2 + r, cy - h / 2 + r, PI]];
  for (const [x, y, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * PI / 2; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return p;
}
export function hull(points) { // Andrew monotone chain, CCW
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop(); return lo.concat(up);
}
export function area(poly) { let a = 0; for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
export const ccw = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
export const cw = (poly) => (area(poly) > 0 ? poly.slice().reverse() : poly);
export const rotPts = (poly, a) => poly.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);

// Bolt circle of holes
export function boltCircle(n, pcd, d, start = PI / 2) {
  const h = []; for (let i = 0; i < n; i++) { const a = start + (i / n) * 2 * PI; h.push(circle((pcd / 2) * Math.cos(a), (pcd / 2) * Math.sin(a), d / 2, 24)); } return h;
}
// Bore with keyway notch (key width w, depth t above bore)
export function keyBore(dia, w, t, seg = 56) {
  const r = dia / 2, a = Math.asin(Math.min(0.99, w / 2 / r)); const p = [];
  for (let i = 0; i <= seg; i++) { const ang = PI / 2 + a + (i / seg) * (2 * PI - 2 * a); p.push([r * Math.cos(ang), r * Math.sin(ang)]); }
  p.push([w / 2, r * Math.cos(a)]); p.push([w / 2, r + t]); p.push([-w / 2, r + t]); p.push([-w / 2, r * Math.cos(a)]);
  // reorder so it is a simple loop: arc from (PI/2+a) to (PI/2-a+2PI) then notch
  return p;
}

// Stepped turned profile. steps: [{d, L}] outer diameters along Z, bore: through bore dia (0 = solid), ch: end chamfer
export function stepped(steps, bore = 0, ch = 1) {
  const pts = []; let z = 0; const rb = bore / 2;
  const first = steps[0].d / 2;
  pts.push([rb, 0]); pts.push([first - ch, 0]); pts.push([first, ch]);
  for (let i = 0; i < steps.length; i++) {
    const r = steps[i].d / 2; const z1 = z + steps[i].L;
    if (i > 0) pts.push([r, z]);
    const last = i === steps.length - 1;
    pts.push([r, last ? z1 - ch : z1]);
    if (last) pts.push([r - ch, z1]);
    z = z1;
  }
  pts.push([rb, z]);
  return { pts: dedupe(pts), L: z };
}
function dedupe(p) { const o = []; for (const q of p) { const l = o[o.length - 1]; if (!l || Math.abs(l[0] - q[0]) > 1e-6 || Math.abs(l[1] - q[1]) > 1e-6) o.push(q); } return o; }

// Involute spur gear outline (CCW). m module, z teeth, x no shift
export function gearOutline(m, z, pa = 20) {
  const phi = (pa * PI) / 180, rp = (m * z) / 2, rb = rp * Math.cos(phi), ra = rp + m, rf = Math.max(rp - 1.25 * m, rb * 0.92);
  const inv = (a) => Math.tan(a) - a; const pts = [];
  const tth = PI / z; // half pitch angle on pitch circle = tooth half thickness angle *2
  const halfT = tth / 2 + inv(phi); // half tooth angle at base, measured from tooth centre
  const steps = 7; const angTip = Math.acos(rb / ra);
  const r0 = Math.max(rb, rf + 0.01);
  const flank = [];
  for (let s = 0; s <= steps; s++) {
    const r = r0 + (ra - r0) * (s / steps); const a = Math.acos(Math.min(1, rb / r));
    flank.push([r, halfT - inv(a)]);
  }
  const a0 = flank[0][1];
  for (let k = 0; k < z; k++) {
    const c = (k / z) * 2 * PI;
    const P = (r, ang) => pts.push([r * Math.cos(ang), r * Math.sin(ang)]);
    P(rf, c - a0 - 0.3 * tth); P(rf, c - a0);
    for (const [r, a] of flank) P(r, c - a);
    for (let s = flank.length - 1; s >= 0; s--) P(flank[s][0], c + flank[s][1]);
    P(rf, c + a0);
    void angTip;
  }
  return ccw(pts);
}

// Mass properties
export function latheVolume(pts) { // mm3, exact for polygon revolved about z
  let v = 0; for (let i = 0; i < pts.length; i++) { const [r1, z1] = pts[i], [r2, z2] = pts[(i + 1) % pts.length]; v += (r1 * r1 + r1 * r2 + r2 * r2) * (z2 - z1); }
  return Math.abs((PI / 3) * v);
}
export function solidVolume(s) {
  if (s.t === 'lathe') return latheVolume(s.pts);
  if (s.t === 'ext') return Math.max(0, Math.abs(area(s.outer)) - s.holes.reduce((a, h) => a + Math.abs(area(h)), 0)) * s.d;
  if (s.t === 'spring') return (PI * PI / 4) * s.d * s.d * s.D * (s.n + 2);
  return 0;
}
export const volume = (solids) => solids.reduce((a, s) => a + solidVolume(s), 0);

// Bounding box of a part (mm)
export function bbox(solids) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const s of solids) {
    if (s.t === 'lathe') { for (const [r, z] of s.pts) { x0 = Math.min(x0, -r); x1 = Math.max(x1, r); y0 = Math.min(y0, -r); y1 = Math.max(y1, r); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
    else if (s.t === 'ext') { for (const [x, y] of rotPts(s.outer, s.rot)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } z0 = Math.min(z0, s.z0); z1 = Math.max(z1, s.z0 + s.d); }
    else if (s.t === 'spring') { const R = s.D / 2 + s.d / 2; x0 = Math.min(x0, -R); x1 = Math.max(x1, R); y0 = Math.min(y0, -R); y1 = Math.max(y1, R); z0 = Math.min(z0, 0); z1 = Math.max(z1, s.L0); }
  }
  return { x0, x1, y0, y1, z0, z1, dx: x1 - x0, dy: y1 - y0, dz: z1 - z0 };
}

// Intervals where a polygon crosses the line x = 0 (returns sorted y pairs)
export function crossX0(poly) {
  const ys = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    if ((x1 <= 0 && x2 > 0) || (x2 <= 0 && x1 > 0)) ys.push(y1 + ((0 - x1) * (y2 - y1)) / (x2 - x1));
  }
  ys.sort((a, b) => a - b); const out = []; for (let i = 0; i + 1 < ys.length; i += 2) out.push([ys[i], ys[i + 1]]); return out;
}
export function subtractIntervals(a, b) { // a minus b
  let res = a.slice();
  for (const [b0, b1] of b) {
    const n = []; for (const [a0, a1] of res) { if (b1 <= a0 || b0 >= a1) n.push([a0, a1]); else { if (b0 > a0) n.push([a0, b0]); if (b1 < a1) n.push([b1, a1]); } } res = n;
  }
  return res.filter(([p, q]) => q - p > 1e-6);
}

// Binary STL from triangles [[x,y,z]*3]
export function stlBinary(tris, name = 'part') {
  const buf = new ArrayBuffer(84 + tris.length * 50); const dv = new DataView(buf);
  const hdr = ('Audecy NPI Studio ' + name).slice(0, 79); for (let i = 0; i < hdr.length; i++) dv.setUint8(i, hdr.charCodeAt(i));
  dv.setUint32(80, tris.length, true); let o = 84;
  for (const t of tris) {
    const [a, b, c] = t; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true); o += 12;
    for (const v of t) { dv.setFloat32(o, v[0], true); dv.setFloat32(o + 4, v[1], true); dv.setFloat32(o + 8, v[2], true); o += 12; }
    o += 2;
  }
  return buf;
}
