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

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
function box(w, h, d, m, x, y, z, parent = scene, shadow = true) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b;
}
function wall(w, h, m, x, y, z, ry) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; scene.add(p); return p;
}
function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return [c.getContext('2d'), t];
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ───────────────────────── humanoid ─────────────────────────
function human(shirt, pants, skin = 0xc68642, hair = 0x1b1b1b) {
  const g = new THREE.Group();
  const ms = mat(shirt), mp = mat(pants), mk = mat(skin), mh = mat(hair), shoe = mat(0x222222);
  const torso = box(0.5, 0.62, 0.27, ms, 0, 1.08, 0, g);
  box(0.52, 0.12, 0.29, mp, 0, 0.76, 0, g);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), mk); head.position.set(0, 1.6, 0); head.castShadow = true; g.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mh); hr.position.set(0, 1.62, -0.012); g.add(hr);
  box(0.09, 0.09, 0.09, mk, 0, 1.43, 0, g);
  // face: eyes so you can tell front from back
  const eye = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eye); e.position.set(0.06 * s, 1.62, 0.158); g.add(e); }
  const limb = (x, y, w, len, m, foot) => {
    const piv = new THREE.Group(); piv.position.set(x, y, 0); g.add(piv);
    box(w, len, w, m, 0, -len / 2, 0, piv);
    if (foot) box(w + 0.02, 0.09, 0.26, shoe, 0, -len - 0.02, 0.05, piv); else box(w - 0.01, 0.1, w - 0.01, mk, 0, -len - 0.04, 0, piv);
    return piv;
  };
  g.userData = {
    torso, head,
    la: limb(-0.32, 1.36, 0.13, 0.52, ms), ra: limb(0.32, 1.36, 0.13, 0.52, ms),
    ll: limb(-0.13, 0.72, 0.17, 0.62, mp, true), rl: limb(0.13, 0.72, 0.17, 0.62, mp, true), t: Math.random() * 10,
  };
  return g;
}
function animate(g, dt, moving, speed = 1) {
  const u = g.userData; u.t += dt * (moving ? 9 * speed : 1.6);
  const s = moving ? Math.sin(u.t) * 0.7 : 0;
  u.ll.rotation.x = s; u.rl.rotation.x = -s; u.la.rotation.x = -s * 0.8; u.ra.rotation.x = s * 0.8;
  if (!moving) { u.la.rotation.z = 0.06 + Math.sin(u.t) * 0.02; u.ra.rotation.z = -0.06 - Math.sin(u.t) * 0.02; u.torso.scale.y = 1 + Math.sin(u.t) * 0.012; }
  g.position.y = (g.userData.baseY || 0) + (moving ? Math.abs(Math.sin(u.t)) * 0.04 : 0);
}

