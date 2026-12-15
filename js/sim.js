// The business simulation. All state lives in S (JSON-serialisable, saved to localStorage).
import { GST, PTS_F, COMPANIES, COMPANY, PRODUCTS, MOLECULES, OWN_COST_F, SEG, NAMES, ROLES, CAMPAIGNS, TICKET_TYPES, RETURN_P, CREDIT_LIMIT } from './data.js';

export let S = null;
const KEY = 'pharma-godown-save-v1';
export const rnd = Math.random;
export const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
export const pick = (a) => a[Math.floor(rnd() * a.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => S.nid++;
const ok = (msg) => ({ ok: true, msg });
const err = (msg) => ({ ok: false, msg });

const listeners = [];
export function onEvent(f) { listeners.push(f); }
function emit(type, msg, kind) { listeners.forEach((f) => f(type, msg, kind)); }
export function news(m, k = 'info') {
  S.log.unshift({ d: S.day, m, k });
  if (S.log.length > 40) S.log.length = 40;
  emit('news', m, k);
}

// ───────────────────────── formatting ─────────────────────────
const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const inr = (v) => (v < 0 ? '-₹' : '₹') + nf.format(Math.abs(Math.round(v)));
export function inrS(v) {
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(2) + ' Cr';
  if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(2) + ' L';
  if (a >= 1e3) return s + '₹' + (a / 1e3).toFixed(1) + 'k';
  return s + '₹' + Math.round(a);
}
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
export function dateStr(day = S.day) {
  const m = Math.floor((day - 1) / 30), d = ((day - 1) % 30) + 1;
  const yr = 2026 + Math.floor((m + 3) / 12);
  return d + ' ' + MONTHS[m % 12] + ' ' + yr;
}
export const monthName = (mo) => MONTHS[mo % 12] + ' ' + (2026 + Math.floor((mo + 3) / 12));

// ───────────────────────── new game / save ─────────────────────────
export function newGame(firm) {
  const zero = () => ({ W: 0, R: 0, H: 0, M: 0, E: 0, B: 0, O: 0, T: 0 });
  S = {
    v: 1, firm: firm || 'Sanjeevani Pharma Distributors', day: 1, t: 0, mo: 0, nid: 1,
    cash: 1500000, loan: 0, rep: 50, sat: 70, aware: 0, deposits: 0,
    inv: {}, known: {}, vel: {}, dq: {}, sold: {}, lost: {},
    auth: {}, blocked: {}, pos: [], payables: [], recv: [], orders: [], invoices: [], invNo: 1,
    custs: { W: NAMES.W.slice(0, 3), R: NAMES.R.slice(0, 10), H: [], M: NAMES.M.slice(0, 3), E: [], B: [] },
    disc: 0, cpol: 'open', climit: {}, hold: {}, returns: [], mig3: 1,
    staff: Object.fromEntries(Object.keys(ROLES).map((k) => [k, 0])),
    cap: 40000, cold: false, vehicles: 1, assets: 0, mig2: 1, rentExtra: 0, shipLeft: 15, strike: 0,
    gst: { out: 0, itc: 0, credit: 0 }, dues: [], qProfit: 0,
    claimPool: [], claims: [], tickets: [],
    camps: {}, req: {}, seen: {}, app: false, brands: [], mfg: [],
    mrOffers: [], mrDeals: [], spot: [], scheme: null, season: null,
    month: { rev: 0, cogs: 0, opex: 0 }, today: { rev: 0, gp: 0, opex: 0, buy: 0 }, hist: [], pl: [],
    tot: { rev: zero(), cogs: zero() }, collected: 0, fillSum: 0, fillN: 0,
    q: 0, flags: {}, log: [], over: false,
  };
  genSpot(); genMrOffers();
  news('Drug licence (Form 20B/21B) and GSTIN approved. ' + S.firm + ' is open for business!', 'good');
  return S;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }
export function hasSave() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return false;
    S = s; migrate(); return true;
  } catch (e) { return false; }
}
// fill fields added after the first release so older saves keep loading
function migrate() {
  if (typeof S.assets !== 'number') S.assets = 0;
  S.req = S.req || {}; S.seen = S.seen || {};
  for (const k of ['E', 'B']) { S.custs[k] = S.custs[k] || []; S.tot.rev[k] = S.tot.rev[k] || 0; S.tot.cogs[k] = S.tot.cogs[k] || 0; }
  S.disc = S.disc || 0; S.cpol = S.cpol || 'open'; S.climit = S.climit || {}; S.hold = S.hold || {}; S.returns = S.returns || [];
  if (!S.mig3) { S.mig3 = 1; if (S.q > 11) S.q += 3; if (S.app && !S.custs.B.length) S.custs.B = NAMES.B.slice(0, 3); } // 3 goals were inserted at position 11
  if (!S.mig2) { S.mig2 = 1; S.cap += 15000; } // base racks grew from 25k to 40k
}
export function wipe() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

// ───────────────────────── products, prices, stock ─────────────────────────
export const prod = (pid) => PRODUCTS[pid] || S.brands.find((b) => b.id === pid);
export const pts = (p) => p.mrp * PTS_F;
export const compName = (cid) => (cid === 'own' ? 'Own brand' : COMPANY[cid] ? COMPANY[cid].name : 'Transit insurer');
export function buyPrice(pid) { const p = prod(pid); return S.auth[p.cid] ? pts(p) : pts(p) * 1.03; }
export function sellPrice(pid, seg) { const p = prod(pid); return (p.cid === 'own' ? p.mrp * SEG[seg].own : pts(p) * SEG[seg].mult) * (seg === 'B' ? 1 - S.disc / 100 : 1); }
export const stock = (pid) => (S.inv[pid] || []).reduce((a, b) => a + b.q, 0);
export function unitsTotal() { let n = 0; for (const k in S.inv) for (const b of S.inv[k]) n += b.q; return n; }
export function incomingUnits(pid) {
  let n = 0;
  for (const po of S.pos) for (const l of po.lines) if (!pid || l.pid === pid) n += l.q;
  for (const m of S.mfg) if (!pid || m.bid === pid) n += m.q;
  return n;
}
export const capacity = () => Math.round(S.cap * (1 + 0.1 * Math.min(3, S.staff.ops)));
export function invValue() { let v = 0; for (const k in S.inv) for (const b of S.inv[k]) v += b.q * b.c; return v; }
export const nearestExpiry = (pid) => { const b = S.inv[pid]; return b && b.length ? b[0].e - S.day : null; };
function addStock(pid, q, c, e) {
  if (q <= 0) return;
  (S.inv[pid] = S.inv[pid] || []).push({ q, c, e });
  S.inv[pid].sort((a, b) => a.e - b.e);
  S.known[pid] = 1;
}
function takeStock(pid, q) {
  const bs = S.inv[pid] || []; let left = q, cost = 0;
  while (left > 0 && bs.length) {
    const b = bs[0], t = Math.min(left, b.q);
    b.q -= t; left -= t; cost += t * b.c;
    if (b.q <= 0) bs.shift();
  }
  if (!bs.length) delete S.inv[pid];
  return { q: q - left, cost };
}
function record(ch, amt, cogs) {
  S.month.rev += amt; S.month.cogs += cogs; S.today.rev += amt; S.today.gp += amt - cogs;
  S.tot.rev[ch] += amt; S.tot.cogs[ch] += cogs;
}
// purchases by day, for the Analytics chart: value excl. GST, units, orders, amount on credit, value by company
function logBuy(kind, val, units, cid, credit) {
  const t = S.today; t.buy = (t.buy || 0) + val; t[kind] = (t[kind] || 0) + val; t.bu = (t.bu || 0) + units; t.bn = (t.bn || 0) + 1;
  if (credit) t.bcr = (t.bcr || 0) + credit;
  (t.bc = t.bc || {})[cid] = (t.bc[cid] || 0) + val;
}
function expense(amt) { S.cash -= amt; S.month.opex += amt; S.today.opex += amt; }
const bump = (k, d, lo = 0, hi = 100) => { S[k] = clamp(S[k] + d, lo, hi); };

