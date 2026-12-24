// The 3D warehouse: two floors, departments, the player and staff.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { DEPTS } from './data.js';

const H = 4.5;                       // mezzanine height
const BX = 20, BZ = 14;              // half-size of the building
const RAMP = { x0: 16, x1: 19, z0: -2, z1: 8 }; // stairs: bottom at z1, top at z0
const MEZZ_Z = -2;                   // mezzanine covers z < MEZZ_Z

let renderer, scene, camera, player, clock;
const obstacles = [];                // {x0,x1,z0,z1,lv}
const stations = {};                 // id -> {dept, group, label, ctx, tex, staff:[], ring}
const anim = [];                     // humanoids to animate
let cartons, cartonTotal = 0, truck, truckT = -1, coldRoom, firmTex, firmCtx;
const cam = { yaw: 0, pitch: 0.42, dist: 8.5 };
export const P = { x: -4, z: 10, y: 0, lv: 0, face: Math.PI, moving: false };

// ───────────────────────── materials & helpers ─────────────────────────
const matCache = new Map(), pillars = [];
function mat(color, o = {}) { // plain materials are shared so static boxes can be drawn together
  const mk = () => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...o });
  if (o.map) return mk();
  const k = color + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, mk()); return matCache.get(k);
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);
function box(w, h, d, m, x, y, z, parent = scene, shadow = true) {
  const b = new THREE.Mesh(UNIT, m); b.scale.set(w, h, d);
  b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b;
}
// static boxes: queued, then drawn as one instanced mesh per material
const queueS = new Map();
function sb(w, h, d, m, x, y, z, shadow = true, rx = 0, ry = 0, rz = 0) {
  if (!queueS.has(m)) queueS.set(m, [[], []]);
  queueS.get(m)[shadow ? 1 : 0].push([w, h, d, x, y, z, rx, ry, rz]);
}
function flushBoxes() {
  const o = new THREE.Object3D();
  for (const [m, lists] of queueS) lists.forEach((l, sh) => {
    if (!l.length) return;
    const im = new THREE.InstancedMesh(UNIT, m, l.length); im.castShadow = !!sh; im.receiveShadow = true;
    l.forEach((b, i) => { o.scale.set(b[0], b[1], b[2]); o.position.set(b[3], b[4], b[5]); o.rotation.set(b[6], b[7], b[8]); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    scene.add(im);
  });
  queueS.clear();
}
function plane(w, h, m, x, y, z, ry = 0, parent = scene) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; parent.add(p); return p;
}
function wall(w, h, m, x, y, z, ry) { const p = plane(w, h, m, x, y, z, ry); p.receiveShadow = true; return p; }
function flat(w, d, m, x, y, z, order = 0) { const p = plane(w, d, m, x, y, z); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; p.renderOrder = order; return p; }
function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return [c.getContext('2d'), t];
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function speckle(c, w, h, n, max, tones) { for (let i = 0; i < n; i++) { c.fillStyle = tones[(rand() * tones.length) | 0]; const r = 0.5 + rand() * max; c.beginPath(); c.arc(rand() * w, rand() * h, r, 0, 7); c.fill(); } }
function tiled(t, x, y) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; }
// painted-on surfaces, so the page needs no image files
function texConcrete() {
  const [c, t] = canvasTex(1024, 1024); c.fillStyle = '#9c9f9f'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 70; i++) { const x = rand() * 1024, y = rand() * 1024, r = 60 + rand() * 170, g = c.createRadialGradient(x, y, 0, x, y, r), d = rand() < 0.5; g.addColorStop(0, d ? 'rgba(92,98,104,.13)' : 'rgba(226,226,218,.15)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024); }
  speckle(c, 1024, 1024, 5000, 1.1, ['rgba(80,84,88,.22)', 'rgba(240,240,235,.25)']);
  c.strokeStyle = 'rgba(66,72,78,.55)'; c.lineWidth = 3; c.strokeRect(0, 0, 1024, 1024);
  return tiled(t, 8, 5.6);
}
function texCarpet() {
  const [c, t] = canvasTex(512, 512); const tone = ['#3c5470', '#38506b', '#405974', '#3a526d'];
  for (let i = 0; i < 4; i++) { c.fillStyle = tone[i]; c.fillRect((i % 2) * 256, (i >> 1) * 256, 256, 256); }
  speckle(c, 512, 512, 9000, 0.9, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.1)']);
  return tiled(t, 20, 6);
}
function texWood(base, dark) {
  const [c, t] = canvasTex(512, 256); c.fillStyle = base; c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i++) { const y = rand() * 256; c.strokeStyle = dark; c.globalAlpha = 0.05 + rand() * 0.12; c.lineWidth = 0.6 + rand() * 2; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + rand() * 12 - 6, 340, y + rand() * 12 - 6, 512, y); c.stroke(); }
  c.globalAlpha = 1; return t;
}
function texCarton(top) {
  const [c, t] = canvasTex(256, 208); c.fillStyle = '#f4ede1'; c.fillRect(0, 0, 256, 208);
  for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(90,60,30,.035)'; c.fillRect(0, rand() * 208, 256, 1 + rand() * 3); }
  c.strokeStyle = 'rgba(70,45,20,.4)'; c.lineWidth = 5; c.strokeRect(0, 0, 256, 208);
  c.fillStyle = 'rgba(214,186,140,.85)'; c.fillRect(0, 88, 256, 30); if (top) return t;
  c.clearRect(0, 0, 0, 0); c.fillStyle = '#fff'; c.fillRect(134, 112, 104, 74); c.fillStyle = '#1b7f5c'; c.fillRect(134, 112, 104, 14);
  c.fillStyle = '#222'; for (let x = 142; x < 228; x += 2 + rand() * 5) c.fillRect(x, 150, 1 + rand() * 2.4, 28);
  c.fillRect(142, 133, 58, 4); c.fillRect(142, 140, 40, 3);
  c.fillStyle = 'rgba(27,127,92,.75)'; c.fillRect(38, 24, 14, 42); c.fillRect(24, 38, 42, 14);
  return t;
}
function texHazard() { const [c, t] = canvasTex(64, 64); c.fillStyle = '#f2b90c'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#20242b'; for (const o of [-64, 0, 64]) { c.beginPath(); c.moveTo(o, 64); c.lineTo(o + 32, 64); c.lineTo(o + 96, 0); c.lineTo(o + 64, 0); c.fill(); } return t; }
function texRibs(a, b) { const [c, t] = canvasTex(64, 64); const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, a); g.addColorStop(0.45, a); g.addColorStop(0.55, b); g.addColorStop(0.9, b); g.addColorStop(1, a); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return t; }
let blobM;
function blob(w, d, x, y, z) { // soft contact shadow
  if (!blobM) {
    const [c, t] = canvasTex(128, 128), im = c.createImageData(128, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const e = (v) => { const u = Math.min(v, 127 - v) / 40; return u >= 1 ? 1 : u * u * (3 - 2 * u); }; im.data[(j * 128 + i) * 4 + 3] = 118 * e(i) * e(j); }
    c.putImageData(im, 0, 0); blobM = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
  }
  return flat(w, d, blobM, x, y + 0.016, z, 1);
}
function environment() { // simple studio of light strips, used only for reflections
  const s = new THREE.Scene(), b = (w, h, d, c, k, x, y, z, side) => { const m = new THREE.Mesh(UNIT, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side || THREE.FrontSide })); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); };
  b(40, 16, 40, 0xc9d3dc, 0.75, 0, 4, 0, THREE.BackSide); b(40, 0.2, 40, 0x8f8b84, 0.6, 0, -3.8, 0);
  for (const x of [-12, -4, 4, 12]) b(1.2, 0.2, 26, 0xfff6e6, 7, x, 11, 0);
  b(24, 6, 0.2, 0xdcefff, 2.4, 0, 4, 19);
  const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(s, 0.03).texture; scene.environmentIntensity = 0.62; g.dispose();
}

