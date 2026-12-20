// 3D viewer: turns the part solids into meshes. Section cut, edges, STL export, snapshot.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ccw, cw, stlBinary } from './core/geom.js';

export const LOOK = {
  steel: { color: 0x9aa2aa, metalness: 0.75, roughness: 0.34 }, chrome: { color: 0xdfe3e7, metalness: 1, roughness: 0.12 },
  cast: { color: 0x6d7175, metalness: 0.45, roughness: 0.72 }, bronze: { color: 0xb38b52, metalness: 0.8, roughness: 0.32 },
  alu: { color: 0xc8cdd2, metalness: 0.6, roughness: 0.3 }, carbon: { color: 0x26282c, metalness: 0.25, roughness: 0.38 },
  poly: { color: 0xefede6, metalness: 0, roughness: 0.85 }, nylon: { color: 0x2d2d2d, metalness: 0, roughness: 0.6 },
  dark: { color: 0x4a4e53, metalness: 0.55, roughness: 0.5 }, spring: { color: 0x34373b, metalness: 0.5, roughness: 0.45 },
};
export const lookFor = (k) => ({ CK45: 'chrome', GG25: 'cast', SG500: 'cast', CF8M: 'cast', CASTMN: 'dark', BRONZE: 'bronze', AL6061: 'alu', AL7075: 'alu', CFRP: 'carbon', HDPE: 'poly', PA66: 'nylon', HARDOX: 'dark', B30: 'dark', SPRING: 'spring', CRCA: 'steel' }[k] || 'steel');

class Helix extends THREE.Curve { constructor(s) { super(); this.s = s; } getPoint(t, v = new THREE.Vector3()) { const s = this.s, N = s.n + 2, R = s.D / 2; const a = t * N * 2 * Math.PI; return v.set(R * Math.cos(a), R * Math.sin(a), s.d / 2 + t * (s.L0 - s.d)); } }

