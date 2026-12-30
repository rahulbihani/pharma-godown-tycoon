// Boot, input, HUD and the real-time loop.
import * as W from './world.js';
import * as G from './sim.js';
import * as UI from './ui.js';
import { DAY_SECONDS, DEPTS } from './data.js';
import { icon } from './icons.js';
import { initTouch } from './touch.js';

const $ = (s) => document.querySelector(s);
const keys = {};
let started = false, paused = false, speed = 1, near = null, hudT = 0, guideOn = true;

function sync() {
  const S = G.S, p = G.pending();
  for (const d of DEPTS) { W.setBadge(d.id, p[d.id] || 0); W.setStaff(d.id, S.staff[d.id] || 0); }
  W.setStockFill(G.unitsTotal() / G.capacity()); W.setCold(S.cold);
  hud();
}
function hud() {
  const S = G.S, p = G.pending();
  $('#firm').textContent = S.firm; $('#title').textContent = G.title();
  $('#date').textContent = G.dateStr() + ' · Day ' + S.day;
  $('#cash').textContent = G.inrS(S.cash); $('#cash').className = S.cash < 0 ? 'bad' : '';
  $('#nw').textContent = G.inrS(G.netWorth());
  $('#rep').textContent = Math.round(S.rep); $('#sat').textContent = Math.round(S.sat);
  $('#f1').textContent = p.sales; $('#f2').textContent = p.billing; $('#f3').textContent = p.dispatch;
  $('#f4').textContent = p.cr + p.claims + p.tax;
  const q = G.QUESTS[S.q];
  $('#quest').innerHTML = (q ? '<small>Goal ' + (S.q + 1) + ' of ' + G.QUESTS.length + '</small>' + q[0] : '<small>All goals complete</small>You are a Pharma Baron. Keep growing!') + '<div id="guide"></div>';
  UI.adviceBox(); layout();
  W.setGuide(guideOn && q && q[2] ? q[2] : null); guideText();
  $('#pause').innerHTML = icon(paused ? 'play' : 'pause'); $('#pause').classList.toggle('on', paused);
  document.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('on', +b.dataset.sp === speed));
}
// the top bar wraps on narrow windows: keep the side columns below it
function layout() { const y = Math.max(96, $('#top').offsetHeight + 18) + 'px'; $('#left').style.top = y; $('#feed').style.top = y; $('#hud').style.setProperty('--top', y); }
window.addEventListener('resize', () => { if (started) layout(); });
function guideText() {
  const el = $('#guide'); if (!el) return;
  const g = W.guideInfo();
  if (!g) { el.innerHTML = guideOn ? '' : '<small>Path hidden · <kbd>G</kbd> to show</small>'; return; }
  const d = DEPTS.find((x) => x.id === g.id);
  el.innerHTML = icon(d.id) + '<span><b>' + d.name + '</b> · ' + (g.other ? (d.lv ? 'go up the stairs, on the right' : 'go down the stairs') : Math.max(0, Math.round(g.dist)) + ' m') + ' <small>· follow the yellow arrows · <kbd>G</kbd> hide</small></span>';
}
function feed(msg, kind) {
  const el = document.createElement('div'); el.className = 'news ' + kind; el.textContent = msg;
  $('#feed').prepend(el); while ($('#feed').children.length > 5) $('#feed').lastChild.remove();
  setTimeout(() => el.classList.add('old'), 12000);
}

function begin(fresh) {
  if (fresh) G.newGame($('#firmin').value.trim().slice(0, 40)); else if (!G.load()) G.newGame('');
  started = true; $('#start').classList.remove('show'); $('#hud').classList.add('show');
  W.setFirm(G.S.firm); W.endIntro(); sync();
  G.S.log.slice(0, 3).reverse().forEach((n) => feed(n.m, n.k));
  if (fresh) $('#help').classList.add('show');
  G.save();
}

G.onEvent((type, msg, kind) => {
  if (!started) return;
  if (type === 'news') feed(msg, kind);
  if (type === 'day') { sync(); UI.render(); }
  if (type === 'over') $('#over').classList.add('show');
});
UI.setHooks({ sync, truck: W.truckGo, go: (id, t) => { W.teleport(id); UI.openPanel(id, t); } });