// ───────────────────────── humanoid ─────────────────────────
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
const GEO = { torso: cap(0.21, 0.3), hip: cap(0.185, 0.04), arm: cap(0.068, 0.2), fore: cap(0.053, 0.19), leg: cap(0.088, 0.24), shin: cap(0.07, 0.25), ball: new THREE.SphereGeometry(1, 20, 16), hair: new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), neck: new THREE.CylinderGeometry(0.062, 0.07, 0.12, 12) };
function human(shirt, pants, skin = 0xc68642, hair = 0x1b1512, o = {}) {
  const g = new THREE.Group(), ms = mat(shirt), mp = mat(pants), mk = mat(skin, { roughness: 0.6 }), mh = mat(hair, { roughness: 0.55 }), shoe = mat(0x1d1a18, { roughness: 0.4 });
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, par = g) => { const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.castShadow = !(sx < 0.06); par.add(e); return e; };
  const torso = add(GEO.torso, ms, 0, 1.12, 0, 1.08, 1, 0.72);
  add(GEO.hip, mp, 0, 0.8, 0, 1.06, 1, 0.76); box(0.41, 0.045, 0.29, shoe, 0, 0.89, 0, g);
  add(GEO.neck, mk, 0, 1.46, 0);
  const head = new THREE.Group(); head.position.set(0, 1.63, 0); g.add(head);
  add(GEO.ball, mk, 0, 0, 0, 0.142, 0.172, 0.155, head); add(GEO.hair, mh, 0, 0.022, -0.014, 0.154, 0.172, 0.166, head);
  if (o.long) add(GEO.ball, mh, 0, -0.045, -0.085, 0.14, 0.19, 0.09, head);
  add(GEO.ball, mk, 0, -0.012, 0.155, 0.019, 0.028, 0.024, head);
  for (const s of [-1, 1]) { add(GEO.ball, mk, 0.142 * s, -0.005, 0, 0.022, 0.038, 0.03, head); add(GEO.ball, mat(0x15110f, { roughness: 0.2 }), 0.053 * s, 0.022, 0.139, 0.018, 0.021, 0.014, head); box(0.05, 0.009, 0.012, mh, 0.053 * s, 0.058, 0.143, head, false); }
  box(0.052, 0.009, 0.01, mat(0x8a4a3c), 0, -0.078, 0.134, head, false);
  if (o.vest) { const v = add(GEO.torso, mat(o.vest, { roughness: 0.65 }), 0, 1.115, 0, 1.14, 0.93, 0.8); v.castShadow = false; const refl = mat(0xf4f6f8, { metalness: 0.3, roughness: 0.3 }); for (const y of [1.0, 1.16]) add(new THREE.CylinderGeometry(0.243, 0.243, 0.035, 20), refl, 0, y, 0, 1, 1, 0.71); }
  if (o.badge) { box(0.012, 0.24, 0.008, mat(o.badge), -0.045, 1.24, 0.143, g, false).rotation.z = 0.2; box(0.012, 0.24, 0.008, mat(o.badge), 0.045, 1.24, 0.143, g, false).rotation.z = -0.2; box(0.085, 0.11, 0.01, mat(0xffffff), 0, 1.08, 0.157, g, false); }
  const limb = (x, y, up, lo, lu, m, foot) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(up, m, 0, -lu / 2, 0, 1, 1, 1, p);
    const j = new THREE.Group(); j.position.y = -lu; p.add(j);
    if (foot) { add(lo, m, 0, -0.16, 0, 1, 1, 1, j); add(GEO.ball, shoe, 0, -0.335, 0.045, 0.078, 0.055, 0.145, j); } else { add(lo, o.sleeves ? mk : m, 0, -0.12, 0, 1, 1, 1, j); add(GEO.ball, mk, 0, -0.29, 0.005, 0.052, 0.068, 0.04, j); }
    p.userData.j = j; return p;
  };
  g.userData = { torso, head, la: limb(-0.258, 1.34, GEO.arm, GEO.fore, 0.26, ms), ra: limb(0.258, 1.34, GEO.arm, GEO.fore, 0.26, ms), ll: limb(-0.105, 0.78, GEO.leg, GEO.shin, 0.38, mp, true), rl: limb(0.105, 0.78, GEO.leg, GEO.shin, 0.38, mp, true), t: Math.random() * 10 };
  const b = blob(0.8, 0.62, 0, 0, 0); scene.remove(b); g.add(b);
  return g;
}
function animate(g, dt, moving, speed = 1) {
  const u = g.userData; u.t += dt * (moving ? 9 * speed : 1.6);
  const s = moving ? Math.sin(u.t) * 0.62 : 0, c = Math.cos(u.t);
  u.ll.rotation.x = s; u.rl.rotation.x = -s; u.la.rotation.x = -s * 0.75; u.ra.rotation.x = s * 0.75;
  u.ll.userData.j.rotation.x = moving ? Math.max(0, -c) * 0.9 + 0.08 : 0; u.rl.userData.j.rotation.x = moving ? Math.max(0, c) * 0.9 + 0.08 : 0;
  const el = moving ? -0.75 : u.work ? -1.15 + Math.sin(u.t * 5) * 0.05 : -0.16; u.la.userData.j.rotation.x = el; u.ra.userData.j.rotation.x = u.work ? -1.15 + Math.cos(u.t * 6) * 0.05 : el;
  if (!moving && u.work) { u.la.rotation.x = u.ra.rotation.x = -0.35; }
  u.la.rotation.z = -0.08; u.ra.rotation.z = 0.08;
  if (!moving) { u.torso.scale.y = 1 + Math.sin(u.t) * 0.012; u.head.rotation.y = Math.sin(u.t * 0.35) * 0.28; } else u.head.rotation.y = 0;
  g.position.y = (u.baseY || 0) + (moving ? Math.abs(Math.sin(u.t)) * 0.035 : 0);
}

