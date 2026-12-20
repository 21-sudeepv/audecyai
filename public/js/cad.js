// CAD workspace: the part is modelled feature by feature, the way a design engineer works in Creo.
// Datum planes and csys, a model tree, sketches on datum planes with dimensions, revolve and extrude
// features that build live, hole patterns that cut, regeneration on dimension change, section, display styles,
// mass properties and engineering analysis. Geometry comes from the same solids as the drawing and checks.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ccw, cw, rotPts, area, stlBinary } from './core/geom.js';
import { creoName } from './core/cadexport.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : (+v).toFixed(1));
const ROLE = { hub: ['Flange', 'Hub barrel'], disc: ['Friction ring', 'Hat wall', 'Mounting face'], roller: ['Shaft', 'Shell and end discs'], impeller: ['Back shroud and hub', 'Front shroud', 'Blade'], beam: ['Box section', 'End plate', 'End plate'], shoe: ['Shoe plate', 'Grouser'], tooth: ['Side wall', 'Nose with adapter pocket', 'Side wall'], housing: ['Mounting flange', 'Bearing boss'], flange: ['Flange', 'Spigot'], gear: ['Involute tooth profile'], link: ['Link body'], bracket: ['Bracket plate'], plate: ['Plate'], shaft: ['Stepped shaft'], pin: ['Pin with head and groove'], bush: ['Bush with grease groove'], barrel: ['Tube with welded base'], rod: ['Rod with thread spigot'], piston: ['Piston with seal grooves'], gland: ['Gland with seal grooves'], sheave: ['Sheave with rope grooves'], tube: ['Tube'], tank: ['Shell with dished ends'], spring: ['Coil'] };
const ICON = {
  revolve: '<svg viewBox="0 0 16 16"><path d="M3 13V3M3 3c6 0 9 2 9 5s-3 5-9 5" fill="none" stroke="#b5832a" stroke-width="1.4"/><path d="M11 11l1.5 1.5L14 10" fill="none" stroke="#b5832a" stroke-width="1.2"/></svg>',
  extrude: '<svg viewBox="0 0 16 16"><path d="M3 6h7v7H3z" fill="#e9d9ad" stroke="#b5832a"/><path d="M3 6l3-3h7l-3 3M13 3v7l-3 3" fill="none" stroke="#b5832a"/></svg>',
  hole: '<svg viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" fill="#e9d9ad" stroke="#b5832a"/><circle cx="6" cy="8" r="1.8" fill="#fff" stroke="#b5832a"/><circle cx="10.5" cy="8" r="1.8" fill="#fff" stroke="#b5832a"/></svg>',
  pattern: '<svg viewBox="0 0 16 16"><g fill="#e9d9ad" stroke="#b5832a"><rect x="2" y="2" width="4" height="4"/><rect x="10" y="2" width="4" height="4"/><rect x="2" y="10" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/></g></svg>',
  sweep: '<svg viewBox="0 0 16 16"><path d="M3 13c0-3 10-2 10-5S3 6 3 3" fill="none" stroke="#b5832a" stroke-width="1.6"/></svg>',
  plane: '<svg viewBox="0 0 16 16"><path d="M2 11l4-6h8l-4 6z" fill="#f4e6c0" stroke="#a87b2a"/></svg>',
  csys: '<svg viewBox="0 0 16 16"><path d="M4 12V3M4 12h9M4 12l-2 3" stroke="#a87b2a" fill="none"/></svg>',
  part: '<svg viewBox="0 0 16 16"><path d="M8 2l6 3v6l-6 3-6-3V5z" fill="#e9d9ad" stroke="#8a6a1e"/></svg>',
  insert: '<svg viewBox="0 0 16 16"><path d="M2 8h10M9 5l3 3-3 3" stroke="#2e7d32" stroke-width="1.6" fill="none"/></svg>',
};

class Helix extends THREE.Curve { constructor(s, frac = 1) { super(); this.s = s; this.f = frac; } getPoint(t, v = new THREE.Vector3()) { const s = this.s, N = s.n + 2, R = s.D / 2; const u = t * this.f; const a = u * N * 2 * Math.PI; return v.set(R * Math.cos(a), R * Math.sin(a), s.d / 2 + u * (s.L0 - s.d)); } }
const roundHole = (h) => h.length > 16;
const loopBox = (h) => { const xs = h.map((p) => p[0]), ys = h.map((p) => p[1]); return { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, d: Math.max(...xs) - Math.min(...xs) }; };