// ───────────────────────── building ─────────────────────────
function build() {
  const floorM = mat(0x8d9299, { roughness: 0.95 }), wallM = mat(0xe9e6df), bandM = mat(0x1e4f8f), slabM = mat(0xb9bec6), steel = mat(0x30507a, { metalness: 0.4, roughness: 0.5 });
  // outside
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(0x6f7f63)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
  box(60, 0.04, 14, mat(0x55585e), 0, -0.01, BZ + 7, scene, false);
  // floor
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2, BZ * 2), floorM); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
  const yel = new THREE.MeshBasicMaterial({ color: 0xf2c200 });
  for (const [w, d, x, z] of [[30, 0.12, -3, 7.6], [30, 0.12, -3, -1.2], [0.12, 8.8, -18, 3.2], [0.12, 8.8, 12, 3.2], [4.4, 0.12, -13, 12.4], [4.4, 0.12, 6, 12.4]]) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d), yel); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.012, z); scene.add(l);
  }
  // walls (inward-facing planes, so the camera can look in from outside)
  const WH = 10;
  wall(BX * 2, WH, wallM, 0, WH / 2, -BZ, 0);
  wall(BZ * 2, WH, wallM, -BX, WH / 2, 0, Math.PI / 2);
  wall(BZ * 2, WH, wallM, BX, WH / 2, 0, -Math.PI / 2);
  // front wall with two dock doors (x -15..-11 and 4..8), 4.2m tall
  for (const [x0, x1] of [[-BX, -15], [-11, 4], [8, BX]]) wall(x1 - x0, WH, wallM, (x0 + x1) / 2, WH / 2, BZ, Math.PI);
  for (const x of [-13, 6]) { wall(4, WH - 4.2, wallM, x, 4.2 + (WH - 4.2) / 2, BZ, Math.PI); box(4.3, 0.25, 0.3, mat(0xf2c200), x, 4.3, BZ - 0.05); }
  // blue band
  wall(BX * 2, 1.2, bandM, 0, 0.6, -BZ + 0.02, 0);
  wall(BZ * 2, 1.2, bandM, -BX + 0.02, 0.6, 0, Math.PI / 2);
  wall(BZ * 2, 1.2, bandM, BX - 0.02, 0.6, 0, -Math.PI / 2);
  // roof + trusses + lights
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2, BZ * 2), mat(0xcfd4da)); roof.rotation.x = Math.PI / 2; roof.position.y = WH; scene.add(roof);
  const tube = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let x = -15; x <= 15; x += 10) {
    box(0.18, 0.35, BZ * 2, steel, x, WH - 0.5, 0, scene, false);
    for (const z of [-8, 0, 8]) box(2.4, 0.08, 0.3, tube, x, WH - 0.9, z, scene, false);
  }
  // mezzanine slab, columns, railing
  box(BX * 2, 0.3, BZ + MEZZ_Z, slabM, 0, H - 0.15, (-BZ + MEZZ_Z) / 2);
  for (let x = -18; x <= 14; x += 8) for (const z of [-2.4, -8]) box(0.35, H - 0.3, 0.35, steel, x, (H - 0.3) / 2, z);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2 });
  box(BX + RAMP.x0, 1.0, 0.05, glass, (-BX + RAMP.x0) / 2, H + 0.55, MEZZ_Z - 0.1, scene, false);
  box(BX + RAMP.x0, 0.07, 0.09, steel, (-BX + RAMP.x0) / 2, H + 1.08, MEZZ_Z - 0.1, scene, false);
  box(BX - RAMP.x1, 1.0, 0.05, glass, (BX + RAMP.x1) / 2, H + 0.55, MEZZ_Z - 0.1, scene, false);
  // mezzanine carpet
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(BX * 2 - 0.4, BZ + MEZZ_Z - 0.4), mat(0x3b4a63)); carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, H + 0.012, (-BZ + MEZZ_Z) / 2); carpet.receiveShadow = true; scene.add(carpet);
  // stairs
  const steps = 18, run = (RAMP.z1 - RAMP.z0) / steps, rise = H / steps, sw = RAMP.x1 - RAMP.x0, stepM = mat(0x59606b);
  for (let i = 0; i < steps; i++) box(sw, rise * (i + 1), run, stepM, (RAMP.x0 + RAMP.x1) / 2, (rise * (i + 1)) / 2, RAMP.z1 - run * (i + 0.5));
  const len = Math.hypot(RAMP.z1 - RAMP.z0, H), ang = Math.atan2(H, RAMP.z1 - RAMP.z0);
  for (const x of [RAMP.x0, RAMP.x1]) { const r = box(0.07, 0.07, len, mat(0xf2c200), x, H / 2 + 1.0, (RAMP.z0 + RAMP.z1) / 2, scene, false); r.rotation.x = ang; }
  // big arrow sign for the stairs
  const [sc, st] = canvasTex(512, 128); sc.fillStyle = '#1e4f8f'; sc.fillRect(0, 0, 512, 128); sc.fillStyle = '#fff'; sc.font = 'bold 54px system-ui,sans-serif'; sc.textAlign = 'center'; sc.textBaseline = 'middle'; sc.fillText('▲ OFFICES · 1st FLOOR', 256, 66);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ map: st })); sign.position.set(17.5, 3.1, 9.4); sign.rotation.y = Math.PI; scene.add(sign);
  const sign2 = sign.clone(); sign2.position.set(BX - 0.05, 6.4, 3); sign2.rotation.y = -Math.PI / 2; scene.add(sign2);
  // firm name board on the back wall above the offices
  [firmCtx, firmTex] = canvasTex(2048, 256);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.75), new THREE.MeshBasicMaterial({ map: firmTex })); board.position.set(0, 8.3, -BZ + 0.06); scene.add(board);

  obstacles.push({ x0: RAMP.x0 - 0.15, x1: RAMP.x0 + 0.05, z0: RAMP.z0, z1: RAMP.z1, lv: 2 }); // stair side rail

  // racks (ground floor, open area)
  const up = mat(0x1e4f8f, { metalness: 0.3 }), beam = mat(0xe86a17, { metalness: 0.3 }), slots = [];
  for (const z of [0.6, 5.2]) {
    const x0 = -17, x1 = 3;
    for (let x = x0; x <= x1; x += 2.5) for (const dz of [-0.7, 0.7]) box(0.1, 5.2, 0.1, up, x, 2.6, z + dz);
    for (const y of [0.25, 1.85, 3.45]) {
      box(x1 - x0, 0.1, 1.5, beam, (x0 + x1) / 2, y, z);
      for (let x = x0 + 0.65; x < x1; x += 1.25) for (const dz of [-0.36, 0.36]) slots.push([x, y + 0.48, z + dz]);
    }
    obstacles.push({ x0: x0 - 0.2, x1: x1 + 0.2, z0: z - 0.85, z1: z + 0.85, lv: 0 });
  }
  cartonTotal = slots.length;
  cartons = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.85, 0.62), mat(0xffffff), cartonTotal);
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), pal = [0xc9a16b, 0xb98c56, 0xd8b98a, 0xe9e2d0, 0x9ec3e6, 0xf2b6b6, 0xbfe3b4];
  // shuffle so stock fills the racks evenly
  for (let i = slots.length - 1; i > 0; i--) { const j = (i * 7919 + 13) % (i + 1); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  slots.forEach((s, i) => { m4.setPosition(s[0], s[1], s[2]); cartons.setMatrixAt(i, m4); cartons.setColorAt(i, col.setHex(pal[i % pal.length])); });
  cartons.castShadow = true; cartons.receiveShadow = true; cartons.count = 0; scene.add(cartons);

  // pallets + forklift near docks
  const wood = mat(0xa9824f), crt = mat(0xc9a16b);
  for (const [x, z] of [[-16.5, 12], [-9.5, 12.2], [9.6, 12], [2.4, 12.3]]) { box(1.3, 0.16, 1.1, wood, x, 0.08, z); box(1.1, 0.8, 0.9, crt, x, 0.56, z); box(0.9, 0.6, 0.8, crt, x, 1.26, z); obstacles.push({ x0: x - 0.7, x1: x + 0.7, z0: z - 0.6, z1: z + 0.6, lv: 0 }); }
  const fk = new THREE.Group(); fk.position.set(11.5, 0, 6.2); fk.rotation.y = 0.6; scene.add(fk);
  box(1.1, 0.7, 1.9, mat(0xf2c200), 0, 0.6, 0, fk); box(1.0, 1.0, 0.08, mat(0x222222), 0, 1.5, -0.5, fk); box(1.1, 0.06, 1.1, mat(0x222222), 0, 2.0, -0.1, fk);
  box(0.08, 2.4, 0.08, mat(0x333333), -0.35, 1.2, 1.0, fk); box(0.08, 2.4, 0.08, mat(0x333333), 0.35, 1.2, 1.0, fk); box(0.12, 0.06, 1.0, mat(0x555555), -0.3, 0.2, 1.5, fk); box(0.12, 0.06, 1.0, mat(0x555555), 0.3, 0.2, 1.5, fk);
  obstacles.push({ x0: 10.4, x1: 12.6, z0: 5.0, z1: 7.4, lv: 0 });

  // truck outside the dispatch door
  truck = new THREE.Group(); truck.position.set(6, 0, BZ + 5.2); scene.add(truck);
  box(2.5, 2.6, 5.4, mat(0xf4f4f4), 0, 2.0, -0.6, truck); box(2.4, 1.9, 1.7, mat(0xe8452c), 0, 1.6, 3.0, truck); box(2.2, 0.8, 0.06, mat(0x9fd8ff), 0, 2.0, 3.86, truck);
  for (const [x, z] of [[-1.1, -2.2], [1.1, -2.2], [-1.1, 2.6], [1.1, 2.6]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 16), mat(0x1a1a1a)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.45, z); truck.add(w); }
  const sup = truck.clone(); sup.position.set(-13, 0, BZ + 5.2); scene.add(sup);

  // cold room (shown when installed)
  coldRoom = new THREE.Group(); coldRoom.position.set(13, 0, -10); scene.add(coldRoom);
  box(5, 3.2, 4.5, mat(0xdff3ff, { metalness: 0.5, roughness: 0.3 }), 0, 1.6, 0, coldRoom); box(1.2, 2.2, 0.08, mat(0x7fb7d9, { metalness: 0.6 }), -1, 1.1, 2.28, coldRoom);
  const [cc, ct] = canvasTex(256, 64); cc.fillStyle = '#0b5cab'; cc.fillRect(0, 0, 256, 64); cc.fillStyle = '#fff'; cc.font = 'bold 30px system-ui,sans-serif'; cc.textAlign = 'center'; cc.fillText('❄ COLD ROOM 2–8°C', 128, 42);
  const cs = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: ct })); cs.position.set(0.9, 2.5, 2.3); coldRoom.add(cs);
  coldRoom.visible = false;
}