// ───────────────────────── building ─────────────────────────
function outdoors() {
  const [c, t] = canvasTex(16, 512), g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#4f93cf'); g.addColorStop(0.36, '#a9d0ea'); g.addColorStop(0.5, '#fbe9cf'); g.addColorStop(0.56, '#d9d3c0'); g.addColorStop(1, '#a9ab95'); c.fillStyle = g; c.fillRect(0, 0, 16, 512);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(200, 24, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })));
  flat(300, 300, mat(0x7f9460, { roughness: 1 }), 0, -0.06, 0);
  flat(90, 15, mat(0x4a4e55, { roughness: 0.95 }), 0, -0.012, BZ + 7.5); flat(300, 9, mat(0x3b3f46, { roughness: 0.95 }), 0, -0.03, BZ + 20);
  const white = mat(0xe9e9e4); for (let x = -60; x <= 60; x += 6) sb(2.6, 0.01, 0.16, white, x, -0.02, BZ + 20, false);
  for (const x of [-15.6, -10.4, 3.4, 8.6]) sb(0.12, 0.01, 10, white, x, 0.0, BZ + 6, false);
  // trees and a hazy skyline
  const trunk = mat(0x6b4a2f), leaf = [mat(0x4f8a45), mat(0x3f7a3f), mat(0x6a9c4b)], ico = new THREE.IcosahedronGeometry(1, 1), o = new THREE.Object3D(), lists = [[], [], []];
  for (let i = 0; i < 26; i++) { const x = -62 + i * 5 + rand() * 2, z = BZ + 27 + rand() * 5, s = 1.5 + rand() * 0.9; sb(0.3, 2.6, 0.3, trunk, x, 1.2, z, false); for (let k = 0; k < 3; k++) lists[i % 3].push([x + rand() * 1.6 - 0.8, 3 + k * 0.8, z + rand() * 1.2 - 0.6, s * (1 - k * 0.2)]); }
  lists.forEach((l, i) => { const im = new THREE.InstancedMesh(ico, leaf[i], l.length); l.forEach((p, k) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(rand() * 3, rand() * 3, 0); o.scale.setScalar(p[3]); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); scene.add(im); });
  const bld = [mat(0xd9cbb4), mat(0xc9d2d8), mat(0xe3d3c4), mat(0xb9c6cc)];
  for (let i = 0; i < 26; i++) { const h = 9 + rand() * 24; sb(7 + rand() * 6, h, 8, bld[i % 4], -115 + i * 9.4, h / 2, BZ + 62 + rand() * 28, false); }
}
function sign(txt, w, h, bg, x, y, z, ry = 0, fg = '#fff', parent = scene) {
  const [c, t] = canvasTex(512, Math.round((512 * h) / w)), H0 = c.canvas.height; c.fillStyle = bg; rr(c, 0, 0, 512, H0, 18); c.fill(); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = Math.round(H0 * 0.52); do { c.font = '700 ' + fs + 'px system-ui,sans-serif'; fs -= 2; } while (c.measureText(txt).width > 470 && fs > 12);
  c.fillText(txt, 256, H0 * 0.53); return plane(w, h, new THREE.MeshBasicMaterial({ map: t, transparent: true }), x, y, z, ry, parent);
}
function plant(x, y, z, s = 1) {
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.17 * s, 0.42 * s, 16), mat(0xe9e4da, { roughness: 0.5 })); pot.position.set(x, y + 0.21 * s, z); pot.castShadow = true; scene.add(pot);
  const geo = new THREE.SphereGeometry(1, 8, 6), n = 13, im = new THREE.InstancedMesh(geo, mat(0x3f8a4e, { roughness: 0.6 }), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.06 + (i / n) * 0.2; o.position.set(x + Math.cos(a) * r * s, y + (0.62 + (1 - i / n) * 0.42) * s, z + Math.sin(a) * r * s); o.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75); o.scale.set(0.055 * s, 0.33 * s, 0.03 * s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
  im.castShadow = true; scene.add(im); blob(0.95 * s, 0.95 * s, x, y, z);
}
function lorry(color) {
  const g = new THREE.Group(), body = mat(0xf7f7f4, { roughness: 0.35 }), cab = mat(color, { roughness: 0.3, metalness: 0.15 }), dark = mat(0x23272d, { roughness: 0.5 }), chrome = mat(0xc9ced4, { metalness: 0.8, roughness: 0.25 });
  box(2.5, 2.6, 5.4, body, 0, 2.15, -0.6, g); box(2.54, 0.1, 5.44, chrome, 0, 0.88, -0.6, g); box(2.54, 0.12, 5.44, mat(color), 0, 3.3, -0.6, g);
  box(2.3, 1.15, 1.7, cab, 0, 1.2, 3.05, g); box(2.2, 1.0, 1.35, cab, 0, 2.2, 2.9, g); box(2.0, 0.78, 0.06, mat(0x26323d, { metalness: 0.6, roughness: 0.12 }), 0, 2.2, 3.58, g);
  for (const s of [-1, 1]) { box(0.05, 0.66, 0.85, mat(0x26323d, { metalness: 0.6, roughness: 0.12 }), 1.1 * s, 2.2, 2.95, g); box(0.42, 0.2, 0.06, new THREE.MeshBasicMaterial({ color: 0xfff3cf }), 0.78 * s, 1.25, 3.91, g, false); box(0.1, 0.36, 0.2, dark, 1.28 * s, 2.1, 3.55, g); const p = plane(5, 0.62, new THREE.MeshBasicMaterial({ map: firmTex }), 1.262 * s, 2.35, -0.6, (Math.PI / 2) * s, g); p.castShadow = false; }
  box(1.3, 0.3, 0.05, dark, 0, 1.25, 3.91, g); box(2.4, 0.24, 0.16, chrome, 0, 0.62, 3.9, g); box(2.1, 0.22, 7.6, dark, 0, 0.72, 0, g);
  const tyre = new THREE.CylinderGeometry(0.46, 0.46, 0.32, 24), hub = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 16);
  for (const [x, z] of [[-1.08, -2.3], [1.08, -2.3], [-1.08, 2.75], [1.08, 2.75]]) for (const [geo, m] of [[tyre, mat(0x191a1c, { roughness: 0.95 })], [hub, chrome]]) { const w = new THREE.Mesh(geo, m); w.rotation.z = Math.PI / 2; w.position.set(x, 0.46, z); w.castShadow = true; g.add(w); }
  const b = blob(3.6, 8.8, 0, 0.0, 0.3); scene.remove(b); g.add(b); return g;
}
function build() {
  const wallM = mat(0xf1ede4, { roughness: 0.95 }), bandM = mat(0x17685a, { roughness: 0.6 }), steel = mat(0x3d4a58, { metalness: 0.55, roughness: 0.4 }), yellow = mat(0xf2b90c, { roughness: 0.55 }), dark = mat(0x23272d, { roughness: 0.6 });
  [firmCtx, firmTex] = canvasTex(2048, 256);
  outdoors();
  // floor, safety lines and walkway
  flat(BX * 2, BZ * 2, new THREE.MeshStandardMaterial({ map: texConcrete(), roughness: 0.42, metalness: 0.05 }), 0, 0, 0);
  const walk = mat(0x4f9b85, { roughness: 0.55, transparent: true, opacity: 0.6, depthWrite: false });
  flat(29.8, 1.5, walk, -3, 0.006, 8.4, 1); flat(1.9, 16.4, walk, 14, 0.007, 5.4, 1);
  for (const [w, d, x, z] of [[30, 0.1, -3, 7.6], [30, 0.1, -3, 9.2], [30, 0.1, -3, -1.2], [0.1, 8.8, -18, 3.2], [0.1, 8.8, 12, 3.2]]) flat(w, d, yellow, x, 0.012, z, 2);
  const hz = new THREE.MeshStandardMaterial({ map: tiled(texHazard(), 9, 1), roughness: 0.6 }); for (const x of [-13, 6]) flat(4.4, 0.45, hz, x, 0.014, 13.3, 2);
  // walls (inward-facing planes, so the camera can look in from outside)
  const WH = 10;
  wall(BX * 2, WH, wallM, 0, WH / 2, -BZ, 0); wall(BZ * 2, WH, wallM, -BX, WH / 2, 0, Math.PI / 2); wall(BZ * 2, WH, wallM, BX, WH / 2, 0, -Math.PI / 2);
  for (const [x0, x1] of [[-BX, -15], [-11, 4], [8, BX]]) { wall(x1 - x0, WH, wallM, (x0 + x1) / 2, WH / 2, BZ, Math.PI); wall(x1 - x0, 1.2, bandM, (x0 + x1) / 2, 0.6, BZ - 0.02, Math.PI); }
  const hzV = new THREE.MeshStandardMaterial({ map: tiled(texHazard(), 1, 8), roughness: 0.6 }), shut = new THREE.MeshStandardMaterial({ map: tiled(texRibs('#c3cad1', '#8f99a3'), 1, 1), metalness: 0.4, roughness: 0.45 });
  for (const x of [-13, 6]) {
    wall(4, WH - 4.2, wallM, x, 4.2 + (WH - 4.2) / 2, BZ, Math.PI); box(4.5, 0.7, 0.6, shut, x, 4.5, BZ - 0.3);
    for (const s of [-1, 1]) box(0.22, 4.2, 0.24, hzV, x + 2.1 * s, 2.1, BZ - 0.08);
    sign(x < 0 ? 'DOCK 1 · INWARD' : 'DOCK 2 · DISPATCH', 3.4, 0.55, '#17685a', x, 5.25, BZ - 0.05, Math.PI);
  }
  wall(BX * 2, 1.2, bandM, 0, 0.6, -BZ + 0.02, 0); wall(BZ * 2, 1.2, bandM, -BX + 0.02, 0.6, 0, Math.PI / 2); wall(BZ * 2, 1.2, bandM, BX - 0.02, 0.6, 0, -Math.PI / 2);
  // high windows and wall columns
  const pane = new THREE.MeshBasicMaterial({ color: 0xdff1ff });
  for (const s of [-1, 1]) for (const z of [2.2, 6.2, 10.2]) { if (s > 0 && z < 5) continue; sb(0.06, 1.9, 3.3, dark, s * (BX - 0.03), 7.9, z, false); sb(0.08, 1.7, 1.5, pane, s * (BX - 0.04), 7.9, z - 0.8, false); sb(0.08, 1.7, 1.5, pane, s * (BX - 0.04), 7.9, z + 0.8, false); }
  for (const s of [-1, 1]) for (let z = -12; z <= 12; z += 6) sb(0.3, WH, 0.36, steel, s * (BX - 0.15), WH / 2, z);
  // roof, trusses, hanging lamps
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2, BZ * 2), new THREE.MeshStandardMaterial({ map: tiled(texRibs('#dde2e6', '#b5bdc5'), 60, 1), roughness: 0.7 })); roof.rotation.x = Math.PI / 2; roof.position.y = WH; scene.add(roof);
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.52, 1.36) });
  for (let x = -15; x <= 15; x += 10) {
    sb(0.14, 0.14, BZ * 2, steel, x, WH - 0.2, 0, false); sb(0.14, 0.14, BZ * 2, steel, x, WH - 0.95, 0, false);
    for (let z = -13; z < 13; z += 2) sb(0.07, 1.06, 0.07, steel, x, WH - 0.57, z + 0.5, false, z % 4 ? 0.72 : -0.72);
    for (const z of [-8, 0, 8]) { sb(2.7, 0.1, 0.42, dark, x, WH - 1.24, z, false); sb(2.5, 0.05, 0.3, lamp, x, WH - 1.31, z, false); for (const k of [-1, 1]) sb(0.02, 0.3, 0.02, dark, x + k, WH - 1.05, z, false); }
  }
  for (let x = -14; x <= 14; x += 7) for (const z of [-5, -10]) { sb(1.8, 0.04, 0.26, lamp, x, H - 0.33, z, false); sb(1.95, 0.05, 0.36, dark, x, H - 0.305, z, false); }
  // mezzanine: slab, columns, glass rail
  sb(BX * 2, 0.3, BZ + MEZZ_Z, mat(0xdcdfe0), 0, H - 0.15, (-BZ + MEZZ_Z) / 2); sb(BX * 2, 0.36, 0.08, bandM, 0, H - 0.16, MEZZ_Z + 0.02, false);
  for (let x = -18; x <= 14; x += 8) for (const z of [-2.4, -8]) { const c = new THREE.Group(); scene.add(c); pillars.push({ c, x, z }); box(0.3, H - 0.3, 0.3, steel, x, (H - 0.3) / 2, z, c); box(0.36, 1.1, 0.36, yellow, x, 0.55, z, c); blob(0.9, 0.9, x, 0, z); }
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6e0, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }), wood = texWood('#c08a55', '#5b371a'), woodM = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.45 });
  for (const [a, b] of [[-BX, RAMP.x0], [RAMP.x1, BX]]) { box(b - a, 1.0, 0.03, glass, (a + b) / 2, H + 0.55, MEZZ_Z - 0.1, scene, false); box(b - a, 0.07, 0.12, woodM, (a + b) / 2, H + 1.08, MEZZ_Z - 0.1, scene, false); for (let x = a + 0.1; x <= b; x += 2.4) sb(0.05, 1.05, 0.05, steel, x, H + 0.53, MEZZ_Z - 0.1, false); }
  flat(BX * 2 - 0.3, BZ + MEZZ_Z - 0.3, new THREE.MeshStandardMaterial({ map: texCarpet(), roughness: 1 }), 0, H + 0.012, (-BZ + MEZZ_Z) / 2);
  // stairs
  const steps = 18, run = (RAMP.z1 - RAMP.z0) / steps, rise = H / steps, sw = RAMP.x1 - RAMP.x0, stepM = mat(0x8b939b, { roughness: 0.6 });
  for (let i = 0; i < steps; i++) { const z = RAMP.z1 - run * (i + 0.5), y = rise * (i + 1); sb(sw, y, run, stepM, (RAMP.x0 + RAMP.x1) / 2, y / 2, z); sb(sw, 0.03, 0.07, yellow, (RAMP.x0 + RAMP.x1) / 2, y + 0.002, z + run / 2 - 0.035, false); if (i % 3 === 0) for (const x of [RAMP.x0, RAMP.x1]) sb(0.045, 1.0, 0.045, steel, x, y + 0.5, z, false); }
  const len = Math.hypot(RAMP.z1 - RAMP.z0, H), ang = Math.atan2(H, RAMP.z1 - RAMP.z0);
  for (const x of [RAMP.x0, RAMP.x1]) sb(0.07, 0.07, len, yellow, x, H / 2 + 1.12, (RAMP.z0 + RAMP.z1) / 2, false, ang);
  sign('▲ OFFICES · 1st FLOOR', 4, 0.8, '#17685a', 17.5, 3.3, 8.1, 0); sign('▲ OFFICES · 1st FLOOR', 4, 0.8, '#17685a', BX - 0.2, 5.4, 8.6, -Math.PI / 2);
  // firm name board on the back wall above the offices
  sb(20.3, 2.6, 0.08, dark, 0, 8.35, -BZ + 0.06, false); plane(20, 2.5, new THREE.MeshBasicMaterial({ map: firmTex }), 0, 8.35, -BZ + 0.12);

  obstacles.push({ x0: RAMP.x0 - 0.15, x1: RAMP.x0 + 0.05, z0: RAMP.z0, z1: RAMP.z1, lv: 2 }); // stair side rail

  // racks: uprights, beams, wire decks, bracing, bay signs
  const up = mat(0x1f5f9e, { metalness: 0.35, roughness: 0.45 }), beam = mat(0xee7a1c, { metalness: 0.25, roughness: 0.45 }), deck = mat(0xa9b1b8, { metalness: 0.5, roughness: 0.5 }), slots = [];
  [0.6, 5.2].forEach((z, r) => {
    const x0 = -17, x1 = 3;
    for (let x = x0; x <= x1; x += 2.5) {
      for (const dz of [-0.7, 0.7]) { sb(0.09, 5.2, 0.1, up, x, 2.6, z + dz); sb(0.18, 0.02, 0.2, up, x, 0.01, z + dz, false); }
      for (let k = 0; k < 4; k++) sb(0.04, 1.75, 0.04, up, x, 0.75 + k * 1.22, z, false, k % 2 ? 0.9 : -0.9);
    }
    for (const y of [0.25, 1.85, 3.45]) {
      sb(x1 - x0, 0.035, 1.36, deck, (x0 + x1) / 2, y + 0.03, z); for (const dz of [-0.71, 0.71]) sb(x1 - x0, 0.13, 0.06, beam, (x0 + x1) / 2, y - 0.01, z + dz);
      for (let x = x0 + 0.65; x < x1; x += 1.25) for (const dz of [-0.36, 0.36]) slots.push([x, y, z + dz]);
    }
    for (const x of [x0 - 0.12, x1 + 0.12]) { sb(0.08, 0.5, 1.6, yellow, x, 0.28, z); sb(0.05, 0.9, 0.9, mat(0x17685a), x, 4.6, z, false); for (const s of [-1, 1]) sign('AB'[r], 0.8, 0.8, '#17685a', x + 0.035 * s, 4.6, z, (Math.PI / 2) * s); }
    for (let x = x0 + 1.25, i = 1; x < x1; x += 2.5, i++) for (const s of [-1, 1]) sign('AB'[r] + i, 0.42, 0.17, '#ffffff', x, 3.44, z + 0.745 * s, s > 0 ? 0 : Math.PI, '#17324a');
    blob(21.4, 2.5, -7, 0, z);
    obstacles.push({ x0: x0 - 0.2, x1: x1 + 0.2, z0: z - 0.85, z1: z + 0.85, lv: 0 });
  });
  cartonTotal = slots.length;
  const side = new THREE.MeshStandardMaterial({ map: texCarton(false), roughness: 0.85 }), top = new THREE.MeshStandardMaterial({ map: texCarton(true), roughness: 0.85 });
  cartons = new THREE.InstancedMesh(UNIT, [side, side, top, top, side, side], cartonTotal);
  const o = new THREE.Object3D(), col = new THREE.Color(), pal = [0xd9ab70, 0xc99a60, 0xe2bd88, 0xf6f3ea, 0xcfe3ee, 0xd2a066, 0xdff0e2];
  // shuffle so stock fills the racks evenly
  for (let i = slots.length - 1; i > 0; i--) { const j = (i * 7919 + 13) % (i + 1); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  slots.forEach((s, i) => { const h = 0.66 + rand() * 0.4, w = 0.9 + rand() * 0.2; o.scale.set(w, h, 0.6); o.position.set(s[0] + (rand() - 0.5) * 0.06, s[1] + 0.05 + h / 2, s[2]); o.rotation.set(0, (rand() - 0.5) * 0.07 + (s[2] < 3 ? 0 : 0), 0); o.updateMatrix(); cartons.setMatrixAt(i, o.matrix); cartons.setColorAt(i, col.setHex(pal[i % pal.length])); });
  cartons.castShadow = true; cartons.receiveShadow = true; cartons.count = 0; scene.add(cartons);

  // pallets near the docks
  const pal2 = mat(0xb68a55), crate = (w, h, d, c, x, y, z, ry = 0) => { const s2 = side.clone(), t2 = top.clone(); s2.color.setHex(c); t2.color.setHex(c); const b = new THREE.Mesh(UNIT, [s2, s2, t2, t2, s2, s2]); b.scale.set(w, h, d); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; scene.add(b); };
  for (const [x, z] of [[-16.5, 12], [-9.5, 12.2], [9.6, 12], [2.4, 12.3]]) {
    for (let i = -2; i <= 2; i++) sb(0.2, 0.03, 1.1, pal2, x + i * 0.27, 0.155, z); for (const k of [-0.45, 0, 0.45]) sb(1.3, 0.11, 0.1, pal2, x, 0.08, z + k);
    for (const i of [-1, 1]) for (const k of [-1, 1]) crate(0.55, 0.5, 0.46, i * k > 0 ? 0xd9ab70 : 0xe2bd88, x + i * 0.285, 0.42, z + k * 0.24);
    for (const i of [-1, 1]) crate(0.55, 0.48, 0.7, i > 0 ? 0xc99a60 : 0xdcb27a, x + i * 0.285, 0.92, z, i * 0.04); crate(0.6, 0.36, 0.5, 0xf6f3ea, x + 0.08, 1.35, z, 0.25);
    blob(2, 1.8, x, 0, z); obstacles.push({ x0: x - 0.7, x1: x + 0.7, z0: z - 0.6, z1: z + 0.6, lv: 0 });
  }
  // forklift
  const fk = new THREE.Group(); fk.position.set(11.5, 0, 6.2); fk.rotation.y = 0.6; scene.add(fk);
  const fy = mat(0xf2b90c, { roughness: 0.35, metalness: 0.15 });
  box(1.05, 0.5, 1.7, fy, 0, 0.55, 0, fk); box(1.0, 0.62, 0.55, fy, 0, 0.95, -0.62, fk); box(0.55, 0.12, 0.5, dark, 0, 0.88, 0.0, fk); box(0.55, 0.5, 0.1, dark, 0, 1.2, -0.28, fk);
  for (const x of [-0.45, 0.45]) { box(0.06, 1.35, 0.06, dark, x, 1.5, -0.55, fk).rotation.x = 0; box(0.06, 1.35, 0.06, dark, x, 1.5, 0.62, fk); box(0.09, 2.5, 0.1, steel, x * 0.8, 1.3, 1.0, fk); box(0.12, 0.05, 1.05, steel, x * 0.65, 0.16, 1.55, fk); }
  box(1.05, 0.07, 1.35, fy, 0, 2.2, 0.03, fk); box(0.9, 0.12, 0.08, steel, 0, 2.45, 1.0, fk); box(0.9, 0.35, 0.05, steel, 0, 0.4, 1.06, fk);
  const wheel = new THREE.CylinderGeometry(0.27, 0.27, 0.22, 20); for (const [x, z] of [[-0.5, 0.6], [0.5, 0.6], [-0.45, -0.6], [0.45, -0.6]]) { const w = new THREE.Mesh(wheel, mat(0x191a1c, { roughness: 0.95 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.27, z); w.castShadow = true; fk.add(w); }
  const st = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 20), dark); st.position.set(0, 1.18, 0.42); st.rotation.x = -0.9; fk.add(st); const fb = blob(2, 3, 0, 0, 0.2); scene.remove(fb); fk.add(fb);
  obstacles.push({ x0: 10.4, x1: 12.6, z0: 5.0, z1: 7.4, lv: 0 });

  // lorries outside the docks
  truck = lorry(0xd9482b); truck.position.set(6, 0, BZ + 5.2); scene.add(truck);
  const sup = lorry(0x1f6fb2); sup.position.set(-13, 0, BZ + 5.2); scene.add(sup);

  // cold room (shown when installed)
  coldRoom = new THREE.Group(); coldRoom.position.set(13, 0, -10); scene.add(coldRoom);
  box(5, 3.2, 4.5, new THREE.MeshStandardMaterial({ map: tiled(texRibs('#eef7fb', '#d3e6ef'), 8, 1), metalness: 0.35, roughness: 0.3 }), 0, 1.6, 0, coldRoom); box(1.5, 2.4, 0.1, mat(0x9fc6d8, { metalness: 0.6, roughness: 0.25 }), -1.2, 1.2, 2.28, coldRoom); box(0.08, 0.5, 0.1, dark, -0.6, 1.2, 2.36, coldRoom); box(5.04, 0.16, 4.54, mat(0x1f6fb2), 0, 3.0, 0, coldRoom);
  sign('❄ COLD ROOM 2–8°C', 2.4, 0.5, '#1f6fb2', 0.95, 2.4, 2.27, 0, '#fff', coldRoom); coldRoom.visible = false;

  // small things that make it feel used
  for (const [x, z, s] of [[-19.2, -2.9, 1.3], [15.2, -2.9, 1.2], [-19.2, -13.2, 1.3], [19.2, -13.2, 1.3], [-4.5, -13.4, 0.9], [4.7, -13.4, 0.9]]) plant(x, H, z, s);
  const red = mat(0xd3302a, { roughness: 0.35 }), cyl = new THREE.CylinderGeometry(0.1, 0.1, 0.5, 14);
  for (const [x, z] of [[-19.75, -5], [-19.75, 11.6], [19.75, 10.6]]) { const e = new THREE.Mesh(cyl, red); e.position.set(x, 1.55, z); scene.add(e); sb(0.05, 0.12, 0.05, dark, x, 1.86, z, false); sign('FIRE', 0.5, 0.22, '#d3302a', Math.sign(x) * 19.95, 2.15, z, x < 0 ? Math.PI / 2 : -Math.PI / 2); }
}