// ───────────────────────── derived ─────────────────────────
export const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
export function netWorth() {
  return S.cash + invValue() + sum(S.recv, (r) => r.amt) + S.deposits + sum(S.claims, (c) => c.val) * 0.9
    + sum(S.pos, (p) => p.val) + sum(S.mfg, (m) => m.q * m.c) + S.assets
    + (S.gst.itc + S.gst.credit - S.gst.out)
    - sum(S.payables, (p) => p.amt) - S.loan - sum(S.dues, (d) => d.amt + d.fee);
}
export const authCount = () => Object.keys(S.auth).length;
export const custCount = () => sum(Object.keys(S.custs), (k) => S.custs[k].length);
export function title() {
  const a = authCount();
  if (a >= 10) return 'Super Stockist';
  if (a >= 1) return 'Distributor';
  if (custCount() >= 20) return 'Wholesaler';
  return 'Trader';
}
export const payroll = () => sum(Object.keys(ROLES), (k) => S.staff[k] * ROLES[k][1]);
export const staffTotal = () => sum(Object.keys(ROLES), (k) => S.staff[k]);
export const shipCap = () => Math.floor(S.vehicles * 15 * (S.strike > 0 ? 0.5 : 1));
export const loanLimit = () => 1000000 + Math.round(S.rep) * 20000;
export const camp = (id) => (S.camps[id] || 0) >= S.day;
export function pending() {
  let n = 0, a = 0, b = 0;
  for (const o of S.orders) { if (o.st === 'new') n++; else if (o.st === 'ok') a++; else b++; }
  return {
    sales: n, billing: a, dispatch: b, cr: S.tickets.length, claims: S.claimPool.length + returnsDue().length,
    tax: S.dues.length, accounts: S.recv.filter((r) => r.due <= S.day).length, purchase: 0,
  };
}

// ───────────────────────── purchase ─────────────────────────
export function placePO(cid, cart) {
  const c = COMPANY[cid], auth = !!S.auth[cid];
  let val = 0, units = 0; const lines = [];
  for (const pid of c.pids) {
    const q = Math.floor(cart[pid] || 0);
    if (q > 0) {
      if (PRODUCTS[pid].cold && !S.cold) return err('Cold-chain product: install a cold room at Operations first.');
      const pr = buyPrice(pid); lines.push({ pid, q, c: pr, free: 0 }); val += q * pr; units += q;
    }
  }
  if (!lines.length) return err('Cart is empty: enter quantities first.');
  if (S.blocked[cid]) return err(c.name + ' has stopped supply. Clear the overdue bill at Accounts.');
  if (unitsTotal() + incomingUnits() + units > capacity()) return err('Not enough rack space. Add racks at Operations.');
  const total = val * (1 + GST);
  if (auth) {
    if (val < 25000) return err('Minimum order for authorised supply is ₹25,000.');
    if (S.scheme && S.scheme.cid === cid) lines.forEach((l) => { l.free = Math.floor(l.q / 10); });
    S.payables.push({ id: uid(), cid, amt: total, due: S.day + c.credit });
  } else {
    if (S.cash < total) return err('Not enough cash: open-market buying is cash & carry.');
    S.cash -= total;
  }
  S.gst.itc += val * GST;
  S.pos.push({ id: uid(), cid, lines, arrive: S.day + (auth ? 2 : 1), val });
  logBuy('po', val, units + sum(lines, (l) => l.free), cid, auth ? total : 0);
  S.flags.bought = 1;
  return ok('PO placed with ' + c.name + ' for ' + inr(total) + (auth ? ' on ' + c.credit + '-day credit' : ' (paid cash)') + '. Arrives in ' + (auth ? 2 : 1) + ' day(s).');
}
export function authorise(cid) {
  const c = COMPANY[cid];
  if (S.auth[cid]) return err('Already authorised.');
  if (S.rep < c.repNeed) return err(c.name + ' needs reputation ' + c.repNeed + '+ (you have ' + Math.round(S.rep) + ').');
  if (S.cash < c.deposit) return err('Security deposit of ' + inr(c.deposit) + ' needed.');
  S.cash -= c.deposit; S.deposits += c.deposit; S.auth[cid] = 1; bump('rep', 1.5);
  news('You are now an authorised distributor of ' + c.name + '! PTS rate, ' + c.credit + '-day credit, schemes and claims unlocked.', 'good');
  return ok('Authorised distributor of ' + c.name + '.');
}
function genSpot() {
  S.spot = [];
  const ids = Object.keys(PRODUCTS).filter((id) => S.cold || !PRODUCTS[id].cold);
  for (let i = 0; i < 4; i++) {
    const pid = pick(ids), p = PRODUCTS[pid], price = pts(p) * (0.82 + rnd() * 0.13);
    S.spot.push({ id: uid(), pid, q: Math.max(5, Math.round(ri(15000, 70000) / price)), price, shelf: ri(35, 110) });
  }
}
export function buySpot(id) {
  const l = S.spot.find((x) => x.id === id); if (!l) return err('Lot already gone.');
  const total = l.q * l.price * (1 + GST);
  if (S.cash < total) return err('Not enough cash for this lot.');
  if (unitsTotal() + incomingUnits() + l.q > capacity()) return err('Not enough rack space.');
  S.cash -= total; S.gst.itc += l.q * l.price * GST;
  addStock(l.pid, l.q, l.price, S.day + l.shelf);
  logBuy('spot', l.q * l.price, l.q, prod(l.pid).cid, 0);
  S.spot = S.spot.filter((x) => x.id !== id); S.flags.bought = 1;
  return ok('Bought ' + l.q + ' × ' + prod(l.pid).name + ' from the trade market.');
}
export const tradePrice = (pid) => { const p = prod(pid); return p.cid === 'own' ? p.mrp * 0.3 : pts(p) * 0.92; };
export function tradeSell(pid, frac) {
  const q = Math.floor(stock(pid) * frac); if (q <= 0) return err('Nothing to sell.');
  const price = tradePrice(pid), t = takeStock(pid, q), amt = t.q * price;
  S.cash += amt * (1 + GST); S.gst.out += amt * GST; record('T', amt, t.cost);
  return ok('Sold ' + t.q + ' units to the trade market for ' + inr(amt) + ' (' + (amt >= t.cost ? 'profit ' : 'loss ') + inr(Math.abs(amt - t.cost)) + ').');
}