// ───────────────────────── department stations ─────────────────────────
function drawLabel(s, n) {
  const c = s.ctx, d = s.dept; c.clearRect(0, 0, 512, 160);
  c.fillStyle = 'rgba(12,18,30,0.88)'; rr(c, 6, 26, 500, 108, 26); c.fill();
  c.strokeStyle = d.color; c.lineWidth = 6; rr(c, 6, 26, 500, 108, 26); c.stroke();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = 46; c.font = 'bold ' + fs + 'px system-ui,sans-serif';
  const txt = d.icon + ' ' + d.name; while (c.measureText(txt).width > 460 && fs > 24) { fs -= 2; c.font = 'bold ' + fs + 'px system-ui,sans-serif'; }
  c.fillText(txt, 256, 82);
  if (n > 0) { c.fillStyle = '#ef4444'; c.beginPath(); c.arc(470, 36, 32, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 36px system-ui,sans-serif'; c.fillText(n > 99 ? '99+' : String(n), 470, 38); }
  s.tex.needsUpdate = true; s.n = n;
}
function buildStations() {
  const deskM = mat(0x8a6642), dark = mat(0x23272f), scr = new THREE.MeshBasicMaterial({ color: 0x7fd0ff });
  for (const d of DEPTS) {
    const y = d.lv ? H : 0, g = new THREE.Group(); g.position.set(d.x, y, d.z); scene.add(g);
    // the desk sits "behind" the standing spot; upstairs desks face the hall, dock desks face inward
    const back = d.lv === 1 || d.id === 'billing' || d.id === 'brand' ? -1 : (d.id === 'ops' ? 0 : 1);
    const dz = back * 1.5, dx = d.id === 'ops' ? 1.6 : 0;
    box(2.4, 0.08, 1.0, deskM, dx, 0.78, dz, g); box(2.3, 0.74, 0.06, dark, dx, 0.37, dz + (back || 1) * 0.4, g);
    box(0.06, 0.74, 0.9, dark, dx - 1.1, 0.37, dz, g); box(0.06, 0.74, 0.9, dark, dx + 1.1, 0.37, dz, g);
    box(0.7, 0.45, 0.05, dark, dx - 0.4, 1.2, dz + (back || 1) * 0.15, g); const sc = box(0.64, 0.39, 0.02, scr, dx - 0.4, 1.2, dz + (back || 1) * 0.15 - (back || 1) * 0.035, g, false); sc.material = scr;
    box(0.05, 0.2, 0.05, dark, dx - 0.4, 0.9, dz + (back || 1) * 0.15, g);
    box(0.5, 0.3, 0.35, mat(d.color), dx + 0.6, 0.97, dz, g);
    obstacles.push({ x0: d.x + dx - 1.3, x1: d.x + dx + 1.3, z0: d.z + dz - 0.6, z1: d.z + dz + 0.6, lv: d.lv });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 40), new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    const [ctx, tex] = canvasTex(512, 160);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); label.scale.set(3.4, 1.06, 1); label.position.set(0, 2.95, 0); label.renderOrder = 10; g.add(label);
    const s = { dept: d, group: g, ctx, tex, label, ring, staff: [], n: -1, sx: dx, sz: dz + (back || 1) * 0.95, ry: back === 1 || back === 0 ? Math.PI : 0 };
    stations[d.id] = s; drawLabel(s, 0);
  }
}
export function setBadge(id, n) { const s = stations[id]; if (s && s.n !== n) drawLabel(s, n); }
const SHIRTS = [0x2e86de, 0x10ac84, 0xee5253, 0xff9f43, 0x8e44ad, 0x576574], SKINS = [0xc68642, 0xe0ac69, 0x8d5524, 0xf1c27d];
export function setStaff(id, n) {
  const s = stations[id]; if (!s) return; n = Math.min(n, 3);
  while (s.staff.length > n) { const h = s.staff.pop(); s.group.remove(h); anim.splice(anim.indexOf(h), 1); }
  while (s.staff.length < n) {
    const i = s.staff.length, k = (id.length * 3 + i * 5) % 6, h = human(SHIRTS[k], 0x2f3542, SKINS[(k + i) % 4]);
    h.position.set(s.sx + (i - 0.5) * 0.9, 0, s.sz); h.rotation.y = s.ry; s.group.add(h); s.staff.push(h); anim.push(h);
  }
}
export function setStockFill(f) { if (cartons) { cartons.count = Math.max(0, Math.min(cartonTotal, Math.round(f * cartonTotal))); } }
export function setCold(v) { if (coldRoom.visible !== v) { coldRoom.visible = v; if (v) obstacles.push({ x0: 10.3, x1: 15.7, z0: -12.5, z1: -7.5, lv: 0 }); } }
export function truckGo() { if (truckT < 0) truckT = 0; }
export function setFirm(name) {
  const c = firmCtx; c.fillStyle = '#12365f'; c.fillRect(0, 0, 2048, 256); c.fillStyle = '#f2c200'; c.fillRect(0, 236, 2048, 20);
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
  cam.yaw = d.lv === 1 || id === 'billing' || id === 'brand' ? Math.PI : id === 'ops' ? -Math.PI / 2 : 0; P.face = cam.yaw + Math.PI;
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

export const floorName = () => (P.lv === 1 ? '1st Floor · Offices' : P.lv === 2 ? 'Stairs' : 'Ground Floor · Godown');

// ───────────────────────── init / frame ─────────────────────────
export function initWorld(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0xbfd9ee); scene.fog = new THREE.Fog(0xbfd9ee, 60, 150);
  camera = new THREE.PerspectiveCamera(58, 1, 0.1, 300);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.55));
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.5); sun.position.set(-14, 30, 22); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.far = 90; sun.shadow.bias = -0.0006; scene.add(sun);
  for (const x of [-12, 0, 12]) { const pl = new THREE.PointLight(0xfff1d6, 30, 16, 1.6); pl.position.set(x, 3.6, -8); scene.add(pl); }
  build(); buildStations(); buildGuide();
  player = human(0xffffff, 0x1f3a6e, 0xd29a6a); box(0.08, 0.34, 0.02, mat(0xc0392b), 0, 1.17, 0.142, player); // tie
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
  for (const id in stations) { const s = stations[id]; s.ring.scale.setScalar(1 + Math.sin(t * 3 + s.dept.x) * 0.06); s.label.position.y = 2.95 + Math.sin(t * 1.5 + s.dept.x) * 0.05; }
  updateGuide(dt, t);
  if (truckT >= 0) { truckT += dt; const k = truckT < 2 ? truckT / 2 : truckT < 3 ? 1 : Math.max(0, 1 - (truckT - 3) / 2); truck.position.x = 6 + k * k * 38; if (truckT > 5) { truckT = -1; truck.position.x = 6; } }
  // camera
  const ty = P.y + 1.5, cp = Math.cos(cam.pitch);
  let cx = P.x + Math.sin(cam.yaw) * cp * cam.dist, cz = P.z + Math.cos(cam.yaw) * cp * cam.dist, cy = ty + Math.sin(cam.pitch) * cam.dist;
  cx = Math.max(-BX + 0.4, Math.min(BX - 0.4, cx)); cz = Math.max(-BZ + 0.4, Math.min(BZ + 9, cz)); cy = Math.min(9.4, cy);
  if (P.lv === 0 && (P.z < MEZZ_Z + 1 || cz < MEZZ_Z)) cy = Math.min(cy, H - 0.55);     // stay under the slab
  if (P.lv === 1 && cz > MEZZ_Z) cy = Math.max(cy, H + 1.6);
  v3.set(cx, cy, cz); camera.position.lerp(v3, Math.min(1, dt * 10)); camera.lookAt(P.x, ty, P.z);
  renderer.render(scene, camera);
  return dt;
}