// ───────────────────────── department stations ─────────────────────────
function drawLabel(s, n) {
  const c = s.ctx, d = s.dept; c.clearRect(0, 0, 512, 160);
  c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14; c.shadowOffsetY = 5; c.fillStyle = '#fdfcf8'; rr(c, 14, 34, 484, 92, 24); c.fill(); c.shadowColor = 'transparent';
  c.fillStyle = d.color; rr(c, 14, 34, 86, 92, [24, 0, 0, 24]); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '46px system-ui,sans-serif'; c.fillText(d.icon, 58, 82);
  c.fillStyle = '#18212e'; let fs = 44; c.font = '700 ' + fs + 'px system-ui,sans-serif'; while (c.measureText(d.name).width > 372 && fs > 22) { fs -= 2; c.font = '700 ' + fs + 'px system-ui,sans-serif'; }
  c.fillText(d.name, 299, 82);
  if (n > 0) { c.fillStyle = '#fff'; c.beginPath(); c.arc(474, 36, 35, 0, 7); c.fill(); c.fillStyle = '#e23b34'; c.beginPath(); c.arc(474, 36, 30, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 32px system-ui,sans-serif'; c.fillText(n > 99 ? '99+' : String(n), 474, 38); }
  s.tex.needsUpdate = true; s.n = n;
}
function screenTex(color, k) {
  const [c, t] = canvasTex(256, 160); c.fillStyle = '#f5f8fb'; c.fillRect(0, 0, 256, 160); c.fillStyle = color; c.fillRect(0, 0, 256, 24); c.fillStyle = '#dbe3ea'; c.fillRect(0, 24, 54, 136);
  c.fillStyle = '#9fb0be'; for (let i = 0; i < 6; i++) c.fillRect(8, 36 + i * 19, 26 + ((i * 13 + k * 7) % 14), 6);
  if (k % 2) { c.fillStyle = color; for (let i = 0; i < 9; i++) { const h = 18 + ((i * 29 + k * 17) % 60); c.fillRect(68 + i * 20, 142 - h, 13, h); } } else for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#e8eef3' : '#fff'; c.fillRect(62, 34 + i * 17, 186, 16); c.fillStyle = '#7d8d9b'; c.fillRect(68, 39 + i * 17, 50 + ((i * 23 + k) % 40), 5); c.fillStyle = color; c.fillRect(204, 39 + i * 17, 30, 5); }
  return new THREE.MeshBasicMaterial({ map: t, color: 0xe6e6e6 });
}
function ringTex() { const [c, t] = canvasTex(256, 256), g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(0.62, 'rgba(255,255,255,.22)'); g.addColorStop(0.74, 'rgba(255,255,255,.95)'); g.addColorStop(0.81, 'rgba(255,255,255,.95)'); g.addColorStop(0.86, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); return t; }
function buildStations() {
  const topM = new THREE.MeshStandardMaterial({ map: texWood('#d3a671', '#6b4320'), roughness: 0.4 }), white = mat(0xf0efeb, { roughness: 0.5 }), dark = mat(0x262b32, { roughness: 0.45 }), seat = mat(0x39434f, { roughness: 0.9 }), metal = mat(0xaab2ba, { metalness: 0.7, roughness: 0.3 }), paper = mat(0xfdfdfb), rt = ringTex();
  const cup = new THREE.CylinderGeometry(0.04, 0.034, 0.1, 14);
  DEPTS.forEach((d, k) => {
    const y = d.lv ? H : 0, g = new THREE.Group(); g.position.set(d.x, y, d.z); scene.add(g);
    // the desk sits "behind" the standing spot; upstairs desks face the hall, dock desks face inward
    const back = d.lv === 1 || d.id === 'billing' || d.id === 'brand' ? -1 : (d.id === 'ops' ? 0 : 1), bk = back || 1;
    const dz = back * 1.5, dx = d.id === 'ops' ? 1.6 : 0, X = d.x + dx, Z = d.z + dz, accent = mat(d.color, { roughness: 0.55 });
    box(2.5, 0.07, 1.05, topM, X, y + 0.78, Z); sb(2.4, 0.6, 0.04, white, X, y + 0.42, Z - bk * 0.42); sb(2.4, 0.07, 0.05, accent, X, y + 0.68, Z - bk * 0.425, false);
    for (const s of [-1, 1]) sb(0.05, 0.75, 0.94, dark, X + 1.17 * s, y + 0.375, Z); sb(0.45, 0.6, 0.6, white, X + 0.86, y + 0.4, Z + bk * 0.1); for (const q of [0.25, 0.44, 0.62]) sb(0.16, 0.02, 0.02, metal, X + 0.86, y + q, Z + bk * 0.41, false);
    // monitor faces the visitor so the screen is visible from the aisle
    sb(0.82, 0.52, 0.04, dark, X - 0.42, y + 1.23, Z + bk * 0.12); plane(0.77, 0.47, screenTex(d.color, k), X - 0.42, y + 1.23, Z + bk * 0.12 - bk * 0.023, bk > 0 ? Math.PI : 0);
    sb(0.06, 0.2, 0.05, metal, X - 0.42, y + 0.9, Z + bk * 0.14); sb(0.28, 0.02, 0.2, metal, X - 0.42, y + 0.825, Z + bk * 0.12); sb(0.46, 0.025, 0.16, dark, X - 0.42, y + 0.83, Z - bk * 0.2, false);
    for (let i = 0; i < 4; i++) sb(0.3, 0.035, 0.22, i % 2 ? paper : accent, X + 0.62 + (i % 2) * 0.02, y + 0.835 + i * 0.035, Z, true, 0, i * 0.09); const cu = new THREE.Mesh(cup, accent); cu.position.set(X + 0.2, y + 0.865, Z - 0.05); scene.add(cu);
    // chair
    const cx = X, cz = Z + bk * 1.05; if (d.lv || back === -1) { sb(0.5, 0.09, 0.48, seat, cx, y + 0.48, cz); sb(0.46, 0.55, 0.08, seat, cx, y + 0.86, cz + bk * 0.25); sb(0.06, 0.4, 0.06, metal, cx, y + 0.25, cz); for (const a of [0, 1.05, 2.1]) sb(0.52, 0.04, 0.05, dark, cx, y + 0.05, cz, false, 0, a); }
    blob(3.3, 1.9, X, y, Z);
    obstacles.push({ x0: X - 1.3, x1: X + 1.3, z0: Z - 0.6, z1: Z + 0.6, lv: d.lv });
    if (d.lv) { // office bay: coloured wall panel, name, side screens
      sb(3.9, 2.0, 0.05, accent, d.x, y + 1.35, -BZ + 0.05, false); sb(3.7, 1.55, 0.06, mat(0xfaf8f3), d.x, y + 1.3, -BZ + 0.06, false);
      const pt = screenTex(d.color, k + 1); plane(1.5, 0.94, pt, d.x - 0.85, y + 1.42, -BZ + 0.1); plane(1.5, 0.94, screenTex(d.color, k + 4), d.x + 0.85, y + 1.42, -BZ + 0.1);
      if (d.x > -15) { sb(0.05, 1.25, 2.6, mat(0xdfe5e6), d.x - 2.3, y + 0.63, -BZ + 1.4); sb(0.07, 0.05, 2.62, metal, d.x - 2.3, y + 1.27, -BZ + 1.4, false); obstacles.push({ x0: d.x - 2.33, x1: d.x - 2.27, z0: -BZ, z1: -BZ + 2.35, lv: 1 }); }
    }
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: rt, color: d.color, transparent: true, depthWrite: false })); ring.renderOrder = 3;
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    const [ctx, tex] = canvasTex(512, 160);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false, fog: false })); label.scale.set(3.2, 1, 1); label.position.set(0, 2.85, 0); label.renderOrder = 10; g.add(label);
    const s = { dept: d, group: g, ctx, tex, label, ring, staff: [], n: -1, sx: dx, sz: dz + bk * 0.95, ry: bk === 1 ? Math.PI : 0 };
    stations[d.id] = s; drawLabel(s, 0);
  });
}
export function setBadge(id, n) { const s = stations[id]; if (s && s.n !== n) drawLabel(s, n); }
const SHIRTS = [0x7fa8cf, 0x5fa58c, 0xc96a5c, 0xe0b063, 0x8d7ab0, 0xe8e4da], SKINS = [0xc68642, 0xe0ac69, 0x8d5524, 0xf1c27d];
export function setStaff(id, n) {
  const s = stations[id]; if (!s) return; n = Math.min(n, 3);
  while (s.staff.length > n) { const h = s.staff.pop(); s.group.remove(h); anim.splice(anim.indexOf(h), 1); }
  while (s.staff.length < n) {
    const i = s.staff.length, k = (id.length * 3 + i * 5) % 6, h = human(s.dept.lv ? SHIRTS[k] : 0x5b6b7a, 0x2b3240, SKINS[(k + i) % 4], [0x1b1512, 0x2a1a12, 0x120f10][(k + i) % 3], s.dept.lv ? { badge: s.dept.color, long: (k + i) % 2 === 0 } : { vest: 0xd8ec2f, long: (k + i) % 3 === 0 }); h.userData.work = true;
    h.position.set(s.sx + (i - 0.5) * 0.9, 0, s.sz); h.rotation.y = s.ry; s.group.add(h); s.staff.push(h); anim.push(h);
  }
}
export function setStockFill(f) { if (cartons) { cartons.count = Math.max(0, Math.min(cartonTotal, Math.round(f * cartonTotal))); } }
export function setCold(v) { if (coldRoom.visible !== v) { coldRoom.visible = v; if (v) obstacles.push({ x0: 10.3, x1: 15.7, z0: -12.5, z1: -7.5, lv: 0 }); } }
export function truckGo() { if (truckT < 0) truckT = 0; }
export function setFirm(name) {
  const c = firmCtx; c.fillStyle = '#17685a'; c.fillRect(0, 0, 2048, 256); c.fillStyle = '#f2b90c'; c.fillRect(0, 238, 2048, 18);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = 130; c.font = 'bold ' + fs + 'px system-ui,sans-serif';
  const t = '✚ ' + name.toUpperCase(); while (c.measureText(t).width > 1960 && fs > 40) { fs -= 4; c.font = 'bold ' + fs + 'px system-ui,sans-serif'; }
  c.fillText(t, 1024, 120); firmTex.needsUpdate = true;
}