// ───────────────────────── demand & orders ─────────────────────────
function demand(seg) {
  let f = (0.5 + S.rep / 100) * (0.6 + (S.sat / 100) * 0.6);
  if (S.app) f *= 1.15;
  if (S.staff.analytics) f *= 1.08;
  if (seg === 'R' && camp('retail')) f *= 1.4;
  if (seg === 'W' && camp('trade')) f *= 1.4;
  if (seg === 'B') f *= 1 + S.disc * 0.15;
  if (seg === 'M') f *= (camp('cme') ? 1.5 : 1) * (1 + 0.15 * S.staff.brand);
  return f;
}
function weighted(ids) {
  let tot = 0; for (const id of ids) tot += prod(id).pop;
  let r = rnd() * tot;
  for (const id of ids) { r -= prod(id).pop; if (r <= 0) return id; }
  return ids[ids.length - 1];
}
function makeOrder(seg, cust) {
  const sg = SEG[seg], all = Object.keys(PRODUCTS);
  const have = Object.keys(S.inv).filter((id) => PRODUCTS[id]), cat = Object.keys(S.known).filter((id) => PRODUCTS[id]);
  const n = ri(sg.lines[0], sg.lines[1]), used = {}, lines = [];
  for (let i = 0; i < n; i++) {
    const r = rnd();
    const pid = have.length && r < 0.72 ? weighted(have) : cat.length && r < 0.86 ? weighted(cat) : weighted(all);
    if (used[pid]) continue; used[pid] = 1;
    const p = prod(pid), price = sellPrice(pid, seg);
    let v = ri(sg.val[0], sg.val[1]);
    if (S.season && S.season.cat === p.cat) v *= 1.8;
    lines.push({ pid, q: Math.max(1, Math.round(v / price)), p: price });
  }
  const ownP = { R: 0.5, M: 0.6, H: 0.25, W: 0.2, E: 0.35, B: 0.5 }[seg] * ((15 + S.aware) / 100);
  for (const b of S.brands) {
    if (rnd() < ownP) { const price = sellPrice(b.id, seg); lines.push({ pid: b.id, q: Math.max(2, Math.round(ri(sg.val[0], sg.val[1]) * 0.8 / price)), p: price }); }
  }
  for (const l of lines) { S.dq[l.pid] = (S.dq[l.pid] || 0) + l.q; if (!stock(l.pid) && PRODUCTS[l.pid]) S.req[l.pid] = (S.req[l.pid] || 0) + 1; }
  S.orders.push({ id: uid(), cust, seg, lines, st: S.app ? 'ok' : 'new', day: S.day, exp: S.day + (seg === 'H' ? 6 : seg === 'E' ? 3 : 4) });
}
export const rangeSKUs = () => Object.keys(S.inv).length;
export const breadth = () => clamp(0.3 + 0.7 * (rangeSKUs() / 18), 0.3, 1.1);
function genOrders() {
  const b = breadth(), ks = Object.keys(SEG), k0 = S.day % ks.length;
  // a different channel goes first each day, so a full order book never starves one of them
  for (const seg of [...ks.slice(k0), ...ks.slice(0, k0)]) {
    const f = demand(seg) * b;
    for (const cust of S.custs[seg]) { if (S.orders.length >= 70) return; if (rnd() < SEG[seg].base * f) makeOrder(seg, cust); }
  }
}
export const orderValue = (o) => sum(o.lines, (l) => l.q * l.p);
export function fillable(o) { let v = 0; for (const l of o.lines) v += Math.min(l.q, stock(l.pid)) * l.p; return v / Math.max(1, orderValue(o)); }
export function acceptOrder(id) {
  const o = S.orders.find((x) => x.id === id); if (!o || o.st !== 'new') return err('Order not found.');
  o.st = 'ok'; S.flags.accepted = 1; return ok('Order accepted → sent to Billing.');
}
export function rejectOrder(id) {
  const i = S.orders.findIndex((x) => x.id === id); if (i < 0) return err('Order not found.');
  if (S.orders[i].st === 'billed') return err('Already invoiced: dispatch it instead.');
  S.orders.splice(i, 1); bump('sat', -0.3); return ok('Order declined.');
}
export function billOrder(id) {
  const o = S.orders.find((x) => x.id === id); if (!o || o.st !== 'ok') return err('Order not found.');
  const hold = creditBlock(o.cust, o.seg, orderValue(o) * fillable(o) * (1 + GST));
  if (hold) return err(o.cust + ' is on credit hold: ' + hold + '. See Accounts → Credit Control.');
  const want = orderValue(o); let amt = 0, cogs = 0;
  // check something is available before touching stock
  if (!o.lines.some((l) => stock(l.pid) > 0)) return err('No stock for any item on this order. Buy stock at Purchase.');
  for (const l of o.lines) {
    const t = takeStock(l.pid, l.q), a = t.q * l.p, p = prod(l.pid);
    if (t.q < l.q) S.lost[l.pid] = (S.lost[l.pid] || 0) + (l.q - t.q);
    if (t.q > 0) {
      S.sold[l.pid] = (S.sold[l.pid] || 0) + t.q;
      record(p.cid === 'own' ? 'O' : o.seg, a, t.cost);
      for (const d of S.mrDeals) if (d.cid === p.cid) d.done += a;
    }
    l.f = t.q; l.c = t.q ? t.cost / t.q : 0; amt += a; cogs += t.cost;
  }
  const gst = amt * GST;
  S.gst.out += gst;
  o.st = 'billed'; o.amt = amt; o.gst = gst; o.cogs = cogs; o.fill = amt / Math.max(1, want);
  S.fillSum += o.fill; S.fillN++;
  o.no = 'INV/26-27/' + String(S.invNo++).padStart(4, '0');
  S.invoices.unshift({ no: o.no, cust: o.cust, amt, gst, day: S.day, seg: o.seg });
  if (S.invoices.length > 12) S.invoices.length = 12;
  S.flags.billed = 1;
  return ok(o.no + ' raised: ' + inr(amt) + ' + GST ' + inr(gst) + (o.fill < 0.99 ? ' (' + Math.round(o.fill * 100) + '% filled)' : '') + ' → Dispatch.');
}
function addTicket(cust, type) { if (S.tickets.length < 12) S.tickets.push({ id: uid(), cust, type, day: S.day }); }
export function shipOrder(id) {
  const i = S.orders.findIndex((x) => x.id === id), o = S.orders[i];
  if (!o || o.st !== 'billed') return err('Order not found.');
  if (S.shipLeft <= 0) return err(S.strike > 0 ? 'Transport strike: vans are at half capacity today.' : 'Delivery vans are full for today. Buy a van at Operations or wait for tomorrow.');
  S.shipLeft--;
  expense(100 + o.amt * 0.002);
  if (o.seg === 'B') { // prepaid through the portal, less the payment-gateway fee
    S.cash += o.amt + o.gst; S.collected += o.amt + o.gst; expense((o.amt + o.gst) * 0.015);
  } else S.recv.push({ id: uid(), cust: o.cust, seg: o.seg, amt: o.amt + o.gst, due: S.day + SEG[o.seg].credit, called: 0 });
  if (o.seg === 'E' && (S.day > o.exp || o.fill < 0.6)) { const pen = o.amt * 0.02; expense(pen); news(o.cust + ' charged a 2% service penalty of ' + inr(pen) + ' (late or short order).', 'warn'); }
  planReturn(o);
  if (S.day > o.exp) { addTicket(o.cust, 'Late delivery'); bump('sat', -0.6); } else { bump('sat', 0.25); bump('rep', 0.03); }
  if (o.fill < 0.7 && rnd() < 0.1) addTicket(o.cust, 'Short supply on invoice');
  if (rnd() < Math.max(0.01, 0.05 - 0.015 * S.staff.ops)) {
    const p = prod(o.lines[0].pid);
    S.claimPool.push({ id: uid(), type: 'breakage', cid: p.cid === 'own' ? 'transit' : p.cid, val: Math.round(o.cogs * 0.04) + 300, desc: 'Transit breakage · ' + o.cust });
    addTicket(o.cust, 'Damaged carton');
  }
  S.orders.splice(i, 1); S.flags.shipped = 1;
  return ok('Dispatched to ' + o.cust + '. ' + inr(o.amt + o.gst) + (o.seg === 'B' ? ' already paid online.' : ' due in ' + SEG[o.seg].credit + ' days.'));
}
export function addCustomer(seg) {
  const pool = NAMES[seg].filter((n) => !S.custs[seg].includes(n));
  if (!pool.length) return err('You already serve every ' + SEG[seg].short.toLowerCase() + ' account in the city.');
  if (seg === 'H') return err('Hospitals come through tenders: bid at Marketing.');
  if (seg === 'B') return err('Online buyers sign up by themselves once the B2B portal is live.');
  if (seg === 'E') { const w = ePharmNeeds(); if (w) return err(w); }
  const cost = SEG[seg].add;
  if (S.cash < cost) return err('Need ' + inr(cost) + ' for onboarding visits.');
  expense(cost); S.custs[seg].push(pool[0]); if (seg === 'E') S.flags.online = 1;
  return ok(pool[0] + ' onboarded as a new ' + SEG[seg].short.toLowerCase() + ' account.');
}