function interact() { if (near && !UI.isOpen()) { UI.openPanel(near.id); for (const k in keys) keys[k] = false; } }
function closeAll() { UI.closePanel(); UI.closeDir(); $('#help').classList.remove('show'); }

window.addEventListener('keydown', (e) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
  if (e.code === 'Escape') { closeAll(); e.target.blur && typing && e.target.blur(); return; }
  if (typing || !started) return;
  if (e.code === 'Tab') { e.preventDefault(); if (!UI.isOpen()) UI.directory((id) => { W.teleport(id); UI.openPanel(id); }); return; }
  if (UI.isOpen() || UI.dirOpen()) return;
  keys[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'Enter') interact();
  else if (e.code === 'Space') { e.preventDefault(); paused = !paused; hud(); }
  else if (e.code === 'Digit1') { speed = 1; hud(); } else if (e.code === 'Digit2') { speed = 2; hud(); } else if (e.code === 'Digit3') { speed = 4; hud(); }
  else if (e.code === 'KeyN') { G.S.t = 0; G.nextDay(); }
  else if (e.code === 'KeyH') $('#help').classList.toggle('show');
  else if (e.code === 'KeyT') UI.foldAdvice();
  else if (e.code === 'KeyG') { guideOn = !guideOn; hud(); }
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

$('#newbtn').onclick = () => begin(true);
$('#contbtn').onclick = () => begin(false);
$('#helpok').onclick = () => $('#help').classList.remove('show');
$('#helpbtn').onclick = () => $('#help').classList.toggle('show');
$('#advbtn').onclick = () => { if (started) UI.openPanel('advisor'); };
$('#dirbtn').onclick = () => UI.directory((id) => { W.teleport(id); UI.openPanel(id); });
$('#pause').onclick = () => { paused = !paused; hud(); };
$('#nextday').onclick = () => { if (!G.S.over) { G.S.t = 0; G.nextDay(); } };
$('#prompt').onclick = interact;
initTouch(keys, interact);
document.querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { speed = +b.dataset.sp; hud(); }; });
$('#restart').onclick = () => { G.wipe(); location.reload(); };
// two-step reset (no confirm(): it is blocked in sandboxed frames)
let resetArm = 0;
$('#resetbtn').onclick = () => {
  const b = $('#resetbtn');
  if (Date.now() - resetArm < 4000) { G.wipe(); location.reload(); return; }
  resetArm = Date.now(); b.textContent = 'Erase save? Click again'; b.classList.add('on');
  setTimeout(() => { b.innerHTML = icon('reset'); b.classList.remove('on'); }, 4000);
};
$('#firmin').addEventListener('keydown', (e) => { if (e.code === 'Enter') begin(true); });

function loop() {
  requestAnimationFrame(loop);
  const menu = UI.isOpen() || UI.dirOpen() || $('#help').classList.contains('show');
  const dt = W.frame(keys, !started || menu);
  if (!started || G.S.over) return;
  if (!paused && !menu) {
    G.S.t += dt * speed;
    if (G.S.t >= DAY_SECONDS) { G.S.t = 0; G.nextDay(); }
  }
  $('#dayprog').style.width = ((G.S.t / DAY_SECONDS) * 100).toFixed(1) + '%';
  const n = W.nearest();
  if (n !== near) { near = n; const pr = $('#prompt'); pr.classList.toggle('show', !!n); if (n) pr.innerHTML = '<kbd>E</kbd><span>Open <b>' + n.name + '</b><small>' + n.blurb + '</small></span>'; }
  hudT += dt; if (hudT > 0.5) { hudT = 0; $('#floor').textContent = W.floorName(); guideText(); }
}

W.initWorld($('#game'));
W.setFirm('Pharma Godown Tycoon'); W.setStockFill(0.85);
UI.initUI();
document.querySelectorAll('[data-ic]').forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.ic)));
if (G.hasSave()) $('#contbtn').style.display = '';
$('#start').classList.add('show');
loop();
window.__game = { G, W, UI, begin };