// ---------------------------------------------------------------- feature plan
export function planFeatures(solids, famId) {
  const roles = ROLE[famId] || []; const feats = []; const cnt = { Revolve: 0, Extrude: 0, Cut: 0, Hole: 0, Pattern: 0, Sweep: 0 }; let ri = 0;
  const role = () => roles[Math.min(ri++, roles.length - 1)] || '';
  const blades = solids.filter((s) => s.tag === 'blade');
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (s.t === 'lathe') feats.push({ kind: 'revolve', icon: 'revolve', name: `Revolve ${++cnt.Revolve}`, role: role(), plane: 'FRONT', s });
    else if (s.t === 'spring') feats.push({ kind: 'sweep', icon: 'sweep', name: `Helical sweep ${++cnt.Sweep}`, role: role(), plane: 'FRONT', s });
    else if (s.t === 'ext') {
      if (s.tag === 'blade') { if (s === blades[0]) { feats.push({ kind: 'extrude', icon: 'extrude', name: `Extrude ${++cnt.Extrude}`, role: 'Blade', plane: 'TOP', s }); if (blades.length > 1) feats.push({ kind: 'pattern', icon: 'pattern', name: `Pattern ${++cnt.Pattern}`, role: `${blades.length} blades about A_1`, plane: 'TOP', list: blades.slice(1) }); } continue; }
      const oa = Math.abs(area(s.outer)); const big = s.holes.filter((h) => Math.abs(area(h)) > 0.3 * oa); const small = s.holes.filter((h) => Math.abs(area(h)) <= 0.3 * oa);
      const body = { ...s, holes: big }; feats.push({ kind: 'extrude', icon: 'extrude', name: `Extrude ${++cnt.Extrude}`, role: role(), plane: s.z0 > 0.01 ? 'DTM' : 'TOP', s: body, full: s });
      if (small.length) {
        const r = small.filter(roundHole); const sizes = new Set(r.map((h) => n1(loopBox(h).d)));
        const nonRound = small.length - r.length;
        const nm = nonRound ? `Cut ${++cnt.Cut}` : r.length > 1 ? `Pattern ${++cnt.Pattern}` : `Hole ${++cnt.Hole}`;
        const cntBy = {}; r.forEach((h) => { const k = n1(loopBox(h).d); cntBy[k] = (cntBy[k] || 0) + 1; }); const grp = Object.entries(cntBy).sort((a, b2) => b2[1] - a[1]).map(([k, c]) => (c > 1 ? `${c} × Ø${k}` : `Ø${k}`)).join(' + ');
        const desc = nonRound ? (r.length ? grp + ' + keyed bore' : 'Keyed bore') : r.length > 1 ? grp + ' holes' : `Ø${[...sizes][0]} hole`;
        feats.push({ kind: 'cut', icon: nonRound ? 'extrude' : r.length > 1 ? 'pattern' : 'hole', name: nm, role: desc, plane: 'TOP', s, holes: small, bodyFeat: feats[feats.length - 1] });
      }
    }
  }
  return feats;
}

// ---------------------------------------------------------------- geometry builders (part coords, axis Z)
function latheGeo(pts, frac = 1) { const v = pts.map(([r, z]) => new THREE.Vector2(Math.max(0, r), z)); v.push(v[0].clone()); const g = new THREE.LatheGeometry(v, Math.max(3, Math.round(96 * frac)), Math.PI / 2, Math.max(0.0001, frac) * Math.PI * 2); g.rotateX(Math.PI / 2); return g; }
function extGeo(outer, holes, z0, d, rot) { const sh = new THREE.Shape(ccw(outer).map(([x, y]) => new THREE.Vector2(x, y))); for (const h of holes || []) sh.holes.push(new THREE.Path(cw(h).map(([x, y]) => new THREE.Vector2(x, y)))); const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.0001, d), bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, z0); if (rot) g.rotateZ(rot); return g; }
const skPt = (r, z) => new THREE.Vector3(r, 0, z); // revolve sketches on the FRONT datum (XZ plane)