// ───────────────────────── online channels ─────────────────────────
export function ePharmNeeds() {
  if (S.rep < 52) return 'E-pharmacies want reputation 52+ (you have ' + Math.round(S.rep) + ').';
  if (S.fillN < 10 || S.fillSum / S.fillN < 0.6) return 'E-pharmacies want at least 10 invoices and a 60% fill rate (yours: ' + (S.fillN ? Math.round((S.fillSum / S.fillN) * 100) + '%' : 'none yet') + ').';
  return '';
}
export function setDiscount(d) { S.disc = clamp(d, 0, 6); return ok('Portal discount set to ' + S.disc + '%' + (S.disc ? ': more online orders at a thinner margin.' : '.')); }

// ───────────────────────── MR deals ─────────────────────────
function genMrOffers() {
  const known = [...new Set(Object.keys(S.known).filter((id) => PRODUCTS[id]).map((id) => PRODUCTS[id].cid))];
  const pool = known.length >= 3 ? known : COMPANIES.map((c) => c.id);
  const last = S.pl[0] ? S.pl[0].rev : 800000;
  S.mrOffers = [];
  for (let i = 0; i < 3; i++) {
    const cid = pick(pool);
    if (S.mrOffers.some((o) => o.cid === cid) || S.mrDeals.some((d) => d.cid === cid)) continue;
    S.mrOffers.push({ id: uid(), cid, target: Math.max(60000, Math.round((last * (0.05 + rnd() * 0.08)) / 5000) * 5000), pct: 0.02 + ri(0, 4) * 0.005 });
  }
}
export function acceptDeal(id) {
  const o = S.mrOffers.find((x) => x.id === id); if (!o) return err('Offer expired.');
  S.mrOffers = S.mrOffers.filter((x) => x.id !== id);
  S.mrDeals.push({ cid: o.cid, target: o.target, pct: o.pct, done: 0, end: S.day + 30 });
  return ok('Target deal signed with the ' + COMPANY[o.cid].name + ' MR. Sell ' + inr(o.target) + ' of their products in 30 days.');
}

// ───────────────────────── accounts ─────────────────────────
function collect(r) { S.cash += r.amt; S.collected += r.amt; S.recv = S.recv.filter((x) => x !== r); }
export function callCustomer(id) {
  const r = S.recv.find((x) => x.id === id); if (!r) return err('Already settled.');
  if (r.due > S.day) return err('Not due yet: ' + r.cust + ' is within credit period.');
  if (r.called === S.day) return err('Already followed up today.');
  r.called = S.day;
  if (rnd() < 0.55) { collect(r); return ok(r.cust + ' paid ' + inr(r.amt) + ' by NEFT.'); }
  return err(r.cust + ' asked for a few more days.');
}
// ───────────────────────── credit control ─────────────────────────
// payment record, fixed per customer: A pays fast, B average, C slow and may default
const GRADE_PAY = { A: 1.25, B: 1, C: 0.2 };
export function grade(cust) { let h = 7; for (const ch of cust) h = (h * 31 + ch.charCodeAt(0)) >>> 0; h = (h >>> 5) % 10; return h < 4 ? 'A' : h < 8 ? 'B' : 'C'; }
export const creditLimit = (cust, seg) => (S.climit[cust] !== undefined ? S.climit[cust] : CREDIT_LIMIT[seg]);
export function creditInfo(cust, seg) {
  const rs = S.recv.filter((r) => r.cust === cust);
  const used = sum(rs, (r) => r.amt) + sum(S.orders, (o) => (o.cust === cust && o.st === 'billed' ? o.amt + o.gst : 0));
  return { cust, seg, used, od: Math.max(0, ...rs.map((r) => S.day - r.due)), odAmt: sum(rs, (r) => (r.due < S.day ? r.amt : 0)), limit: creditLimit(cust, seg), grade: grade(cust), why: creditBlock(cust, seg, 0) };
}
// reason supply is stopped, or '' when the customer may be billed
export function creditBlock(cust, seg, add = 0) {
  if (seg === 'B') return '';
  if (S.hold[cust]) return 'supply stopped by you';
  if (S.cpol === 'open') return '';
  const rs = S.recv.filter((r) => r.cust === cust);
  const used = sum(rs, (r) => r.amt) + sum(S.orders, (o) => (o.cust === cust && o.st === 'billed' ? o.amt + o.gst : 0));
  if (used + add > creditLimit(cust, seg)) return 'credit limit of ' + inrS(creditLimit(cust, seg)) + ' reached';
  if (S.cpol === 'strict' && rs.some((r) => S.day - r.due > 7)) return 'bill overdue by more than 7 days';
  return '';
}
export function setPolicy(p) { S.cpol = p; S.flags.credit = 1; return ok({ open: 'Credit checks off.', limit: 'Credit limits are now enforced at Billing.', strict: 'Strict control: limits enforced, and supply stops when a bill is 7+ days overdue.' }[p]); }
export function setLimit(cust, seg, k) { S.climit[cust] = clamp(Math.round((creditLimit(cust, seg) * k) / 5000) * 5000, 10000, 5000000); S.flags.credit = 1; return ok('Credit limit for ' + cust + ': ' + inr(S.climit[cust]) + '.'); }
export function toggleHold(cust) {
  S.flags.credit = 1;
  if (S.hold[cust]) { delete S.hold[cust]; return ok('Supply to ' + cust + ' resumed.'); }
  S.hold[cust] = 1; return ok('Supply to ' + cust + ' stopped until you release it.');
}
export function offerDiscount(id) {
  const r = S.recv.find((x) => x.id === id); if (!r) return err('Already settled.');
  if (r.off) return err('Cash discount already offered on this bill.');
  r.off = 1; S.flags.credit = 1;
  if (rnd() > { A: 0.8, B: 0.6, C: 0.3 }[grade(r.cust)]) return err(r.cust + ' will pay on the normal date instead.');
  const d = r.amt * 0.02; S.month.opex += d; r.amt -= d; collect(r);
  return ok(r.cust + ' paid ' + inr(r.amt) + ' today for a 2% cash discount (' + inr(d) + ').');
}
export function legalNotice(id) {
  const r = S.recv.find((x) => x.id === id); if (!r) return err('Already settled.');
  if (S.day - r.due < 15) return err('Legal notice is for bills 15+ days overdue.');
  if (r.legal && S.day - r.legal < 5) return err('Notice already sent. Wait 5 days before the next one.');
  if (S.cash < 2000) return err('Need ₹2,000 for the advocate.');
  expense(2000); r.legal = S.day; bump('sat', -0.4);
  if (rnd() < 0.6) { collect(r); return ok(r.cust + ' settled ' + inr(r.amt) + ' after the legal notice.'); }
  return err(r.cust + ' has not replied to the notice yet.');
}
function refreshBlocked() { S.blocked = {}; for (const p of S.payables) if (p.due < S.day) S.blocked[p.cid] = 1; }
export function payNow(id) {
  const p = S.payables.find((x) => x.id === id); if (!p) return err('Already paid.');
  if (S.cash < p.amt) return err('Not enough cash.');
  S.cash -= p.amt; S.payables = S.payables.filter((x) => x !== p); refreshBlocked(); bump('rep', 0.2);
  return ok('Paid ' + inr(p.amt) + ' to ' + compName(p.cid) + '.');
}
export function takeLoan(amt) {
  if (S.loan + amt > loanLimit()) return err('Bank limit reached (' + inrS(loanLimit()) + '). Improve reputation for a higher limit.');
  S.loan += amt; S.cash += amt; return ok('Working-capital loan of ' + inrS(amt) + ' credited (13.2% p.a.).');
}
export function repayLoan(amt) {
  amt = Math.min(amt, S.loan); if (amt <= 0) return err('No loan outstanding.');
  if (S.cash < amt) return err('Not enough cash.');
  S.loan -= amt; S.cash -= amt; return ok('Repaid ' + inrS(amt) + '.');
}