// ───────────────────────── movement ─────────────────────────
const R = 0.38;
function blocked(x, z, lv) {
  for (const o of obstacles) {
    if (o.lv !== lv && !(o.lv === 2 && lv !== 1)) continue;
    if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return true;
  }
  return false;
}
function canStand(x, z, ox, oz) {
  if (P.lv === 2) { // on the stairs
    return x > RAMP.x0 + R && x < RAMP.x1 - R && z > RAMP.z0 - 1 && z < RAMP.z1 + 1;
  }
  if (P.lv === 0) {
    if (x < -BX + R || x > BX - R || z < -BZ + R || z > BZ - R) return false;
    const inRamp = x > RAMP.x0 - R && x < RAMP.x1 + R && z > RAMP.z0 - R && z < RAMP.z1;
    if (inRamp) return oz >= RAMP.z1 - 0.05 && x > RAMP.x0 + R && x < RAMP.x1 - R; // only from the bottom step
    return !blocked(x, z, 0);
  }
  // mezzanine
  if (x < -BX + R || x > BX - R || z < -BZ + R) return false;
  if (z > MEZZ_Z - 0.45) return x > RAMP.x0 + R && x < RAMP.x1 - R; // only the stair opening
  return !blocked(x, z, 1);
}
function settle() {
  const inRamp = P.x > RAMP.x0 && P.x < RAMP.x1 && P.z > RAMP.z0 && P.z < RAMP.z1;
  if (P.lv === 2) { if (P.z >= RAMP.z1) P.lv = 0; else if (P.z <= RAMP.z0) P.lv = 1; }
  else if (inRamp) P.lv = 2;
  P.y = P.lv === 1 ? H : P.lv === 0 ? 0 : H * Math.max(0, Math.min(1, (RAMP.z1 - P.z) / (RAMP.z1 - RAMP.z0)));
}
export function teleport(id) {
  const d = stations[id].dept; P.x = d.x; P.z = d.z; P.lv = d.lv; P.y = d.lv ? H : 0;
  cam.yaw = id === 'ops' ? -Math.PI / 2 : id === 'purchase' || id === 'dispatch' ? Math.PI : 0; P.face = cam.yaw + Math.PI; cam.pitch = d.lv ? 0.27 : 0.36; cam.snap = true;
}
export function nearest() {
  let best = null, bd = 2.3;
  const lv = P.lv === 2 ? -1 : P.lv;
  for (const id in stations) { const d = stations[id].dept; if (d.lv !== lv) continue; const dist = Math.hypot(d.x - P.x, d.z - P.z); if (dist < bd) { bd = dist; best = d; } }
  return best;
}
// ───────────────────────── guide: floor path + arrow to a desk ─────────────────────────
let guideId = null, guideArrow, chevrons, guidePath = [], guideT = 9, guideDist = 0;
const CHEV = 60, STAIR_BOT = { x: 17.5, z: RAMP.z1 + 0.6 }, STAIR_TOP = { x: 17.5, z: RAMP.z0 - 0.7 };
function buildGuide() {
  const sh = new THREE.Shape(); sh.moveTo(0, 0.32); sh.lineTo(0.3, -0.05); sh.lineTo(0.16, -0.05); sh.lineTo(0, 0.13); sh.lineTo(-0.16, -0.05); sh.lineTo(-0.3, -0.05); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); // tip points +z
  chevrons = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }), CHEV);
  chevrons.count = 0; chevrons.frustumCulled = false; chevrons.renderOrder = 5; scene.add(chevrons);
  guideArrow = new THREE.Group();
  const am = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 4), am); cone.rotation.x = Math.PI; guideArrow.add(cone);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.22), am); stem.position.y = 0.65; guideArrow.add(stem);
  guideArrow.visible = false; scene.add(guideArrow);
}
// walkable test for path search (same rules as the player, slightly wider margin)
function free(x, z, lv) {
  const m = 0.45;
  if (x < -BX + m || x > BX - m || z < -BZ + m) return false;
  if (lv === 0) { if (z > BZ - m) return false; if (x > RAMP.x0 - m && x < RAMP.x1 + m && z > RAMP.z0 && z < RAMP.z1) return false; }
  else if (z > MEZZ_Z - 0.45) return false;
  for (const o of obstacles) { if (o.lv !== lv) continue; if (x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m) return false; }
  return true;
}
function findPath(ax, az, bx, bz, lv) {
  const S0 = 0.5, W = Math.round((BX * 2) / S0), Hh = Math.round((BZ * 2) / S0);
  const cell = (x, z) => [Math.max(0, Math.min(W - 1, Math.floor((x + BX) / S0))), Math.max(0, Math.min(Hh - 1, Math.floor((z + BZ) / S0)))];
  const cx = (i) => -BX + (i + 0.5) * S0, cz = (j) => -BZ + (j + 0.5) * S0;
  const [si, sj] = cell(ax, az), [gi, gj] = cell(bx, bz);
  const prev = new Int32Array(W * Hh).fill(-2), q = [si + sj * W]; prev[q[0]] = -1;
  let found = -1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % W, j = (c / W) | 0;
    if (Math.abs(i - gi) <= 1 && Math.abs(j - gj) <= 1) { found = c; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
      const n = ni + nj * W; if (prev[n] !== -2) continue;
      if (!free(cx(ni), cz(nj), lv) && !(Math.abs(ni - gi) <= 2 && Math.abs(nj - gj) <= 2)) continue;
      if (di && dj && (!free(cx(i + di), cz(j), lv) || !free(cx(i), cz(j + dj), lv))) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (found < 0) return [{ x: ax, z: az }, { x: bx, z: bz }];
  const pts = []; for (let c = found; c >= 0; c = prev[c]) pts.push({ x: cx(c % W), z: cz((c / W) | 0) });
  pts.reverse(); pts[0] = { x: ax, z: az }; pts.push({ x: bx, z: bz });
  // drop points we can see past (line of sight on the grid)
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25); for (let k = 1; k < n; k++) { const t = k / n; if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, lv)) return false; } return true; };
  const out = [pts[0]]; let k = 0;
  while (k < pts.length - 1) { let f = pts.length - 1; while (f > k + 1 && !clear(pts[k], pts[f])) f--; out.push(pts[f]); k = f; }
  return out;
}
export function setGuide(id) { if (id !== guideId) { guideId = id; guideT = 9; } }
export const guideInfo = () => (guideId ? { id: guideId, dist: guideDist, other: guideLv() !== P.lv && P.lv !== 2, path: guidePath } : null);
const guideLv = () => (guideId ? stations[guideId].dept.lv : 0);
function updateGuide(dt, t) {
  if (!guideId) { chevrons.count = 0; guideArrow.visible = false; return; }
  const d = stations[guideId].dept, ty = d.lv ? H : 0;
  guideArrow.visible = true; guideArrow.position.set(d.x, ty + 3.9 + Math.sin(t * 4) * 0.18, d.z); guideArrow.rotation.y = t * 1.5;
  guideT += dt;
  if (guideT > 0.4) {
    guideT = 0;
    let path, y;
    if (P.lv === 2) { const end = d.lv ? STAIR_TOP : STAIR_BOT; path = [{ x: P.x, z: P.z }, end]; y = null; }
    else if (P.lv === d.lv) { path = findPath(P.x, P.z, d.x, d.z, P.lv); y = ty; }
    else { const end = P.lv === 0 ? STAIR_BOT : STAIR_TOP; path = findPath(P.x, P.z, end.x, end.z, P.lv); path.push(P.lv === 0 ? { x: 17.5, z: RAMP.z1 - 1.5 } : { x: 17.5, z: RAMP.z0 + 1.5 }); y = P.lv ? H : 0; }
    guidePath = path.map((p) => ({ ...p, y: y === null || (p.z > RAMP.z0 && p.z < RAMP.z1 && p.x > RAMP.x0 && p.x < RAMP.x1) ? H * Math.max(0, Math.min(1, (RAMP.z1 - p.z) / (RAMP.z1 - RAMP.z0))) : y }));
    guideDist = Math.hypot(d.x - P.x, d.z - P.z) + (P.lv !== d.lv && P.lv !== 2 ? 12 : 0);
  }
  // lay chevrons along the path, skipping the first metre and the last 1.2 m (the desk ring)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  let n = 0;
  const near = P.lv === d.lv && Math.hypot(d.x - P.x, d.z - P.z) < 2.2;
  if (!near) {
    let total = 0; const segs = [];
    for (let i = 0; i < guidePath.length - 1; i++) { const a = guidePath[i], b = guidePath[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z); if (len > 0.01) { segs.push({ a, b, len, s0: total }); total += len; } }
    const end = total - (P.lv === d.lv ? 1.2 : 0);
    let si = 0;
    for (let s0 = 0.8 + ((t * 1.6) % 0.9); s0 < end && n < CHEV; s0 += 0.9) {
      while (si < segs.length - 1 && s0 > segs[si].s0 + segs[si].len) si++;
      const g = segs[si], f = (s0 - g.s0) / g.len;
      q.setFromAxisAngle(up, Math.atan2(g.b.x - g.a.x, g.b.z - g.a.z));
      pos.set(g.a.x + (g.b.x - g.a.x) * f, g.a.y + (g.b.y - g.a.y) * f + 0.04, g.a.z + (g.b.z - g.a.z) * f);
      m4.compose(pos, q, sc); chevrons.setMatrixAt(n++, m4);
    }
  }
  chevrons.count = n; chevrons.instanceMatrix.needsUpdate = true;
}