export class CadWorkspace {
  constructor(el, o) {
    this.el = el; this.o = o; this.feats = []; this.built = []; this.labels = []; this.anim = null; this.disp = 'shaded-edges'; this.showDatums = true; this.section = false; this.alive = true;
    el.innerHTML = this.chrome(); this.$ = (s) => el.querySelector(s);
    const vp = this.$('.vp'); this.vp = vp;
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.r.localClippingEnabled = true; this.r.toneMapping = THREE.ACESFilmicToneMapping; vp.prepend(this.r.domElement);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(28, 1, 1, 1e6);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xaab3bd, 1.7)); const d1 = new THREE.DirectionalLight(0xffffff, 2.0); d1.position.set(1, 1.3, 1.4); this.scene.add(d1); const d2 = new THREE.DirectionalLight(0xeef3ff, 0.8); d2.position.set(-1, -0.4, -1); this.scene.add(d2);
    this.ctl = new OrbitControls(this.cam, this.r.domElement); this.ctl.enableDamping = true; this.ctl.dampingFactor = 0.12;
    this.root = new THREE.Group(); this.scene.add(this.root); this.model = new THREE.Group(); this.datums = new THREE.Group(); this.sketch = new THREE.Group(); this.root.add(this.model, this.datums, this.sketch);
    this.plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(vp); this.resize();
    const loop = () => { if (!this.alive) return; this.tick(); this.ctl.update(); this.placeLabels(); this.r.render(this.scene, this.cam); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    el.addEventListener('click', (e) => this.onClick(e)); el.addEventListener('change', (e) => this.onChange(e));
    if (o.messages) for (const [t, k] of o.messages.slice().reverse()) this.msg(t, k, false);
    this.load(o.solids, o.params, true);
  }
  chrome() {
    const o = this.o; const tabs = ['File', 'Model', 'Analysis', 'Annotate', 'Tools', 'View', 'Agent'];
    const btn = (k, label, icon, extra = '') => `<button class="rb" data-c="${k}" ${extra}><span class="ri">${ICON[icon] || ''}</span>${label}</button>`;
    return `<div class="cad">
    <div class="cad-title"><span class="dot3"><i></i><i></i><i></i></span><b>${esc(o.fileName)}</b><span class="mut">(Active)</span><span class="grow"></span><span class="mut">Audecy CAD workspace</span></div>
    <div class="ribbon"><div class="rtabs">${tabs.map((t) => `<span class="${t === 'Model' ? 'on' : ''}">${t}</span>`).join('')}</div>
      <div class="rgroups">
        <div class="rg"><div class="rbs">${btn('regen', 'Regenerate', 'part')}${btn('replay', 'Replay build', 'insert')}</div><div class="rl">Operations</div></div>
        <div class="rg"><div class="rbs">${btn('datum', 'Plane', 'plane')}${btn('datum', 'Csys', 'csys')}</div><div class="rl">Datum</div></div>
        <div class="rg"><div class="rbs">${btn('info', 'Extrude', 'extrude')}${btn('info', 'Revolve', 'revolve')}${btn('info', 'Sweep', 'sweep')}</div><div class="rl">Shapes</div></div>
        <div class="rg"><div class="rbs">${btn('info', 'Hole', 'hole')}${btn('info', 'Pattern', 'pattern')}</div><div class="rl">Engineering</div></div>
        <div class="rg"><div class="rbs">${btn('agent', 'Design agent', 'part', 'style="font-weight:600"')}${btn('autosize', 'Auto size', 'insert')}</div><div class="rl">Audecy agent</div></div>
        <div class="rg"><div class="rbs">${btn('mass', 'Mass properties', 'part')}${btn('checks', 'Engineering checks', 'part')}</div><div class="rl">Analysis</div></div>
        <div class="rg"><div class="rbs"><select class="rsel" data-x="export"><option value="">Export…</option><option value="step">STEP AP214</option><option value="stl">STL</option><option value="creo">Creo build script (CREOSON)</option><option value="family">Creo family table (all models)</option><option value="params">Parameters CSV</option></select></div><div class="rl">Send to Creo</div></div>
      </div></div>
    <div class="cad-main">
      <div class="tree"><div class="th">Model Tree</div><div id="mtree"></div></div>
      <div class="vp"><div class="vtb">
          <button data-c="fit" title="Refit">Fit</button><button data-c="view" data-v="iso">Iso</button><button data-c="view" data-v="front">Front</button><button data-c="view" data-v="top">Top</button><button data-c="view" data-v="right">Right</button><span class="sep"></span>
          <select data-x="disp"><option value="shaded-edges">Shading with edges</option><option value="shaded">Shading</option><option value="wire">Wireframe</option><option value="hidden">No hidden</option></select>
          <button data-c="section">Section</button><button data-c="datums" class="on">Datums</button></div>
        <div class="vlbl" id="vlbl"></div><div class="dash" id="dash"></div>
      </div>
      <div class="side2"><div class="stabs"><span data-t="params" class="on">Parameters</span><span data-t="rel">Relations</span><span data-t="checks">Analysis</span><span data-t="mass">Mass</span></div><div id="sbody"></div></div>
    </div>
    <div class="msgarea" id="msg"></div></div>`;
  }
  resize() { const w = this.vp.clientWidth || 600, h = this.vp.clientHeight || 400; this.r.setSize(w, h, false); this.r.domElement.style.width = '100%'; this.r.domElement.style.height = '100%'; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  msg(t, kind = '', keep = true) { if (keep && this.o.messages) { this.o.messages.unshift([t, kind]); this.o.messages.length = Math.min(this.o.messages.length, 60); } const m = this.$('#msg'); const d = document.createElement('div'); d.className = 'm ' + kind; d.innerHTML = `<i></i>${esc(t)}`; m.prepend(d); while (m.children.length > 40) m.lastChild.remove(); }
  dispose() { this.alive = false; this.ro.disconnect(); this.r.dispose(); this.el.innerHTML = ''; }

  // ---------------------------------------------------------- load and orient
  load(solids, params, animate) {
    this.solids = solids; this.params = params; this.feats = planFeatures(solids, this.o.famId); this.clearModel();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const g = new THREE.Group();
    for (const s of solids) for (const geo of this.finalGeos(s)) { geo.computeBoundingBox(); const b = geo.boundingBox; x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); y0 = Math.min(y0, b.min.y); y1 = Math.max(y1, b.max.y); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); geo.dispose(); }
    void g; this.bb = { x0, x1, y0, y1, z0, z1, dx: x1 - x0, dy: y1 - y0, dz: z1 - z0 };
    this.root.rotation.set(0, 0, 0); if (this.bb.dz > Math.max(this.bb.dx, this.bb.dy) * 1.2) this.root.rotation.y = Math.PI / 2; else this.root.rotation.x = -Math.PI / 2; this.root.updateMatrixWorld(true);
    this.buildDatums(); if (!this.fitted) this.fit('iso'); this.renderTree(); this.renderSide();
    if (animate) this.playBuild(1); else this.buildAll();
  }
  finalGeos(s) { if (s.t === 'lathe') return [latheGeo(s.pts)]; if (s.t === 'ext') return [extGeo(s.outer, s.holes, s.z0, s.d, s.rot)]; if (s.t === 'spring') return [new THREE.TubeGeometry(new Helix(s), Math.round((s.n + 2) * 48), s.d / 2, 14, false)]; return []; }
  clearModel() { for (const grp of [this.model, this.sketch]) for (const c of [...grp.children]) { grp.remove(c); c.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); } this.built = []; this.clearLabels(); }
  fit(view) {
    const R = Math.max(this.bb.dx, this.bb.dy, this.bb.dz) * 0.62 || 100; const c = new THREE.Vector3((this.bb.x0 + this.bb.x1) / 2, (this.bb.y0 + this.bb.y1) / 2, (this.bb.z0 + this.bb.z1) / 2).applyMatrix4(this.root.matrixWorld);
    const dirs = { iso: [1, 0.72, 1.2], front: [0, 0, 1], top: [0, 1, 0.0001], right: [1, 0, 0] }; const d = new THREE.Vector3(...(dirs[view] || dirs.iso)).normalize();
    this.ctl.target.copy(c); this.cam.position.copy(c).addScaledVector(d, (R / Math.sin((this.cam.fov * Math.PI) / 360)) * 1.15); this.cam.near = R / 200; this.cam.far = R * 200; this.cam.updateProjectionMatrix(); this.fitted = true;
  }
  buildDatums() {
    for (const c of [...this.datums.children]) { this.datums.remove(c); c.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); }
    const b = this.bb; const S = Math.max(b.dx, b.dy, b.dz) * 0.62; const mk = (w, h, rotFn, name) => { const g = new THREE.PlaneGeometry(w, h); rotFn(g); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd6b25e, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xb08a35, transparent: true, opacity: 0.65 })); const gr = new THREE.Group(); gr.add(m, e); gr.userData.name = name; return gr; };
    const cz = (b.z0 + b.z1) / 2; const Lz = Math.max(b.dz * 1.25, S);
    const front = mk(S * 2, Lz, (g) => { g.rotateX(Math.PI / 2); g.translate(0, 0, cz); }, 'FRONT'); const top = mk(S * 2, S * 2, (g) => g, 'TOP'); const right = mk(Lz, S * 2, (g) => { g.rotateY(Math.PI / 2); g.translate(0, 0, cz); }, 'RIGHT');
    this.datums.add(front, top, right);
    const ax = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, b.z0 - S * 0.25), new THREE.Vector3(0, 0, b.z1 + S * 0.25)]), new THREE.LineDashedMaterial({ color: 0x8a6a1e, dashSize: S * 0.06, gapSize: S * 0.03 })); ax.computeLineDistances(); this.datums.add(ax);
    const cs = new THREE.AxesHelper(S * 0.25); this.datums.add(cs);
    this.datumLabels = [['FRONT', new THREE.Vector3(S * 0.95, 0, cz + Lz * 0.48)], ['TOP', new THREE.Vector3(S * 0.95, S * 0.95, 0)], ['RIGHT', new THREE.Vector3(0, S * 0.95, cz + Lz * 0.48)], ['A_1', new THREE.Vector3(0, 0, b.z1 + S * 0.25)], ['PRT_CSYS_DEF', new THREE.Vector3(S * 0.27, 0, 0)]];
    this.datums.visible = this.showDatums;
  }

  // ---------------------------------------------------------- materials and display
  mat(sel) { const look = this.o.look || { color: 0xa8b0b8, metalness: 0.6, roughness: 0.38 }; return new THREE.MeshStandardMaterial({ ...look, color: sel ? 0x9fe08f : look.color, side: THREE.DoubleSide, clippingPlanes: this.section ? [this.plane] : [], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: this.disp === 'hidden', opacity: this.disp === 'hidden' ? 0.0 : 1 }); }
  addMesh(geo, featIdx, sel) {
    const grp = new THREE.Group(); grp.userData.feat = featIdx;
    if (this.disp !== 'wire') { const m = new THREE.Mesh(geo, this.mat(sel)); grp.add(m); }
    if (this.disp !== 'shaded') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), new THREE.LineBasicMaterial({ color: sel ? 0x1b7f1b : 0x1d2126, transparent: true, opacity: this.disp === 'wire' || this.disp === 'hidden' ? 0.95 : 0.6, clippingPlanes: this.section ? [this.plane] : [] })); grp.add(e); }
    if (this.section && this.disp !== 'wire') grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xc9a84c, side: THREE.BackSide, clippingPlanes: [this.plane] })));
    this.model.add(grp); return grp;
  }
  buildAll(sel) {
    this.clearModel(); this.root.updateMatrixWorld(true); this.plane.normal.set(-1, 0, 0).applyQuaternion(this.root.quaternion); this.plane.constant = 0;
    this.feats.forEach((f, i) => { if (f.suppressed) return; this.featureGeos(f, 1).forEach((g) => this.addMesh(g, i, sel === i)); });
    this.dropReplaced(); this.renderTree();
  }
  dropReplaced() { // an extrude whose holes were cut by a later feature is replaced by the cut geometry
    for (const g of [...this.model.children]) { const f = this.feats[g.userData.feat]; if (f && f.kind === 'extrude' && this.feats.some((c, j) => c.kind === 'cut' && c.bodyFeat === f && !c.suppressed && this.model.children.some((x) => x.userData.feat === j))) { this.model.remove(g); } }
  }
  featureGeos(f, t) {
    if (f.kind === 'revolve') return [latheGeo(f.s.pts, t)];
    if (f.kind === 'extrude') return [extGeo(f.s.outer, f.s.holes, f.s.z0, f.s.d * t, f.s.rot)];
    if (f.kind === 'cut') return [extGeo(f.s.outer, f.s.holes, f.s.z0, f.s.d, f.s.rot)];
    if (f.kind === 'pattern') return f.list.slice(0, Math.max(1, Math.round(f.list.length * t))).map((s) => extGeo(s.outer, s.holes, s.z0, s.d, s.rot));
    if (f.kind === 'sweep') return [new THREE.TubeGeometry(new Helix(f.s, Math.max(0.02, t)), Math.max(8, Math.round((f.s.n + 2) * 48 * t)), f.s.d / 2, 14, false)];
    return [];
  }

  // ---------------------------------------------------------- sketches
  drawSketch(f, t) {
    for (const c of [...this.sketch.children]) { this.sketch.remove(c); c.geometry && c.geometry.dispose(); }
    this.clearLabels(); const col = 0x1565c0; const loops = [];
    if (f.kind === 'revolve') loops.push(f.s.pts.map(([r, z]) => skPt(r, z)));
    else if (f.kind === 'sweep') { const s = f.s; const R = s.D / 2; loops.push(new Helix(s, 1).getPoints(200)); loops.push([new THREE.Vector3(R - s.d / 2, 0, 0), new THREE.Vector3(R + s.d / 2, 0, 0)]); }
    else { const s = f.kind === 'pattern' ? f.list[0] : f.s; const z = s.z0 + (f.kind === 'cut' ? s.d + 0.01 : 0); const ls = f.kind === 'cut' ? f.holes : [s.outer, ...s.holes]; for (const l of ls) loops.push(rotPts(l, s.rot || 0).map(([x, y]) => new THREE.Vector3(x, y, z))); }
    const total = loops.reduce((a, l) => a + l.length, 0); let budget = Math.ceil(total * t);
    for (const l of loops) { if (budget <= 0) break; const n = Math.min(l.length, budget); budget -= n; const pts = l.slice(0, n); if (n === l.length && f.kind !== 'sweep') pts.push(l[0]); this.sketch.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, linewidth: 2 }))); }
    if (f.kind === 'revolve') { const b = this.bb; const cl = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, b.z0 - 10), new THREE.Vector3(0, 0, b.z1 + 10)]), new THREE.LineDashedMaterial({ color: 0x1565c0, dashSize: 8, gapSize: 4 })); cl.computeLineDistances(); this.sketch.add(cl); }
    if (t > 0.6) this.sketchDims(f);
  }
  sketchDims(f) {
    const L = (text, v) => this.labels.push({ text, v, cls: 'dim' });
    if (f.kind === 'revolve') { const ps = f.s.pts; const rmax = Math.max(...ps.map((p) => p[0])), zmin = Math.min(...ps.map((p) => p[1])), zmax = Math.max(...ps.map((p) => p[1])); const zr = ps.find((p) => p[0] === rmax)[1]; L('Ø' + n1(2 * rmax), skPt(rmax * 1.08, zr)); L(n1(zmax - zmin), skPt(-rmax * 0.15 - 4, (zmin + zmax) / 2)); const inner = ps.filter((p) => p[0] > 0.5).map((p) => p[0]); const rmin = Math.min(...inner); if (rmin < rmax * 0.95) L('Ø' + n1(2 * rmin), skPt(rmin * 0.9, zmin + (zmax - zmin) * 0.15)); }
    else if (f.kind === 'sweep') { L(`Ø${n1(f.s.D)} mean, wire Ø${n1(f.s.d)}`, new THREE.Vector3(f.s.D / 2, 0, f.s.L0 * 0.5)); L(`${f.s.n} active coils, L0 ${n1(f.s.L0)}`, new THREE.Vector3(-f.s.D / 2, 0, f.s.L0 * 0.8)); }
    else { const s = f.kind === 'pattern' ? f.list[0] : f.s; const o = rotPts(s.outer, s.rot || 0); const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]); const z = s.z0 + s.d; L(n1(Math.max(...xs) - Math.min(...xs)), new THREE.Vector3((Math.max(...xs) + Math.min(...xs)) / 2, Math.min(...ys), z)); L(n1(Math.max(...ys) - Math.min(...ys)), new THREE.Vector3(Math.max(...xs), (Math.max(...ys) + Math.min(...ys)) / 2, z)); if (f.kind === 'cut') { const hb = loopBox(f.holes[0]); L(f.role, new THREE.Vector3(hb.cx + hb.d / 2, hb.cy + hb.d / 2, z)); } else L(`Depth ${n1(s.d)}`, new THREE.Vector3(Math.min(...xs), Math.max(...ys), z)); }
  }
  clearLabels() { this.labels = []; const v = this.$('#vlbl'); if (v) v.innerHTML = ''; }
  placeLabels() {
    const v = this.$('#vlbl'); if (!v) return; const w = this.vp.clientWidth, h = this.vp.clientHeight; const all = [...this.labels, ...(this.showDatums && this.datumLabels ? this.datumLabels.map(([t, p]) => ({ text: t, v: p, cls: 'dat' })) : [])];
    const key = all.map((l) => l.text).join('|'); if (this._lk !== key) { this._lk = key; v.innerHTML = all.map((l) => `<span class="${l.cls}">${esc(l.text)}</span>`).join(''); }
    all.forEach((l, i) => { const p = l.v.clone().applyMatrix4(this.root.matrixWorld).project(this.cam); const el = v.children[i]; if (!el) return; const vis = p.z < 1; el.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`; el.style.display = vis ? '' : 'none'; });
  }

  // ---------------------------------------------------------- build animation
  playBuild(speed = 1) {
    this.clearModel(); this.root.updateMatrixWorld(true); this.plane.normal.set(-1, 0, 0).applyQuaternion(this.root.quaternion);
    const steps = []; this.feats.forEach((f, i) => { if (!f.suppressed) steps.push({ i, f }); });
    this.anim = { steps, k: 0, phase: 'sketch', t0: performance.now(), speed, temp: null }; this.msg(`Regenerating ${this.o.fileName}: ${steps.length} features`, 'info');
    this.setDash(steps[0] && steps[0].f);
  }
  tick() {
    const a = this.anim; if (!a) return; const st = a.steps[a.k]; if (!st) { this.anim = null; for (const c of [...this.sketch.children]) this.sketch.remove(c); this.clearLabels(); this.dropReplaced(); this.renderTree(); this.setDash(null); this.msg('Regeneration completed successfully.', 'ok'); this.o.onBuilt && this.o.onBuilt(); return; }
    const dur = { sketch: 1100 / a.speed, feature: 1300 / a.speed, hold: 250 / a.speed }[a.phase]; const t = Math.min(1, (performance.now() - a.t0) / dur);
    if (a.phase === 'sketch') { this.drawSketch(st.f, t); this.markTree(st.i); if (t >= 1) { a.phase = 'feature'; a.t0 = performance.now(); } }
    else if (a.phase === 'feature') {
      if (a.temp) { this.model.remove(a.temp); a.temp.traverse((x) => { x.geometry && x.geometry.dispose(); x.material && x.material.dispose(); }); }
      const e = t < 1 ? 1 - Math.pow(1 - t, 3) : 1;
      if (st.f.kind === 'cut') { const prev = this.model.children.find((g) => g.userData.feat === this.feats.indexOf(st.f.bodyFeat)); if (prev) prev.visible = t < 0.85; const s = st.f.s; const tools = st.f.holes.map((h) => extGeo(rotPts(h, 0), [], s.z0 + s.d * (1.6 - 1.6 * e), s.d * 1.2, s.rot)); const grp = new THREE.Group(); tools.forEach((g) => grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd98b2b, transparent: true, opacity: 0.55 })))); if (t >= 0.85) grp.add(new THREE.Mesh(this.featureGeos(st.f, 1)[0], this.mat(false))); a.temp = grp; this.model.add(grp); }
      else { const grp = new THREE.Group(); for (const g of this.featureGeos(st.f, e)) grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9fd18f, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }))); a.temp = grp; this.model.add(grp); }
      if (t >= 1) { if (a.temp) { this.model.remove(a.temp); a.temp.traverse((x) => { x.geometry && x.geometry.dispose(); x.material && x.material.dispose(); }); a.temp = null; } for (const g of this.featureGeos(st.f, 1)) this.addMesh(g, st.i, false); if (st.f.kind === 'cut') this.dropReplaced(); this.msg(`${st.f.name} (${st.f.role}) created on ${st.f.plane}.`, 'ok'); a.phase = 'hold'; a.t0 = performance.now(); }
    } else if (t >= 1) { a.k++; a.phase = 'sketch'; a.t0 = performance.now(); this.setDash(a.steps[a.k] && a.steps[a.k].f); }
  }
  setDash(f) { const d = this.$('#dash'); if (!d) return; if (!f) { d.style.display = 'none'; return; } d.style.display = ''; const extra = f.kind === 'revolve' ? 'Angle 360° · Axis A_1' : f.kind === 'extrude' ? `Blind depth ${n1(f.s.d)}` : f.kind === 'cut' ? 'Remove material · Through all' : f.kind === 'pattern' ? `Axis pattern · ${f.list.length + 1} members` : 'Helix about A_1, constant pitch'; d.innerHTML = `<b>${esc(f.name.split(' ')[0])}</b><span>${esc(f.role)}</span><span>Sketch plane ${esc(f.plane)}</span><span>${esc(extra)}</span>`; }

  // ---------------------------------------------------------- tree and side panel
  renderTree(active) {
    const items = [['part', this.o.fileName.toUpperCase()], ['plane', 'RIGHT'], ['plane', 'TOP'], ['plane', 'FRONT'], ['csys', 'PRT_CSYS_DEF']];
    const t = this.$('#mtree'); if (!t) return;
    t.innerHTML = items.map(([ic, n], i) => `<div class="ti ${i === 0 ? 'root' : ''}"><span class="ri">${ICON[ic]}</span>${esc(n)}</div>`).join('') + this.feats.map((f, i) => { const done = this.model.children.some((g) => g.userData.feat === i) || (f.kind === 'extrude' && this.feats.some((c) => c.bodyFeat === f && this.model.children.some((g) => g.userData.feat === this.feats.indexOf(c)))); return `<div class="ti feat ${active === i ? 'act' : ''} ${f.suppressed ? 'sup' : ''} ${this.sel === i ? 'sel' : ''}" data-f="${i}"><span class="ri">${ICON[f.icon]}</span>${esc(f.name)} <span class="mut">${esc(f.role)}</span>${done || f.suppressed ? '' : ''}</div>`; }).join('') + `<div class="ti ins"><span class="ri">${ICON.insert}</span>Insert here</div>`;
  }
  markTree(i) { const t = this.$('#mtree'); if (!t) return; t.querySelectorAll('.feat').forEach((el) => el.classList.toggle('act', +el.dataset.f === i)); }
  renderSide(tab) {
    this.tab = tab || this.tab || 'params'; this.$('.stabs').querySelectorAll('span').forEach((s) => s.classList.toggle('on', s.dataset.t === this.tab));
    const o = this.o, ev = o.evaluate(this.params); const b = this.$('#sbody');
    if (this.tab === 'params') b.innerHTML = `<table class="pt"><thead><tr><th>Name</th><th>Value</th><th></th></tr></thead><tbody>${o.paramDefs.map((d) => `<tr><td><span class="k">${esc(creoName(d.k, d.l))}</span><div class="mut sm">${esc(d.l)}</div></td><td>${d.list ? `<select data-p="${d.k}">${d.list.map((v) => `<option ${v === ev.params[d.k] ? 'selected' : ''}>${v}</option>`).join('')}</select>` : `<input type="number" step="${d.st || 'any'}" data-p="${d.k}" value="${ev.params[d.k]}" ${d.fixed ? 'disabled title="Interface, set by the mating part"' : ''}>`}</td><td class="mut sm">${esc(d.u)}</td></tr>`).join('')}</tbody></table>
      <div class="row" style="margin-top:8px"><span class="mut sm">Material</span><select data-x="mat">${o.mats.map(([k, n]) => `<option value="${k}" ${k === ev.matKey ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div class="sum ${ev.pass ? 'ok' : 'bad'}">${ev.pass ? 'All ' + ev.checks.length + ' engineering checks pass' : ev.checks.filter((c) => !c.pass).length + ' checks failing'} · ${ev.mass.toFixed(ev.mass < 1 ? 3 : 2)} kg</div>`;
    if (this.tab === 'rel') b.innerHTML = `<pre class="rel">${esc(this.relations(ev))}</pre>`;
    if (this.tab === 'checks') b.innerHTML = ev.checks.map((c) => `<div class="ck ${c.pass ? 'ok' : 'bad'}"><div class="row"><b class="grow">${esc(c.name)}</b><span>${c.pass ? 'Pass' : 'Fail'}</span></div><div class="mut sm">${esc(c.f || '')}</div><div class="row sm"><span class="k">${(+c.value).toPrecision(4)} ${esc(c.unit)}</span><span class="grow"></span><span class="mut">${c.op === 'in' ? `${(+c.limit[0]).toPrecision(3)} to ${(+c.limit[1]).toPrecision(3)}` : (c.op === '<=' ? '≤ ' : '≥ ') + (+c.limit).toPrecision(4)}</span></div><div class="mbar"><i style="width:${Math.max(3, Math.min(100, 50 + c.margin * 50))}%"></i></div></div>`).join('');
    if (this.tab === 'mass') { const mp = this.massProps(); b.innerHTML = `<table class="pt"><tbody>${[['Material', ev.mat.name], ['Density', ev.mat.rho + ' kg/m³'], ['Volume', (ev.mass / ev.mat.rho * 1e9).toFixed(0) + ' mm³'], ['Mass', ev.mass.toFixed(3) + ' kg'], ['Surface area', mp.area.toFixed(0) + ' mm²'], ['Centre of gravity (CSYS)', mp.cg.map((v) => v.toFixed(2)).join(', ')], ['Bounding box', `${this.bb.dx.toFixed(1)} × ${this.bb.dy.toFixed(1)} × ${this.bb.dz.toFixed(1)}`], ['Features', this.feats.length]].map(([k, v]) => `<tr><td class="mut">${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`; }
  }
  relations(ev) {
    const o = this.o; const L = [`/* ${o.fileName.toUpperCase()} relations, written by the Audecy design agent */`, `/* Family: ${o.famName}. Units mm, N, MPa */`, ''];
    for (const d of o.paramDefs) L.push(`${creoName(d.k, d.l).padEnd(22)} = ${ev.params[d.k]}${d.fixed ? `   /* interface: ${o.ifaceNote || 'set by mating part'} */` : ''}`);
    L.push('', '/* Engineering checks the design must satisfy */');
    for (const c of ev.checks) L.push(`/* ${c.name}: ${c.f || ''} */`, `CHK_${c.id.toUpperCase().slice(0, 10).padEnd(10)} = ${(+c.value).toPrecision(4)}   /* ${c.op === 'in' ? 'range ' + c.limit.map((x) => (+x).toPrecision(3)).join(' to ') : c.op + ' ' + (+c.limit).toPrecision(4)}, ${c.pass ? 'PASS' : 'FAIL'} */`);
    L.push('', `MASS_KG = ${ev.mass.toFixed(3)}`, `MATERIAL = "${ev.mat.name}"`);
    return L.join('\n');
  }
  massProps() {
    let vol = 0, cx = 0, cy = 0, cz = 0, ar = 0;
    for (const s of this.solids) for (const g0 of this.finalGeos(s)) { const g = g0.index ? g0.toNonIndexed() : g0; const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) { const ax = a[i], ay = a[i + 1], az = a[i + 2], bx = a[i + 3], by = a[i + 4], bz = a[i + 5], qx = a[i + 6], qy = a[i + 7], qz = a[i + 8]; const v = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6; vol += v; cx += v * (ax + bx + qx) / 4; cy += v * (ay + by + qy) / 4; cz += v * (az + bz + qz) / 4; const ux = bx - ax, uy = by - ay, uz = bz - az, wx = qx - ax, wy = qy - ay, wz = qz - az; ar += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; } g0.dispose(); }
    return { vol: Math.abs(vol), cg: vol ? [cx / vol, cy / vol, cz / vol] : [0, 0, 0], area: ar };
  }
  stlBuffer() { const tris = []; for (const s of this.solids) for (const g0 of this.finalGeos(s)) { const g = g0.index ? g0.toNonIndexed() : g0; const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) tris.push([[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]]); } return stlBinary(tris, this.o.fileName); }
  meshesForStep() { return this.solids.map((s, i) => { const tris = []; for (const g0 of this.finalGeos(s)) { const g = g0.index ? g0.toNonIndexed() : g0; const a = g.attributes.position.array; for (let k = 0; k < a.length; k += 9) tris.push([[a[k], a[k + 1], a[k + 2]], [a[k + 3], a[k + 4], a[k + 5]], [a[k + 6], a[k + 7], a[k + 8]]]); } return { tris, name: 'BODY_' + (i + 1) }; }); }
  snapshot() { this.r.render(this.scene, this.cam); return this.r.domElement.toDataURL('image/png'); }

  // ---------------------------------------------------------- events
  update(solids, params, animate) { this.load(solids, params, animate); }
  onClick(e) {
    const tab = e.target.closest('.stabs span'); if (tab) return this.renderSide(tab.dataset.t);
    const fi = e.target.closest('.ti.feat'); if (fi) { const i = +fi.dataset.f; this.sel = this.sel === i ? null : i; if (!this.anim) this.buildAll(this.sel); const f = this.feats[i]; this.setDash(this.sel == null ? null : f); if (this.sel != null) { this.drawSketch(f, 1); this.msg(`Selected ${f.name}: ${f.role}.`); } else { for (const c of [...this.sketch.children]) this.sketch.remove(c); this.clearLabels(); } return; }
    const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
    if (c === 'regen') { this.anim = null; this.buildAll(); this.msg('Regeneration completed successfully.', 'ok'); }
    if (c === 'replay') this.playBuild(1);
    if (c === 'fit') this.fit('iso'); if (c === 'view') this.fit(b.dataset.v);
    if (c === 'section') { this.section = !this.section; b.classList.toggle('on', this.section); if (!this.anim) this.buildAll(this.sel); }
    if (c === 'datums' || (c === 'datum')) { this.showDatums = !this.showDatums; this.datums.visible = this.showDatums; this.$('[data-c="datums"]').classList.toggle('on', this.showDatums); }
    if (c === 'mass') this.renderSide('mass'); if (c === 'checks') this.renderSide('checks');
    if (c === 'info') this.msg('Features are created by the design agent from the family template. Change dimensions in Parameters, then regenerate.', 'info');
    if (c === 'agent' || c === 'autosize') this.o.onAgent && this.o.onAgent(c, b);
  }
  onChange(e) {
    const t = e.target;
    if (t.dataset.x === 'disp') { this.disp = t.value; if (!this.anim) this.buildAll(this.sel); }
    if (t.dataset.x === 'export') { const v = t.value; t.value = ''; v && this.o.onExport && this.o.onExport(v, this); }
    if (t.dataset.x === 'mat') this.o.onMat && this.o.onMat(t.value);
    if (t.dataset.p) { const np = { ...this.params, [t.dataset.p]: Number(t.value) }; this.o.onParams && this.o.onParams(np); }
  }
}