// ───────────────────────── tax ─────────────────────────
export function fileDue(id) {
  const d = S.dues.find((x) => x.id === id); if (!d) return err('Already filed.');
  const t = d.amt + d.fee;
  if (S.cash < t) return err('Need ' + inr(t) + ' in the bank to file.');
  S.cash -= t; if (d.fee) { S.month.opex += d.fee; }
  if (d.it) S.month.opex += d.amt;
  S.dues = S.dues.filter((x) => x !== d); S.flags.gstFiled = 1; bump('rep', 0.3);
  return ok(d.label + ' filed' + (t > 0 ? ' and ' + inr(t) + ' paid.' : '.'));
}

// ───────────────────────── claims & tickets ─────────────────────────
export function claimPct(c) {
  if (c.type === 'breakage') return 0.8;
  return S.auth[c.cid] ? 1 : 0;
}
export function fileClaim(id) {
  const c = S.claimPool.find((x) => x.id === id); if (!c) return err('Not found.');
  const pct = claimPct(c);
  if (!pct) return err('Only authorised distributors can claim from ' + compName(c.cid) + '. Write it off instead.');
  S.claimPool = S.claimPool.filter((x) => x !== c);
  S.claims.push({ id: c.id, cid: c.cid, type: c.type, val: Math.round(c.val * pct), settle: S.day + ri(8, 20) });
  S.flags.claim = 1;
  return ok('Claim of ' + inr(c.val * pct) + ' filed with ' + compName(c.cid) + '.');
}
// ───────────────────────── customer returns & expiry exchange ─────────────────────────
export const RET_NAME = { salable: 'Unsold, resaleable', expiry: 'Expired / near expiry', damaged: 'Damaged' };
export const returnsDue = () => S.returns.filter((r) => r.arrive <= S.day);
function planReturn(o) {
  if (rnd() >= RETURN_P[o.seg]) return;
  const ls = o.lines.filter((l) => l.f > 0); if (!ls.length) return;
  const l = pick(ls), x = rnd();
  S.returns.push({ id: uid(), cust: o.cust, seg: o.seg, pid: l.pid, q: Math.max(1, Math.round(l.f * (0.08 + rnd() * 0.17))), p: l.p, c: l.c || l.p * 0.9, type: x < 0.4 ? 'salable' : x < 0.8 ? 'expiry' : 'damaged', arrive: S.day + ri(4, 12) });
}
// credit note: knocks off the customer's oldest bills first, any balance is refunded
function creditNote(r) {
  const amt = r.q * r.p, p = prod(r.pid); let left = amt * (1 + GST);
  S.gst.out -= amt * GST;
  for (const b of S.recv.filter((x) => x.cust === r.cust).sort((a, c) => a.due - c.due)) { const t = Math.min(left, b.amt); b.amt -= t; left -= t; if (left <= 0.01) break; }
  S.recv = S.recv.filter((b) => b.amt > 0.5); S.cash -= left;
  record(p.cid === 'own' ? 'O' : r.seg, -amt, -r.q * r.c);
}
function scrapReturn(r) { // unsaleable goods go to the claims pool, like stock that expires on our own racks
  const p = prod(r.pid), val = r.q * r.c;
  S.month.opex += val; S.claimPool.push({ id: uid(), type: r.type === 'expiry' ? 'expiry' : 'breakage', cid: r.type === 'damaged' && p.cid === 'own' ? 'transit' : p.cid, val: Math.round(val), desc: r.q + ' × ' + p.name + ' returned by ' + r.cust });
}
export function settleReturn(id, mode) {
  const r = S.returns.find((x) => x.id === id); if (!r) return err('Already settled.');
  const p = prod(r.pid); let msg;
  if (mode === 'reject') { bump('sat', -1.2); bump('rep', -0.2); msg = 'Return refused. ' + r.cust + ' is unhappy.'; }
  else if (mode === 'swap') {
    if (r.type === 'salable') return err('Nothing wrong with these goods: issue a credit note instead.');
    if (stock(r.pid) < r.q) return err('Not enough fresh stock of ' + p.name + ' to exchange (need ' + r.q + ').');
    const t = takeStock(r.pid, r.q); S.month.cogs += t.cost; S.month.cogs -= r.q * r.c; scrapReturn(r);
    bump('sat', 0.6); msg = r.q + ' × ' + p.name + ' exchanged for fresh stock. Old goods moved to Company Claims.';
  } else {
    creditNote(r);
    if (r.type === 'salable') addStock(r.pid, r.q, r.c, S.day + ri(90, 240)); else scrapReturn(r);
    bump('sat', 0.3); msg = 'Credit note of ' + inr(r.q * r.p * (1 + GST)) + ' issued to ' + r.cust + (r.type === 'salable' ? '. Goods back on the racks.' : '. Goods moved to Company Claims.');
  }
  S.returns = S.returns.filter((x) => x !== r); S.flags.returned = 1;
  return ok(msg);
}
export const XCH_DAYS = 60, XCH_FEE = 0.12;
export function exchangeable() { // near-expiry batches, soonest first
  const out = [];
  for (const pid in S.inv) for (const b of S.inv[pid]) if (b.e - S.day <= XCH_DAYS) out.push({ pid, q: b.q, c: b.c, e: b.e, can: !!S.auth[prod(pid).cid], fee: b.q * pts(prod(pid)) * XCH_FEE });
  return out.sort((a, b) => a.e - b.e);
}
export function exchangeStock(pid, maxDays = XCH_DAYS) {
  const p = prod(pid), bs = (S.inv[pid] || []).filter((b) => b.e - S.day <= maxDays);
  if (!bs.length) return err('No near-expiry batch of this product.');
  if (!S.auth[p.cid]) return err((p.cid === 'own' ? 'Own-brand batches cannot be exchanged' : 'Only authorised distributors of ' + compName(p.cid) + ' can exchange stock') + '. Liquidate it at Operations instead.');
  const q = sum(bs, (b) => b.q), val = sum(bs, (b) => b.q * b.c), fee = q * pts(p) * XCH_FEE;
  if (S.cash < fee) return err('Need ' + inr(fee) + ' handling charge.');
  expense(fee);
  S.inv[pid] = S.inv[pid].filter((b) => !bs.includes(b)); if (!S.inv[pid].length) delete S.inv[pid];
  S.pos.push({ id: uid(), cid: p.cid, lines: [{ pid, q, c: val / q, free: 0 }], arrive: S.day + 4, val });
  S.flags.exchanged = 1;
  return ok(q + ' × ' + p.name + ' sent back to ' + compName(p.cid) + '. Fresh batch arrives in 4 days (charge ' + inr(fee) + ').');
}
export function writeOff(id) {
  S.claimPool = S.claimPool.filter((x) => x.id !== id); S.flags.claim = 1;
  return ok('Stock destroyed and written off (Form recorded for the drug inspector).');
}
export function resolveTicket(id, mode) {
  const t = S.tickets.find((x) => x.id === id); if (!t) return err('Already closed.');
  let msg;
  if (mode === 0) { bump('sat', 0.15); msg = 'Apology call made to ' + t.cust + '.'; }
  else {
    const cost = mode === 1 ? ri(800, 2500) : ri(2500, 6000);
    if (S.cash < cost) return err('Not enough cash.');
    expense(cost);
    if (mode === 1) { bump('sat', 0.6); msg = 'Credit note of ' + inr(cost) + ' issued to ' + t.cust + '.'; }
    else { bump('sat', 1); bump('rep', 0.2); msg = 'Priority replacement sent to ' + t.cust + ' (' + inr(cost) + ').'; }
  }
  S.tickets = S.tickets.filter((x) => x !== t); S.flags.ticket = 1;
  return ok(msg);
}