export const stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio: renderer.getPixelRatio() });
export const floorName = () => (P.lv === 1 ? '1st Floor · Offices' : P.lv === 2 ? 'Stairs' : 'Ground Floor · Godown');

// ───────────────────────── init / frame ─────────────────────────
export function initWorld(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfe0ea); scene.fog = new THREE.Fog(0xdfe3dc, 55, 170);
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 420);
  environment();
  scene.add(new THREE.HemisphereLight(0xf3f8ff, 0xa39a8c, 0.95));
  const sun = new THREE.DirectionalLight(0xffe6c2, 2.3); sun.position.set(-16, 30, 20); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -27; sc.right = 27; sc.top = 24; sc.bottom = -24; sc.far = 80; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5; scene.add(sun);
  for (const x of [-12, 0, 12]) { const pl = new THREE.PointLight(0xffecd0, 34, 17, 1.5); pl.position.set(x, 3.7, -7.5); scene.add(pl); }
  build(); buildStations(); flushBoxes(); buildGuide();
  player = human(0xf4f1ea, 0x2b3a55, 0xc98f62, 0x1b1512, { badge: 0x17685a });
  scene.add(player); clock = new THREE.Clock();
  const fit = () => { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  window.addEventListener('resize', fit); fit();
  // camera control: drag to look, wheel to zoom
  let drag = false;
  canvas.addEventListener('pointerdown', (e) => { drag = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', () => { drag = false; });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; cam.yaw -= e.movementX * 0.0055; cam.pitch = Math.max(0.05, Math.min(1.25, cam.pitch + e.movementY * 0.004)); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(3.5, Math.min(16, cam.dist + e.deltaY * 0.01)); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// slower computers: draw fewer pixels instead of dropping frames
let slow = 0, seen = 0, ratio = 0;
function adapt(dt) {
  if (document.hidden || ++seen < 90) return;
  slow = slow * 0.97 + dt * 0.03; if (seen < 200) return;
  if (slow > 0.03) { const cur = ratio || renderer.getPixelRatio(); if (cur > 1) { ratio = Math.max(1, cur * 0.8); renderer.setPixelRatio(ratio); renderer.setSize(window.innerWidth, window.innerHeight, false); } seen = 0; slow = 0; }
}
let intro = true, tick = false;
export function endIntro() { intro = false; cam.snap = true; }
const v3 = new THREE.Vector3();
export function frame(keys, frozen) {
  const dt = Math.min(0.05, clock.getDelta());
  let mx = 0, mz = 0;
  if (!frozen) {
    if (keys.KeyW || keys.ArrowUp) mz += 1; if (keys.KeyS || keys.ArrowDown) mz -= 1;
    if (keys.KeyD) mx += 1; if (keys.KeyA) mx -= 1;
    if (keys.ArrowLeft || keys.KeyQ) cam.yaw += dt * 2.2; if (keys.ArrowRight) cam.yaw -= dt * 2.2;
  }
  P.moving = !!(mx || mz);
  if (P.moving) {
    const l = Math.hypot(mx, mz), sp = (keys.ShiftLeft || keys.ShiftRight ? 9.5 : 5.6) * (P.lv === 2 ? 0.7 : 1);
    // camera looks along (-sin yaw, -cos yaw); forward = that, right = perpendicular
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = -fz, rz = fx;
    const dx = ((fx * mz + rx * mx) / l) * sp * dt, dz = ((fz * mz + rz * mx) / l) * sp * dt;
    const ox = P.x, oz = P.z;
    if (canStand(P.x + dx, P.z, ox, oz)) P.x += dx;
    if (canStand(P.x, P.z + dz, ox, oz)) P.z += dz;
    settle();
    const tf = Math.atan2(dx, dz); let d = tf - P.face; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; P.face += d * Math.min(1, dt * 12);
  }
  player.position.set(P.x, P.y, P.z); player.userData.baseY = P.y; player.rotation.y = P.face;
  animate(player, dt, P.moving, keys.ShiftLeft || keys.ShiftRight ? 1.3 : 1);
  for (const h of anim) animate(h, dt, false);
  const t = clock.elapsedTime;
  for (const id in stations) { const s = stations[id]; s.ring.scale.setScalar(1 + Math.sin(t * 3 + s.dept.x) * 0.06); 
    // labels keep a readable size on screen, and the other floor's stay out of the way unless something is waiting there
    const other = P.lv !== 2 && s.dept.lv !== P.lv, L = s.label; L.visible = !other || s.n > 0; L.material.opacity = other ? 0.6 : 1;
    const f = Math.max(0.3, Math.min(1.15, camera.position.distanceTo(v3.set(s.dept.x, (s.dept.lv ? H : 0) + 2.8, s.dept.z)) / 13)) * (other ? 0.75 : 1); L.scale.set(3.2 * f, f, 1); L.position.y = 2.75 + Math.sin(t * 1.5 + s.dept.x) * 0.04; }
  updateGuide(dt, t);
  if (truckT >= 0) { truckT += dt; const k = truckT < 2 ? truckT / 2 : truckT < 3 ? 1 : Math.max(0, 1 - (truckT - 3) / 2); truck.position.x = 6 + k * k * 38; if (truckT > 5) { truckT = -1; truck.position.x = 6; } }
  // camera
  const ty = P.y + 1.5, cp = Math.cos(cam.pitch);
  let cx = P.x + Math.sin(cam.yaw) * cp * cam.dist, cz = P.z + Math.cos(cam.yaw) * cp * cam.dist, cy = ty + Math.sin(cam.pitch) * cam.dist;
  cx = Math.max(-BX + 0.4, Math.min(BX - 0.4, cx)); cz = Math.max(-BZ + 0.4, Math.min(BZ + 9, cz)); cy = Math.min(9.4, cy);
  if (P.lv === 0 && (P.z < MEZZ_Z + 1 || cz < MEZZ_Z)) cy = Math.min(cy, H - 0.55);     // stay under the slab
  if (P.lv === 0 && P.z < -1.2) cz = Math.min(cz, -0.55);                               // and in front of the racks
  if (P.lv === 0 && P.z > 6.3 && cx > -17.6 && cx < 3.6) cz = Math.max(cz, 6.45);
  if (P.lv === 1 && cz > MEZZ_Z) cy = Math.max(cy, H + 1.6);
  v3.set(cx, cy, cz); camera.position.lerp(v3, cam.snap ? 1 : Math.min(1, dt * 10)); cam.snap = false; camera.lookAt(P.x, ty, P.z);
  for (const p of pillars) { // a pillar between the camera and the player is not drawn
    const ax = camera.position.x, az = camera.position.z, dx = P.x - ax, dz = P.z - az, k = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1)));
    p.c.visible = intro || P.lv === 1 || k >= 1 || Math.hypot(ax + dx * k - p.x, az + dz * k - p.z) > 0.75;
  }
  if (intro) { // slow sweep over the warehouse behind the start screen
    const a = 0.62 + Math.sin(t * 0.09) * 0.2; camera.position.set(1 + Math.sin(a) * 18, 7.6, 1 + Math.cos(a) * 18); camera.lookAt(1, 2.6, -2);
  }
  if (intro) for (const id in stations) stations[id].label.visible = false;
  adapt(dt); renderer.shadowMap.needsUpdate = (tick = !tick) || cam.snap; renderer.render(scene, camera);
  return dt;
}
