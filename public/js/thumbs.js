// Small rendered pictures of parts, made once with one offscreen renderer and cached.
import * as THREE from 'three';
import { geometriesFor, LOOK, lookFor } from './viewer.js';

let R = null, scene, cam, group; const cache = new Map(); const queue = []; let busy = false;
function init() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(480, 300, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.1;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(26, 480 / 300, 1, 1e6);
  scene.add(new THREE.HemisphereLight(0xfff8ea, 0x2a2720, 1.5)); const d = new THREE.DirectionalLight(0xffffff, 2.6); d.position.set(1, 1.5, 1.2); scene.add(d); const k = new THREE.DirectionalLight(0xc9a84c, 1.1); k.position.set(-1.3, -0.3, -1); scene.add(k);
  group = new THREE.Group(); scene.add(group);
}
function draw(solids, matKey) {
  if (!R) init();
  for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); c.material.dispose(); }
  const look = LOOK[lookFor(matKey)] || LOOK.steel; const col = look.color === 0x26282c || look.color === 0x2d2d2d ? 0x55585e : look.color;
  let dir = new THREE.Vector3(1, 0.62, 1.15).normalize();
  if (solids && solids.items) { // an assembly
    for (const it of solids.items) { const lk = LOOK[lookFor(it.matKey)] || LOOK.steel; const c2 = lk.color === 0x26282c || lk.color === 0x2d2d2d ? 0x55585e : lk.color; const [ex, ey, ez] = it.R; const M = new THREE.Matrix4().set(ex[0], ey[0], ez[0], it.p[0], ex[1], ey[1], ez[1], it.p[1], ex[2], ey[2], ez[2], it.p[2], 0, 0, 0, 1);
      for (const { g } of geometriesFor(it.solids)) { const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...lk, color: c2, side: THREE.DoubleSide })); mesh.matrixAutoUpdate = false; mesh.matrix.copy(M); group.add(mesh); } }
    group.rotation.set(0, 0, 0); dir = (solids.view === 'side' ? new THREE.Vector3(0.35, 0.22, 1) : solids.view === 'top' ? new THREE.Vector3(0.75, 0.95, 0.9) : new THREE.Vector3(0.9, 0.6, 1.2)).normalize();
  } else {
    for (const { g } of geometriesFor(solids)) { group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...look, color: col, side: THREE.DoubleSide }))); }
    group.rotation.set(0, 0, 0); const box0 = new THREE.Box3().setFromObject(group); const sz = box0.getSize(new THREE.Vector3());
    if (sz.z > Math.max(sz.x, sz.y) * 1.2) group.rotation.y = Math.PI / 2; else group.rotation.x = -Math.PI / 2;
  }
  let box;
  group.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(group); const c = box.getCenter(new THREE.Vector3()); const r = box.getBoundingSphere(new THREE.Sphere()).radius || 50;
  cam.position.copy(c).addScaledVector(dir, r / Math.sin((cam.fov * Math.PI) / 360)); cam.near = r / 100; cam.far = r * 100; cam.updateProjectionMatrix(); cam.lookAt(c);
  // tighten: fit the projected box to the frame
  cam.updateMatrixWorld(true); const pts = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).project(cam)); const ext = Math.max(...pts.map((p) => Math.abs(p.x))) , eyt = Math.max(...pts.map((p) => Math.abs(p.y))); const k = Math.max(ext / 0.86, eyt / 0.8); cam.position.copy(c).addScaledVector(dir, (r / Math.sin((cam.fov * Math.PI) / 360)) * k); cam.near = r / 100; cam.far = r * 100; cam.updateProjectionMatrix(); cam.lookAt(c); cam.updateMatrixWorld(true);
  R.render(scene, cam); return R.domElement.toDataURL('image/png');
}
// thumb(key, () => ({solids, matKey})) resolves to a data URL; work is spread over frames so pages stay responsive
export function thumb(key, get) {
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((res) => { queue.push({ key, get, res }); pump(); });
}
export const cached = (key) => cache.get(key);
function pump() {
  if (busy) return; busy = true;
  const step = () => { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 24) { const j = queue.shift(); let url = ''; try { if (cache.has(j.key)) url = cache.get(j.key); else { const o = j.get(); url = draw(o.solids, o.matKey); cache.set(j.key, url); } } catch (e) { url = ''; } j.res(url); } if (queue.length) requestAnimationFrame(step); else busy = false; };
  requestAnimationFrame(step);
}
// fill every <img data-thumb="key"> under root using the getter
export function fillThumbs(root, getter) {
  root.querySelectorAll('img[data-thumb]').forEach((img) => { const key = img.dataset.thumb; const c = cache.get(key); if (c) { img.src = c; img.classList.add('in'); return; } thumb(key, () => getter(key)).then((u) => { if (u && img.isConnected) { img.src = u; img.classList.add('in'); } }); });
}