export function geometriesFor(solids) {
  const geos = [];
  for (const s of solids) {
    let g = null;
    if (s.t === 'lathe') { const pts = s.pts.map(([r, z]) => new THREE.Vector2(Math.max(0, r), z)); pts.push(pts[0].clone()); g = new THREE.LatheGeometry(pts, 96); g.rotateX(Math.PI / 2); }
    if (s.t === 'ext') { const sh = new THREE.Shape(ccw(s.outer).map(([x, y]) => new THREE.Vector2(x, y))); for (const h of s.holes) sh.holes.push(new THREE.Path(cw(h).map(([x, y]) => new THREE.Vector2(x, y)))); g = new THREE.ExtrudeGeometry(sh, { depth: s.d, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, s.z0); if (s.rot) g.rotateZ(s.rot); }
    if (s.t === 'spring') { g = new THREE.TubeGeometry(new Helix(s), Math.round((s.n + 2) * 48), s.d / 2, 16, false); }
    if (g) { g.computeVertexNormals(); geos.push({ g, s }); }
  }
  return geos;
}

export class Viewer {
  constructor(el) {
    this.el = el; this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.r.localClippingEnabled = true;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05; el.appendChild(this.r.domElement);
    this.scene = new THREE.Scene(); this.scene.background = null;
    this.cam = new THREE.PerspectiveCamera(32, 1, 1, 1e6);
    this.scene.add(new THREE.HemisphereLight(0xfff8ea, 0x3a352b, 1.7));
    const d1 = new THREE.DirectionalLight(0xffffff, 2.2); d1.position.set(1, 1.4, 1.2); this.scene.add(d1);
    const d2 = new THREE.DirectionalLight(0xc9a84c, 1.2); d2.position.set(-1.2, 0.4, -0.8); this.scene.add(d2);
    this.ctl = new OrbitControls(this.cam, this.r.domElement); this.ctl.enableDamping = false; this.ctl.addEventListener('change', () => this.render());
    this.group = new THREE.Group(); this.scene.add(this.group); this.section = false; this.edges = true;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize();
  }
  resize() { const w = this.el.clientWidth || 400, h = this.el.clientHeight || 300; this.r.setSize(w, h, false); this.r.domElement.style.width = '100%'; this.r.domElement.style.height = '100%'; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.render(); }
  clear() { for (const c of [...this.group.children]) { this.group.remove(c); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } }
  setPart(solids, matKey, keepView) {
    this.clear(); this.asm = null; this.parts = null; this.solids = solids; this.matKey = matKey; const look = LOOK[lookFor(matKey)];
    const plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0); this.plane = plane;
    for (const { g } of geometriesFor(solids)) {
      const m = new THREE.MeshStandardMaterial({ ...look, side: THREE.FrontSide, clippingPlanes: this.section ? [plane] : [] });
      const back = new THREE.MeshBasicMaterial({ color: 0xc9a84c, side: THREE.BackSide, clippingPlanes: this.section ? [plane] : [] });
      const mesh = new THREE.Mesh(g, m); this.group.add(mesh);
      if (this.section) this.group.add(new THREE.Mesh(g, back));
      if (this.edges) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), new THREE.LineBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.45, clippingPlanes: this.section ? [plane] : [] })); this.group.add(e); }
    }
    this.group.rotation.set(0, 0, 0); this.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.group); const sz = box.getSize(new THREE.Vector3());
    if (sz.z > Math.max(sz.x, sz.y) * 1.2) this.group.rotation.y = Math.PI / 2; else this.group.rotation.x = -Math.PI / 2;
    this.group.updateMatrixWorld(true);
    const n = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.group.quaternion); plane.normal.copy(n); plane.constant = 0;
    const b2 = new THREE.Box3().setFromObject(this.group); const c = b2.getCenter(new THREE.Vector3()); const rad = b2.getBoundingSphere(new THREE.Sphere()).radius || 100;
    if (!keepView || !this.fitted) { this.ctl.target.copy(c); const dir = new THREE.Vector3(1.0, 0.75, 1.25).normalize(); this.cam.position.copy(c).addScaledVector(dir, rad / Math.sin((this.cam.fov * Math.PI) / 360) * 1.08); this.cam.near = rad / 100; this.cam.far = rad * 100; this.cam.updateProjectionMatrix(); this.fitted = true; }
    this.ctl.update(); this.render();
  }
  setSection(on) { this.section = on; if (this.asm) this.setAssembly(this.asm, { ...this.asmOpt, keepView: true }); else if (this.solids) this.setPart(this.solids, this.matKey, true); }
  // assembly: items placed by p + R·local; opts { highlight: partId, explode: 0..1, keepView, onPick(partId) }
  setAssembly(res, opts = {}) {
    this.clear(); this.asm = res; this.asmOpt = opts; this.solids = null; const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); this.plane = plane; const clip = this.section ? [plane] : [];
    const box = new THREE.Box3(); for (const it of res.items) box.expandByPoint(new THREE.Vector3(...it.c)); const ctr = box.getCenter(new THREE.Vector3()); const size = box.getSize(new THREE.Vector3()).length() || 1000; this.asmCenter = ctr; this.asmSize = size;
    this.parts = [];
    for (const it of res.items) {
      const g = new THREE.Group(); const hl = opts.highlight && it.part === opts.highlight; const look = LOOK[lookFor(it.matKey)];
      for (const { g: geo } of geometriesFor(it.solids)) {
        const m = new THREE.MeshStandardMaterial({ ...look, color: hl ? 0xc9a84c : look.color, emissive: hl ? 0x3a2c08 : 0x000000, side: THREE.FrontSide, clippingPlanes: clip });
        const mesh = new THREE.Mesh(geo, m); mesh.userData.part = it.part; g.add(mesh);
        if (this.section) g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hl ? 0x8a6a1c : 0xc9a84c, side: THREE.BackSide, clippingPlanes: clip })));
        if (this.edges && res.items.length < 120) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.35, clippingPlanes: clip })));
      }
      const [ex, ey, ez] = it.R; const M = new THREE.Matrix4().set(ex[0], ey[0], ez[0], it.p[0], ex[1], ey[1], ez[1], it.p[1], ex[2], ey[2], ez[2], it.p[2], 0, 0, 0, 1);
      g.matrixAutoUpdate = false; g.matrix.copy(M); g.userData = { base: M.clone(), it }; this.group.add(g); this.parts.push(g);
    }
    this.group.rotation.set(0, 0, 0); this.group.updateMatrixWorld(true); this.setExplode(opts.explode || 0, true);
    if (!opts.keepView || !this.fitted) this.fitAssembly(res.view);
    if (opts.onPick && !this._pick) { this._pick = true; const ray = new THREE.Raycaster(); let down = null;
      this.r.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
      this.r.domElement.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || !this.asm) return; const b = this.r.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.cam); const hit = ray.intersectObjects(this.group.children, true).find((h) => h.object.userData.part); if (hit && this.asmOpt.onPick) this.asmOpt.onPick(hit.object.userData.part); }); }
    this.ctl.update(); this.render();
  }
  setExplode(k, quiet) {
    this.explode = k; if (!this.parts) return; const ctr = this.asmCenter;
    for (const g of this.parts) { const it = g.userData.it; const d = new THREE.Vector3(...it.c).sub(ctr); const n = d.length() > 1e-3 ? d.normalize() : new THREE.Vector3(0, 1, 0); const off = n.multiplyScalar(k * this.asmSize * 0.35); g.matrix.copy(g.userData.base).premultiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)); }
    this.group.updateMatrixWorld(true); if (!quiet) this.render();
  }
  fitAssembly(view) {
    const b = new THREE.Box3().setFromObject(this.group); const c = b.getCenter(new THREE.Vector3()); const rad = b.getBoundingSphere(new THREE.Sphere()).radius || 100;
    const dir = (view === 'side' ? new THREE.Vector3(0.35, 0.22, 1) : view === 'top' ? new THREE.Vector3(0.75, 0.95, 0.9) : new THREE.Vector3(0.9, 0.6, 1.2)).normalize();
    this.ctl.target.copy(c); this.cam.position.copy(c).addScaledVector(dir, (rad / Math.sin((this.cam.fov * Math.PI) / 360)) * 0.98); this.cam.near = rad / 100; this.cam.far = rad * 100; this.cam.updateProjectionMatrix(); this.fitted = true; this.ctl.update(); this.render();
  }
  // screen positions of each BOM item (first instance), 0..1 in the canvas, for balloons
  balloons() { if (!this.parts) return []; const seen = new Set(), out = []; for (const g of this.parts) { const it = g.userData.it; if (seen.has(it.item)) continue; seen.add(it.item); const v = new THREE.Vector3(...it.c).applyMatrix4(new THREE.Matrix4().copy(g.matrix).multiply(new THREE.Matrix4().copy(g.userData.base).invert())).project(this.cam); out.push({ item: it.item, x: (v.x + 1) / 2, y: (1 - v.y) / 2 }); } return out; }
  // transformed triangles of the whole assembly for STL and STEP
  assemblyMeshes() { const out = []; if (!this.parts) return out; for (const g of this.parts) { const it = g.userData.it; for (const { g: geo } of geometriesFor(it.solids)) { const ng = (geo.index ? geo.toNonIndexed() : geo).clone(); ng.applyMatrix4(g.userData.base); const a = ng.attributes.position.array; const tris = []; for (let i = 0; i < a.length; i += 9) tris.push([[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]]); out.push({ tris, name: `${it.part.toUpperCase()}_${(it.n || 0) + 1}` }); } } return out; }
  render() { this.r.render(this.scene, this.cam); }
  snapshot() {
    this.render(); const src = this.r.domElement; const c = document.createElement('canvas'); c.width = 680; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    const k = Math.min(c.width / src.width, c.height / src.height); const w = src.width * k, h = src.height * k; g.drawImage(src, (c.width - w) / 2, (c.height - h) / 2, w, h); return c.toDataURL('image/jpeg', 0.88);
  }
  snapshotAsm(W = 1360, H = 1000) { // white JPEG plus balloon anchor points mapped into it (0..1)
    this.render(); const src = this.r.domElement; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const k = Math.min(W / src.width, H / src.height); const w = src.width * k, h = src.height * k, ox = (W - w) / 2, oy = (H - h) / 2; g.drawImage(src, ox, oy, w, h);
    return { url: c.toDataURL('image/jpeg', 0.9), aspect: W / H, pts: this.balloons().map((b) => ({ item: b.item, x: (ox + b.x * w) / W, y: (oy + b.y * h) / H })) };
  }
  stl(name) { const tris = []; for (const { g } of geometriesFor(this.solids || [])) { const ng = g.index ? g.toNonIndexed() : g; const a = ng.attributes.position.array; for (let i = 0; i < a.length; i += 9) tris.push([[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]]); } return stlBinary(tris, name); }
  dispose() { this.ro.disconnect(); this.clear(); this.r.dispose(); this.el.innerHTML = ''; }
}