// ───────────────────────── marketing, HR, ops, brand ─────────────────────────
export const campCost = (c) => Math.round(c.cost * (S.staff.marketing ? 0.75 : 1));
export function runCampaign(id) {
  const c = CAMPAIGNS.find((x) => x.id === id), cost = campCost(c);
  if (id === 'app' && S.app) return err('App already live.');
  if (c.days > 0 && camp(id)) return err('Campaign already running.');
  if (id === 'blitz' && !S.brands.length) return err('Launch an own-brand product first (Own Brand Studio, ground floor).');
  if (S.cash < cost) return err('Need ' + inr(cost) + '.');
  expense(cost); S.flags.campaign = 1;
  let msg = c.name + ' launched.';
  if (c.days > 0) S.camps[id] = S.day + c.days;
  if (id === 'cme') bump('aware', 8);
  if (id === 'blitz') bump('aware', 20);
  if (id === 'app') { S.app = true; S.flags.online = 1; S.custs.B = NAMES.B.slice(0, 3); msg = 'B2B portal is live: orders arrive pre-accepted and prepaid online buyers start signing up.'; }
  if (id === 'expo') {
    bump('rep', 5);
    for (const [seg, n] of [['R', 2], ['W', 1]]) NAMES[seg].filter((x) => !S.custs[seg].includes(x)).slice(0, n).forEach((x) => S.custs[seg].push(x));
    msg = 'Expo stall was a hit: reputation +5 and new trade accounts signed.';
  }
  if (id === 'tender') {
    const pool = NAMES.H.filter((n) => !S.custs.H.includes(n));
    if (!pool.length) msg = 'No open tenders: you already supply every corporate hospital.';
    else if (rnd() < 0.3 + S.rep / 200) { S.custs.H.push(pool[0]); bump('rep', 1); msg = 'Tender WON! Rate contract signed with ' + pool[0] + '.'; news(msg, 'good'); }
    else msg = 'Tender lost to a rival stockist this time. Higher reputation improves your odds.';
  }
  return ok(msg);
}
export function hire(k) {
  const r = ROLES[k]; if (S.staff[k] >= 5) return err('Team is full (max 5).');
  const fee = r[1] * 0.5; if (S.cash < fee) return err('Need ' + inr(fee) + ' joining cost.');
  expense(fee); S.staff[k]++; return ok(r[0] + ' hired at ' + inr(r[1]) + '/month.');
}
export function fire(k) {
  if (S.staff[k] <= 0) return err('Nobody to relieve.');
  expense(ROLES[k][1] * 0.5); S.staff[k]--; return ok(ROLES[k][0] + ' relieved with half-month notice pay.');
}
export const UPG = { racks: 150000, cold: 250000, van: 300000 };
export function upgrade(k) {
  if (k === 'cold' && S.cold) return err('Cold room already installed.');
  if (S.cash < UPG[k]) return err('Need ' + inr(UPG[k]) + '.');
  S.cash -= UPG[k]; S.assets += UPG[k]; // fixed asset, depreciated monthly
  if (k === 'racks') { S.cap += 25000; S.rentExtra += 12000; return ok('New heavy-duty racks installed: +25,000 units capacity.'); }
  if (k === 'cold') { S.cold = true; return ok('Walk-in cold room (2–8°C) commissioned. Insulins and vaccines unlocked.'); }
  S.vehicles++; S.shipLeft += 15; return ok('New delivery van added: +15 dispatches per day.');
}
export function liquidate() {
  let got = 0, cost = 0;
  for (const pid of Object.keys(S.inv)) {
    const keep = [];
    for (const b of S.inv[pid]) { if (b.e - S.day <= 30) { got += b.q * b.c * 0.55; cost += b.q * b.c; } else keep.push(b); }
    if (keep.length) S.inv[pid] = keep; else delete S.inv[pid];
  }
  if (!cost) return err('No stock within 30 days of expiry.');
  S.cash += got; S.month.opex += cost - got;
  return ok('Near-expiry stock liquidated for ' + inr(got) + ' (loss ' + inr(cost - got) + ').');
}
export function launchBrand(mi, name) {
  const m = MOLECULES[mi]; name = (name || '').trim().slice(0, 18);
  if (!name) return err('Give your brand a name.');
  if (S.brands.some((b) => b.mol === mi)) return err('You already market this molecule.');
  if (S.cash < 150000) return err('Need ₹1,50,000 for licence, artwork and trademark.');
  expense(150000);
  S.brands.push({ id: 'ob' + uid(), cid: 'own', name: name + ' · ' + m[0], pack: m[1], mrp: m[2], cat: 'own', pop: m[3], cold: false, mol: mi });
  bump('aware', 10);
  news('Own brand "' + name + '" registered under third-party manufacturing. Order the first batch!', 'good');
  return ok('Brand launched. Now manufacture a batch.');
}
export function manufacture(bid, q) {
  const b = S.brands.find((x) => x.id === bid); if (!b) return err('Brand not found.');
  const c = b.mrp * OWN_COST_F, val = q * c, total = val * (1 + GST);
  if (S.cash < total) return err('Need ' + inr(total) + ' advance for the contract manufacturer.');
  if (unitsTotal() + incomingUnits() + q > capacity()) return err('Not enough rack space.');
  S.cash -= total; S.gst.itc += val * GST;
  logBuy('mfg', val, q, 'own', 0);
  S.mfg.push({ id: uid(), bid, q, c, arrive: S.day + 6 });
  return ok('Batch of ' + q + ' ordered. Ready in 6 days.');
}

// ───────────────────────── quests ─────────────────────────
export const QUESTS = [
  ['Walk to PURCHASE (dock, ground floor) and buy your first stock', () => S.flags.bought, 'purchase'],
  ['Go upstairs to SALES and accept an order', () => S.flags.accepted, 'sales'],
  ['BILLING (under the mezzanine): raise a GST invoice', () => S.flags.billed, 'billing'],
  ['DISPATCH bay: ship the invoiced order', () => S.flags.shipped, 'dispatch'],
  ['ACCOUNTS: collect ₹1 lakh from customers', () => S.collected >= 100000, 'accounts'],
  ['HR: hire your first employee', () => staffTotal() >= 1, 'hr'],
  ['Become a DISTRIBUTOR: get a company authorisation at Purchase', () => authCount() >= 1, 'purchase'],
  ['TAXATION: file your first GST return', () => S.flags.gstFiled, 'tax'],
  ['MARKETING: run a campaign', () => S.flags.campaign, 'marketing'],
  ['Launch your OWN BRAND (Own Brand Studio, ground floor)', () => S.brands.length >= 1, 'brand'],
  ['Win a corporate hospital tender (Marketing)', () => S.custs.H.length >= 1, 'marketing'],
  ['Go ONLINE: list on an e-pharmacy or launch the B2B portal (Sales → Online)', () => S.flags.online, 'sales'],
  ['CREDIT CONTROL: set a credit policy or customer limit (Accounts → Credit Control)', () => S.flags.credit, 'accounts'],
  ['RETURNS: settle a customer return (Claims → Customer Returns)', () => S.flags.returned, 'claims'],
  ['Reach net worth ₹50 lakh', () => netWorth() >= 5e6, null],
  ['Reach net worth ₹1 crore', () => netWorth() >= 1e7, null],
  ['Become a Super Stockist: 10 company authorisations', () => authCount() >= 10, 'purchase'],
  ['Pharma Baron: net worth ₹5 crore', () => netWorth() >= 5e7, null],
];
export function checkQuests() {
  while (S.q < QUESTS.length && QUESTS[S.q][1]()) {
    news('Goal complete: ' + QUESTS[S.q][0], 'good'); bump('rep', 1); S.q++;
    emit('quest');
  }
}

// ───────────────────────── the daily tick ─────────────────────────
function autoReorder() {
  for (const c of COMPANIES) {
    if (!S.auth[c.id] || S.blocked[c.id]) continue;
    const cart = {}; let val = 0;
    for (const pid of c.pids) {
      const v = S.vel[pid] || 0;
      if (PRODUCTS[pid].cold && !S.cold) continue;
      if (v > 0.5 && stock(pid) + incomingUnits(pid) < v * 4) { cart[pid] = Math.ceil(v * 12); val += cart[pid] * buyPrice(pid); }
    }
    if (!val) continue;
    if (val < 25000) { const k = 25000 / val; for (const pid in cart) cart[pid] = Math.ceil(cart[pid] * k * 1.02); }
    const r = placePO(c.id, cart);
    if (r.ok) news('Purchase Officer re-ordered from ' + c.name + '.', 'info');
  }
}
function dailyEvent() {
  if (rnd() > 0.16) return;
  const r = ri(0, 5);
  if (r === 0) {
    const cat = pick(['anti-infective', 'respiratory', 'pain', 'gastro']);
    S.season = { cat, end: S.day + 10 };
    news({ 'anti-infective': 'Monsoon infections rising', respiratory: 'Viral flu wave in the city', pain: 'Dengue & fever outbreak', gastro: 'Gastro outbreak after heavy rains' }[cat] + ': demand for ' + cat + ' products nearly doubles for 10 days.', 'warn');
  } else if (r === 1) {
    const c = pick(COMPANIES); S.scheme = { cid: c.id, end: S.day + 4 };
    news(c.name + ' announces a 10+1 free-goods scheme for authorised distributors (4 days).', 'good');
  } else if (r === 2) {
    const ids = Object.keys(S.inv).filter((id) => PRODUCTS[id]); if (!ids.length) return;
    const pid = pick(ids), p = prod(pid); let loss = 0;
    for (const b of S.inv[pid]) { loss += b.q * b.c * 0.1; b.c *= 0.9; }
    S.month.opex += loss;
    S.claimPool.push({ id: uid(), type: 'ratediff', cid: p.cid, val: Math.round(loss), desc: 'NPPA price cut · ' + p.name });
    news('NPPA revises ceiling price of ' + p.name + ' by 10%. File a rate-difference claim at Claims.', 'warn');
  } else if (r === 3) {
    if (S.claimPool.some((c) => c.type === 'expiry')) { expense(25000); bump('rep', -2); news('Drug Inspector found expired stock on the shelves: ₹25,000 penalty. Clear expiry at Claims!', 'bad'); }
    else { bump('rep', 1); news('Drug Inspector visit: records and storage found in order. Reputation up.', 'good'); }
  } else if (r === 4) {
    S.strike = 2; news('Transporters’ strike: dispatch capacity halved for 2 days.', 'warn');
  } else if (S.sat > 72) {
    const pool = NAMES.R.filter((n) => !S.custs.R.includes(n));
    if (pool.length) { S.custs.R.push(pool[0]); news(pool[0] + ' joined on a referral from a happy customer.', 'good'); }
  }
}
function monthEnd() {
  const sal = payroll(), rent = 35000 + S.rentExtra, elec = 8000 + (S.cold ? 15000 : 0), interest = Math.round(S.loan * 0.011);
  expense(sal + rent + elec + interest);
  const dep = Math.round(S.assets * 0.02); S.assets -= dep; S.month.opex += dep; // depreciation (non-cash)
  const m = S.month, profit = m.rev - m.cogs - m.opex;
  S.pl.unshift({ mo: S.mo, rev: m.rev, cogs: m.cogs, opex: m.opex, profit });
  if (S.pl.length > 12) S.pl.length = 12;
  S.qProfit += profit;
  const net = S.gst.out - S.gst.itc - S.gst.credit;
  S.dues.push({ id: uid(), label: 'GSTR-1 (outward supplies) · ' + monthName(S.mo), amt: 0, fee: 0, due: S.day + 11 });
  S.dues.push({ id: uid(), label: 'GSTR-3B · ' + monthName(S.mo), amt: Math.max(0, Math.round(net)), fee: 0, due: S.day + 20 });
  S.gst = { out: 0, itc: 0, credit: Math.max(0, -net) };
  if ((S.mo + 1) % 3 === 0) {
    if (S.qProfit > 0) S.dues.push({ id: uid(), label: 'Advance Income Tax (25% of quarter profit)', amt: Math.round(S.qProfit * 0.25), fee: 0, due: S.day + 15, it: 1 });
    S.qProfit = 0;
  }
  news(monthName(S.mo) + ' closed: sales ' + inrS(m.rev) + ', net ' + (profit >= 0 ? 'profit ' : 'loss ') + inrS(Math.abs(profit)) + '. Salaries, rent and power of ' + inrS(sal + rent + elec + interest) + ' paid. GST returns are now due.', profit >= 0 ? 'good' : 'bad');
  S.month = { rev: 0, cogs: 0, opex: 0 }; S.mo++;
  genMrOffers();
}

export function nextDay() {
  if (S.over) return;
  S.hist.push({ d: S.day, ...S.today }); if (S.hist.length > 60) S.hist.shift();
  S.today = { rev: 0, gp: 0, opex: 0, buy: 0 };
  S.day++;
  if (S.strike > 0) S.strike--;
  S.shipLeft = shipCap();

  // goods inward
  for (const po of S.pos.filter((p) => p.arrive <= S.day)) {
    for (const l of po.lines) addStock(l.pid, l.q + l.free, (l.c * l.q) / (l.q + l.free), S.day + ri(150, 420));
    news('Goods received from ' + COMPANY[po.cid].name + ' (' + inrS(po.val) + ').', 'info');
  }
  S.pos = S.pos.filter((p) => p.arrive > S.day);
  for (const m of S.mfg.filter((x) => x.arrive <= S.day)) { addStock(m.bid, m.q, m.c, S.day + 540); news('Own-brand batch received: ' + m.q + ' × ' + prod(m.bid).name + '.', 'good'); }
  S.mfg = S.mfg.filter((x) => x.arrive > S.day);

  // expiry
  for (const pid of Object.keys(S.inv)) {
    const p = prod(pid); let q = 0, val = 0;
    S.inv[pid] = S.inv[pid].filter((b) => { if (b.e <= S.day) { q += b.q; val += b.q * b.c; return false; } return true; });
    if (!S.inv[pid].length) delete S.inv[pid];
    if (q) { S.month.opex += val; S.claimPool.push({ id: uid(), type: 'expiry', cid: p.cid, val: Math.round(val), desc: q + ' × ' + p.name + ' expired' }); news(q + ' units of ' + p.name + ' expired. Handle it at Claims.', 'bad'); }
  }

  genOrders();

  // staff automation
  let n = S.staff.sales * 8;
  for (const o of S.orders) { if (n <= 0) break; if (o.st === 'new') { o.st = 'ok'; n--; } }
  n = S.staff.billing * 8;
  for (const o of [...S.orders]) { if (n <= 0) break; if (o.st === 'ok' && billOrder(o.id).ok) n--; }
  n = S.staff.dispatch * 6;
  for (const o of [...S.orders]) { if (n <= 0 || S.shipLeft <= 0) break; if (o.st === 'billed') { shipOrder(o.id); n--; } }
  if (S.staff.purchase) autoReorder();
  if (S.staff.claims) for (const c of [...S.claimPool]) { if (claimPct(c)) fileClaim(c.id); else if (c.type !== 'expiry' || S.day % 3 === 0) writeOff(c.id); }
  if (S.staff.claims) {
    for (const r of returnsDue()) settleReturn(r.id, 'credit');
    for (const pid of [...new Set(exchangeable().filter((x) => x.can && x.e - S.day <= 45).map((x) => x.pid))]) exchangeStock(pid, 45);
  }
  // returns ignored for 10 days: the customer deducts the amount and loses patience
  for (const r of S.returns.filter((x) => S.day - x.arrive > 10)) { settleReturn(r.id, 'credit'); bump('sat', -1.3); news(r.cust + ' waited 10 days on a return and deducted it from your bill.', 'bad'); }
  if (S.app && S.sat > 50 && S.custs.B.length < NAMES.B.length && rnd() < 0.1 + S.disc * 0.03) { const nb = NAMES.B.find((x) => !S.custs.B.includes(x)); S.custs.B.push(nb); news(nb + ' signed up on your B2B portal.', 'good'); }
  n = S.staff.cr * 3;
  for (const t of [...S.tickets]) { if (n <= 0) break; resolveTicket(t.id, 0); n--; }

  // stale orders
  for (const o of [...S.orders]) {
    if (o.st !== 'billed' && S.day > o.exp + 1) {
      S.orders.splice(S.orders.indexOf(o), 1);
      for (const l of o.lines) S.lost[l.pid] = (S.lost[l.pid] || 0) + l.q;
      // nothing in stock for it: the customer simply buys elsewhere; otherwise it was our delay
      if (creditBlock(o.cust, o.seg) || fillable(o) < 0.05) bump('sat', -0.15);
      else { bump('sat', -0.5); bump('rep', -0.1); if (rnd() < 0.25) addTicket(o.cust, 'Late delivery'); }
    }
  }

  // collections
  for (const r of [...S.recv]) {
    if (S.day < r.due) continue;
    const g = grade(r.cust), held = creditBlock(r.cust, r.seg) ? 0.15 : 0; // customers pay sooner when supply is stopped
    const p = (SEG[r.seg].pay + (S.sat - 60) / 400) * GRADE_PAY[g] + Math.min(0.3, 0.06 * S.staff.accounts) + held;
    if (rnd() < p) collect(r);
    else if (S.day - r.due > (g === 'C' ? 15 : 60) && rnd() < 0.04) { S.recv = S.recv.filter((x) => x !== r); S.month.opex += r.amt; news('Bad debt: ' + r.cust + ' defaulted on ' + inr(r.amt) + '.', 'bad'); }
  }
  // payables
  for (const p of [...S.payables]) {
    if (S.day < p.due) continue;
    if (S.cash >= p.amt) { S.cash -= p.amt; S.payables = S.payables.filter((x) => x !== p); }
    else { p.amt *= 1.0006; bump('rep', -0.15); if (!p.warned) { p.warned = 1; news('Payment to ' + compName(p.cid) + ' is overdue! Supply stopped until you pay at Accounts.', 'bad'); } }
  }
  refreshBlocked();
  if (S.cash < 0) { S.cash *= 1.0006; bump('rep', -0.1); }

  // claims settle
  for (const c of [...S.claims]) {
    if (c.settle > S.day) continue;
    S.claims = S.claims.filter((x) => x !== c);
    if (rnd() < 0.92) { S.cash += c.val; S.month.opex -= c.val; news('Credit note received from ' + compName(c.cid) + ': ' + inr(c.val) + ' (' + c.type + ' claim).', 'good'); }
    else news(compName(c.cid) + ' rejected a ' + c.type + ' claim of ' + inr(c.val) + ' (documents incomplete).', 'bad');
  }
  // MR target deals
  for (const d of [...S.mrDeals]) {
    if (d.end > S.day) continue;
    S.mrDeals = S.mrDeals.filter((x) => x !== d);
    if (d.done >= d.target) { const inc = Math.round(d.done * d.pct); S.cash += inc; S.month.opex -= inc; bump('rep', 1); news('MR target achieved for ' + COMPANY[d.cid].name + ': incentive credit note ' + inr(inc) + '.', 'good'); }
    else news('MR target for ' + COMPANY[d.cid].name + ' missed (' + Math.round((d.done / d.target) * 100) + '%).', 'warn');
  }
  // tax dues
  for (const d of [...S.dues]) {
    if (S.staff.tax && d.due - S.day <= 3 && S.cash >= d.amt + d.fee) { fileDue(d.id); continue; }
    if (S.day > d.due) { d.fee += 100 + d.amt * 0.0005; bump('rep', -0.1); if (!d.warned) { d.warned = 1; news(d.label + ' is overdue: late fee and interest are adding up. File at Taxation.', 'bad'); } }
  }
  // moods
  bump('sat', S.tickets.length > 2 ? -Math.min(0.6, 0.05 * S.tickets.length) : S.sat < 75 ? 0.15 : 0);
  bump('aware', S.staff.brand * 0.4 - 0.05);
  if (S.scheme && S.scheme.end < S.day) S.scheme = null;
  if (S.season && S.season.end < S.day) S.season = null;
  for (const pid of new Set([...Object.keys(S.vel), ...Object.keys(S.dq)])) S.vel[pid] = (S.vel[pid] || 0) * 0.8 + (S.dq[pid] || 0) * 0.2;
  S.dq = {};
  for (const pid in S.req) { S.req[pid] *= 0.93; if (S.req[pid] < 0.3) delete S.req[pid]; }

  dailyEvent();
  genSpot();
  if ((S.day - 1) % 30 === 0) monthEnd();
  checkQuests();
  if (S.cash < -300000 && netWorth() < 0) { S.over = true; emit('over'); }
  save();
  emit('day');
}
