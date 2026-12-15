// The business advisor: reads the state of the firm and says what to do next.
// Read-only: nothing in here changes S or uses random numbers, so it can run on every screen refresh.
import * as G from './sim.js';
import { GST, COMPANIES, COMPANY, PRODUCTS, SEG, CHANNELS, ROLES, CAMPAIGNS, NAMES } from './data.js';

const { inr, inrS, sum } = G;
const pname = (pid) => G.prod(pid).name;
const pl = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// ───────────────────────── numbers the rules share ─────────────────────────
export const monthCost = () => G.payroll() + 35000 + G.S.rentExtra + 8000 + (G.S.cold ? 15000 : 0) + Math.round(G.S.loan * 0.011);
export const daysToClose = () => 30 - ((G.S.day - 1) % 30);
// cash left after everything that falls due in the next 7 days
export function freeCash() {
  const S = G.S, d = S.day + 7;
  return S.cash - sum(S.payables, (p) => (p.due <= d ? p.amt : 0)) - sum(S.dues, (x) => (x.due <= d ? x.amt + x.fee : 0)) - (daysToClose() <= 7 ? monthCost() : 0);
}
// invoiced orders that the vans cannot carry: nothing else grows until this clears
export const jammed = () => { const n = G.pending().dispatch, c = G.S.vehicles * 15; return n >= 10 && n > c * 1.3; };
// what could safely still be owed to suppliers, given cash, customers' dues and stock
const creditRoom = () => G.S.cash + 0.8 * sum(G.S.recv, (x) => x.amt) + 0.7 * G.invValue() - sum(G.S.payables, (x) => x.amt) - sum(G.S.dues, (x) => x.amt);
function recent(n = 14) {
  const h = G.S.hist.slice(-n), k = Math.max(1, h.length);
  return { days: h.length, rev: sum(h, (x) => x.rev) / k, gp: sum(h, (x) => x.gp) / k };
}
const fillRate = () => (G.S.fillN ? G.S.fillSum / G.S.fillN : 0);
const roomLeft = () => G.capacity() - G.unitsTotal() - G.incomingUnits();
const wanted = (pid) => (G.S.vel[pid] || 0) * (G.S.season && G.S.season.cat === PRODUCTS[pid].cat ? 1.5 : 1);
const cover = (pid) => { const v = wanted(pid); return v > 0.05 ? (G.stock(pid) + G.incomingUnits(pid)) / v : 999; };

// What to buy today. Never more than cash, rack space or the company's minimum order allows.
export function restockPlan() {
  const S = G.S, cand = [];
  const have = new Set(Object.keys(S.inv).filter((p) => PRODUCTS[p]));
  for (const pid in PRODUCTS) if (G.incomingUnits(pid)) have.add(pid);
  let gap = Math.max(0, 21 - have.size);
  for (const pid in PRODUCTS) {
    const p = PRODUCTS[pid], v = wanted(pid), asked = S.req[pid] || 0, left = cover(pid), price = G.buyPrice(pid);
    if ((p.cold && !S.cold) || S.blocked[p.cid]) continue;
    const scheme = S.scheme && S.scheme.cid === p.cid && S.auth[p.cid];
    const days = scheme ? 24 : S.auth[p.cid] ? 14 : 12;
    // aim for two weeks of demand, or a small shelf minimum for products that sell in small numbers
    const target = Math.max(v * days, Math.min(120, 14000 / price)), hold = G.stock(pid) + G.incomingUnits(pid);
    if (have.has(pid) || v > 0.3) {
      const low = hold < target * 0.5;
      if (!low && !(scheme && left < 14)) continue;
      cand.push({ pid, q: target - hold, rank: low ? 0 : 2, w: Math.max(v * price, 300), why: !low ? '10+1 free goods' : hold < 1 ? 'sold out' + (v >= 1 ? ', ' + Math.round(v) + ' wanted a day' : '') : left > 60 ? 'only ' + hold + ' left' : Math.round(left) + ' days of stock left', add: have.has(pid) ? 0 : 1 });
    } else cand.push({ pid, q: target, rank: asked >= 0.5 ? 1 : 3, w: asked * 10 + p.pop + (S.auth[p.cid] ? 2 : 0), why: asked >= 0.5 ? 'customers asked, you had none' : 'new product, widens your range', add: 1 });
  }
  cand.sort((a, b) => a.rank - b.rank || b.w - a.w);
  let cash = Math.max(0, freeCash() - 30000 - (jammed() ? G.UPG.van + 50000 : 0)) * 0.85, credit = Math.max(0, creditRoom()) * 0.6, room = roomLeft() * 0.9; const by = {};
  for (const c of cand) {
    if (c.rank === 3 && gap <= 0) continue;
    const cid = PRODUCTS[c.pid].cid, price = G.buyPrice(c.pid), rate = S.auth[cid] ? 0.4 : 1 + GST; // credit purchases tie up less cash today
    const q = Math.floor(Math.min(c.q, room, cash / (price * rate), S.auth[cid] ? credit / price : Infinity) / 10) * 10;
    if (q < 10) continue;
    room -= q; cash -= q * price * rate; if (S.auth[cid]) credit -= q * price; if (c.add) gap--;
    (by[cid] = by[cid] || []).push({ ...c, cid, q, val: q * price });
  }
  const missed = sum(cand, (c) => (c.rank < 2 && !Object.values(by).flat().some((x) => x.pid === c.pid) ? c.q * G.buyPrice(c.pid) : 0));
  const items = [];
  for (const cid in by) {
    const val = sum(by[cid], (x) => x.val);
    if (S.auth[cid] && val < 26000) { // authorised supply has a ₹25,000 minimum
      const k = 26000 / val, extra = sum(by[cid], (x) => x.q) * (k - 1);
      if (k > 2.5 || extra > room) continue;
      for (const x of by[cid]) { x.q = Math.ceil((x.q * k) / 10) * 10; x.val = x.q * G.buyPrice(x.pid); }
      room -= extra;
    }
    items.push(...by[cid]);
  }
  items.sort((a, b) => a.rank - b.rank || b.w - a.w);
  const total = sum(items, (x) => x.val) * (1 + GST);
  return { items, total, missed, now: sum(items, (x) => (S.auth[x.cid] ? 0 : x.val)) * (1 + GST), companies: new Set(items.map((x) => x.cid)).size };
}

// ───────────────────────── the advice ─────────────────────────
// level 3 = money is being lost, 2 = sales are being held up, 1 = growth
export function advice(all = false) {
  const S = G.S, out = [], p = G.pending(), free = freeCash(), r = recent(), fill = fillRate(), rest = restockPlan();
  const add = (level, score, id, area, title, why, dept, tab = 0, btn = 'Go') => { const x = { level, score, id, area, title, why, dept, tab, btn }; out.push(x); return x; }; // .v = what the advice is about, for actions.js
  const traded = S.fillN >= 8, wide = G.rangeSKUs() >= 16, healthy = traded && fill >= 0.7 && wide;

  // ── cash and deadlines
  const late = S.payables.filter((x) => x.due < S.day);
  if (late.length && S.cash >= Math.min(...late.map((x) => x.amt))) add(3, 99, 'paybill', 'Cash', 'Pay ' + pl(late.length, 'overdue supplier bill'), inr(sum(late, (x) => x.amt)) + ' is overdue. Those companies have stopped supplying you and your reputation falls every day.', 'accounts');
  const soon = S.dues.filter((d) => d.due - S.day <= 5);
  if (soon.length && !S.staff.tax) add(3, 95, 'tax', 'Cash', 'File ' + pl(soon.length, 'tax return'), 'Due ' + (soon[0].due < S.day ? 'already, late fees are running' : 'by ' + G.dateStr(Math.min(...soon.map((d) => d.due)))) + '. Amount to pay: ' + inr(sum(soon, (d) => d.amt + d.fee)) + '.', 'tax');
  const due = S.recv.filter((x) => x.due <= S.day && x.called !== S.day), dueAmt = sum(due, (x) => x.amt);
  const coming = sum(S.recv, (x) => (x.due <= S.day + 5 ? x.amt : 0)) * 0.6; // most of what falls due in time will arrive
  if (free + coming < 0 || (late.length && S.cash < Math.min(...late.map((x) => x.amt)))) add(3, 97, 'short', 'Cash', 'Cash will run short this week', 'Bills, tax and salaries due in 7 days are ' + inr(S.cash - free) + ' against ' + inr(S.cash) + ' in the bank and about ' + inr(coming) + ' expected from customers. Collect first' + (S.loan + 500000 <= G.loanLimit() ? ', then take a ₹5 lakh loan if needed' : '') + '. Hold new buying.', 'accounts');
  if (dueAmt > 20000) add(free + coming < 100000 ? 3 : 2, free + coming < 100000 ? 96 : 73, 'collect', 'Cash', 'Collect ' + inrS(dueAmt) + ' that is due', pl(due.length, 'bill') + ' can be called today. About half pay on the first call, and that cash buys more stock. Use Call all for payment.', 'accounts', 1);
  const exp = S.claimPool.filter((c) => c.type === 'expiry');
  if (exp.length) add(3, 90, 'expired', 'Claims', 'Clear ' + pl(exp.length, 'expired item'), 'A Drug Inspector visit costs ₹25,000 while expired stock is lying here. File what is claimable and write off the rest.', 'claims');
  else if (S.claimPool.some((c) => G.claimPct(c))) { const cs = S.claimPool.filter((c) => G.claimPct(c)); add(2, 45, 'claim', 'Claims', 'File ' + pl(cs.length, 'claim') + ' worth ' + inrS(sum(cs, (c) => c.val * G.claimPct(c))), 'Companies pay 8 to 20 days after filing. It is free money: use File all claims.', 'claims'); }
  const rets = G.returnsDue(), old = rets.filter((x) => S.day - x.arrive >= 6);
  if (rets.length) add(old.length ? 3 : 2, old.length ? 80 : 44, 'returns', 'Claims', 'Settle ' + pl(rets.length, 'customer return'), (old.length ? 'Some have waited ' + Math.max(...old.map((x) => S.day - x.arrive)) + ' days. ' : '') + 'After 10 days the customer deducts the money and satisfaction drops. Refusing costs 1.2 satisfaction each.', 'claims', 1);
  if (S.tickets.length) add(S.tickets.length > 6 ? 3 : 2, 62 + S.tickets.length, 'tickets', 'Sales', 'Answer ' + pl(S.tickets.length, 'complaint'), (S.tickets.length > 2 ? 'More than 2 open complaints pull satisfaction down daily. ' : '') + 'An apology call is free; a credit note or replacement wins back more satisfaction.', 'cr');

  // ── orders stuck on the way to the customer
  const canBill = S.orders.filter((o) => o.st === 'ok' && G.fillable(o) >= 0.05 && !G.creditBlock(o.cust, o.seg)).length;
  const canShip = Math.min(p.dispatch, S.shipLeft);
  if (p.sales || canBill || canShip) {
    const steps = [p.sales && 'accept ' + p.sales + ' at Sales', canBill && 'invoice ' + canBill + ' at Billing', canShip && 'ship ' + canShip + ' at Dispatch'].filter(Boolean);
    const first = p.sales ? 'sales' : canBill ? 'billing' : 'dispatch', help = [['sales', p.sales], ['billing', canBill], ['dispatch', canShip]].find(([k, n]) => n > 3 && !S.staff[k]);
    add(2, 88, 'orders', 'Sales', 'Move today’s orders out', 'Do this in order: ' + steps.join(', ') + '. Orders lapse about 5 days after they arrive.' + (help ? ' A ' + ROLES[help[0]][0] + ' (HR) would do part of this every morning.' : ''), first);
  }
  const jam = jammed();
  if (jam && S.cash > G.UPG.van + 50000) add(3, 94, 'van', 'Sales', 'Buy another delivery van', p.dispatch + ' invoiced orders worth ' + inrS(sum(S.orders.filter((o) => o.st === 'billed'), (o) => o.amt + o.gst)) + ' are waiting, and you can ship only ' + G.shipCap() + ' a day. A van costs ' + inrS(G.UPG.van) + ' and adds 15 a day.', 'ops');
  else if (jam) add(2, 89, 'savevan', 'Sales', 'Save up for a second van', p.dispatch + ' invoiced orders are stuck. Collect dues and hold new buying until you have ' + inrS(G.UPG.van + 50000) + ': shipping faster brings the cash back.', 'accounts', 1);
  const held = new Set(S.orders.filter((o) => o.st === 'ok' && G.creditBlock(o.cust, o.seg)).map((o) => o.cust));
  if (held.size) add(2, 50, 'held', 'Cash', pl(held.size, 'customer') + ' blocked by credit control', 'Their orders will lapse. Call for payment, offer 2% off, or raise the limit for good payers.', 'accounts', 1);

  // ── stock
  const urgent = rest.items.filter((x) => x.rank === 0), askd = rest.items.filter((x) => x.rank === 1), fresh = rest.items.filter((x) => x.rank === 3), schm = rest.items.filter((x) => x.rank === 2);
  const names = (a) => a.slice(0, 3).map((x) => pname(x.pid)).join(', ') + (a.length > 3 ? ' and ' + (a.length - 3) + ' more' : '');
  if (urgent.length) add(2, 86, 'restock', 'Restocking', 'Restock ' + pl(urgent.length, 'fast seller'), names(urgent) + '. Less than 5 days of stock left, and empty racks lose sales.', 'advisor', 1, 'See buy list');
  else if (askd.length || fresh.length) {
    const n = askd.length + fresh.length;
    add(2, 70, 'range', 'Restocking', 'Add ' + pl(n, 'product') + ' to your range', (askd.length ? 'Customers asked for ' + names(askd) + '. ' : '') + 'You stock ' + G.rangeSKUs() + ' products. Order flow is ' + Math.round(G.breadth() * 100) + '%; about 18 products gives 100%.', 'advisor', 1, 'See buy list');
  }
  const use = G.unitsTotal() + G.incomingUnits(), capUse = use / G.capacity();
  if (capUse > 0.85 && free > G.UPG.racks + 100000) add(2, 83, 'racks', 'Restocking', 'Add storage racks', 'Racks are ' + Math.round(capUse * 100) + '% full, so purchase orders get refused. ' + inrS(G.UPG.racks) + ' adds 25,000 units of space.', 'ops');
  else if (capUse > 0.85) {
    const slow = Object.keys(S.inv).filter((x) => PRODUCTS[x] && S.day > 15 && G.stock(x) > 200 && cover(x) > 60).sort((a, b) => G.stock(b) - G.stock(a))[0];
    if (slow) add(2, 66, 'slow', 'Restocking', 'Sell slow stock: ' + pname(slow), G.stock(slow) + ' units, ' + (cover(slow) > 365 ? 'over a year' : Math.round(cover(slow)) + ' days') + ' of demand. The trade market takes it at about 8% below PTS and frees rack space.', 'purchase', 1).v = slow;
  }
  const xs = G.exchangeable(), xcan = xs.filter((x) => x.can && x.e - S.day <= 45 && x.q / Math.max(0.1, S.vel[x.pid] || 0) > x.e - S.day), xno = xs.filter((x) => !x.can && x.e - S.day <= 25 && x.q / Math.max(0.1, S.vel[x.pid] || 0) > x.e - S.day);
  if (xcan.length && free > sum(xcan, (x) => x.fee)) add(2, 64, 'exchange', 'Restocking', 'Exchange ' + pl(xcan.length, 'short-dated batch', 'short-dated batches'), inrS(sum(xcan, (x) => x.q * x.c)) + ' of stock will expire before it sells. The company swaps it for fresh stock at a 12% charge.', 'claims', 2).v = [...new Set(xcan.map((x) => x.pid))];
  if (xno.length) add(2, 63, 'liquidate', 'Restocking', 'Sell off ' + pl(xno.length, 'batch', 'batches') + ' close to expiry', inrS(sum(xno, (x) => x.q * x.c)) + ' will not sell in time and cannot be exchanged. The trade market still pays about 8% below PTS for it; after expiry it is worth nothing.', 'purchase', 1).v = xno.reduce((o, x) => { o[x.pid] = (o[x.pid] || 0) + x.q; return o; }, {});

  const wantCash = rest.missed;
  if (wantCash > 60000 && S.loan + 500000 <= G.loanLimit() && S.day > 2 && capUse < 0.8 && (!r.days || r.gp * 30 > S.loan * 0.03 || S.day < 20)) add(2, 79, 'loan', 'Cash', 'Borrow ₹5 lakh to fill the racks', 'You are short of cash for about ' + inrS(wantCash) + ' of stock that customers want. The loan costs ₹5,500 a month; that stock usually earns several times more.', 'accounts');

  // ── better purchase
  if (S.season) {
    const low = Object.keys(PRODUCTS).filter((x) => PRODUCTS[x].cat === S.season.cat && (S.cold || !PRODUCTS[x].cold) && (!G.stock(x) && !G.incomingUnits(x) || cover(x) < 5));
    if (low.length && S.season.end - S.day >= 3 && free > 60000) add(2, 72, 'season', 'Purchase', 'Stock up on ' + S.season.cat + ' products', 'Demand nearly doubles until ' + G.dateStr(S.season.end) + '. Short or missing: ' + low.slice(0, 3).map(pname).join(', ') + '.', 'purchase', 3);
  }
  if (schm.length) add(2, 74, 'scheme', 'Purchase', 'Use the 10+1 scheme at ' + COMPANY[S.scheme.cid].name, 'One free unit with every 10, so about 9% cheaper. Ends ' + G.dateStr(S.scheme.end) + '. Buy 3 weeks of stock: ' + names(schm) + '.', 'advisor', 1, 'See buy list');
  const lots = S.spot.filter((l) => l.price < G.buyPrice(l.pid) * 0.92 && l.q * l.price * (1 + GST) < free * 0.35 && l.q < roomLeft() * 0.5 && (S.vel[l.pid] || 0) * l.shelf * 0.6 > l.q + G.stock(l.pid)).sort((a, b) => a.price / G.buyPrice(a.pid) - b.price / G.buyPrice(b.pid));
  if (lots.length) { const l = lots[0]; add(1, 71, 'spot', 'Purchase', 'Trade market bargain: ' + pname(l.pid), l.q + ' units at ' + inr(l.price) + ', ' + Math.round((1 - l.price / G.buyPrice(l.pid)) * 100) + '% under your normal rate. At your current demand it sells before its ' + l.shelf + '-day expiry. Gone tomorrow.', 'purchase', 1).v = l.id; }
  const au = COMPANIES.filter((c) => !S.auth[c.id] && S.rep >= c.repNeed && free > c.deposit + (wide ? 250000 : 500000) && c.pids.some((x) => S.known[x]))
    .map((c) => ({ c, v: sum(c.pids, (x) => (S.vel[x] || 0) * G.buyPrice(x)) })).filter((x) => x.v * 30 > 40000).sort((a, b) => b.v / b.c.deposit - a.v / a.c.deposit)[0];
  if (au) add(1, 76, 'auth', 'Purchase', 'Become authorised distributor of ' + au.c.name, 'You sell about ' + inrS(au.v * 30) + ' a month of its products. Authorisation cuts your rate by 3%, gives ' + au.c.credit + ' days credit, schemes and expiry claims. Refundable deposit: ' + inrS(au.c.deposit) + '.', 'purchase').v = au.c.id;

  // ── growth: only when the money is safe and orders are being filled
  const trio = ['billing', 'dispatch', 'sales'].find((k) => !S.staff[k] && !(k === 'sales' && S.app));
  if (S.day >= 4 && trio && free > 150000) add(1, 78, 'hire', 'Growth', 'Hire a ' + ROLES[trio][0], ROLES[trio][2] + ' for ' + inr(ROLES[trio][1]) + ' a month. The first hires run the order loop, so you can work on growth.', 'hr').v = trio;
  else if (!trio && p.dispatch > 3 && !jam && p.dispatch > S.staff.dispatch * 6 && S.staff.dispatch < 5 && free > 100000) add(1, 75, 'hiredisp', 'Growth', 'Hire another Dispatch Helper', p.dispatch + ' orders are waiting and your team ships ' + S.staff.dispatch * 6 + ' a day. One more adds 6 a day for ' + inr(ROLES.dispatch[1]) + ' a month.', 'hr');
  else if (!trio && !S.staff.cr && S.tickets.length >= 3 && r.gp * 30 > 150000) add(1, 70, 'hirecr', 'Growth', 'Hire a Customer Care Executive', 'Answers 3 complaints every day for ' + inr(ROLES.cr[1]) + ' a month, which keeps satisfaction and orders up.', 'hr');
  else if (!trio && !S.staff.claims && S.claimPool.length + rets.length >= 3 && r.gp * 30 > 150000) add(1, 69, 'hireclaims', 'Growth', 'Hire a Claims Clerk', 'Files claims, settles returns and swaps short-dated stock every day for ' + inr(ROLES.claims[1]) + ' a month.', 'hr');
  else if (!trio && !S.staff.accounts && r.rev && sum(S.recv, (x) => x.amt) / r.rev > 20 && r.gp * 30 > 200000) add(1, 66, 'hireacc', 'Growth', 'Hire an Accountant', 'Customers hold ' + inrS(sum(S.recv, (x) => x.amt)) + ' of your money. An Accountant makes them pay sooner, for ' + inr(ROLES.accounts[1]) + ' a month.', 'hr');
  else if (!S.staff.purchase && G.authCount() >= 4 && r.gp * 30 > 150000) add(1, 60, 'hirebuyer', 'Growth', 'Hire a Purchase Officer', 'Re-orders fast sellers every morning from your ' + G.authCount() + ' authorised companies, for ' + inr(ROLES.purchase[1]) + ' a month.', 'hr');
  else if (!S.staff.analytics && r.days >= 10 && r.gp * 30 * 0.08 > ROLES.analytics[1] * 1.2) add(1, 58, 'analyst', 'Analytics', 'Hire a Data Analyst', 'Orders rise 8%, worth about ' + inrS(r.gp * 30 * 0.08) + ' a month to you against a salary of ' + inr(ROLES.analytics[1]) + '. Analytics then also lists your lost sales by product.', 'hr');
  if (healthy && free > 80000) {
    const busy = S.orders.length >= 45;
    const gpd = (k) => (S.tot.rev[k] - S.tot.cogs[k]) / Math.max(1, S.day - 1); // gross profit per day by channel
    for (const [id, k] of [['retail', 'R'], ['trade', 'W'], ['cme', 'M']]) {
      const c = CAMPAIGNS.find((x) => x.id === id), cost = G.campCost(c), gain = gpd(k) * 30 * (id === 'cme' ? 0.5 : 0.4) * fill;
      if (!busy && !G.camp(id) && free > cost + 100000 && gain > cost * 1.3) add(1, 68 + Math.min(6, gain / cost), 'camp_' + id, 'Sales', 'Run ' + c.name, c.desc + '. Expected extra profit about ' + inrS(gain) + ' for ' + inrS(cost) + '.', 'marketing');
    }
    if (!S.app) { const c = CAMPAIGNS.find((x) => x.id === 'app'), cost = G.campCost(c); if (free > cost + 350000 && fill >= 0.75) add(1, 77, 'app', 'Sales', 'Launch the Online B2B portal', inrS(cost) + ' once. All demand rises 15%, orders arrive already accepted, and online buyers pay in advance.', 'sales', 4); }
    if (S.custs.E.length < NAMES.E.length && !G.ePharmNeeds() && free > SEG.E.add + 400000 && capUse < 0.8 && p.dispatch < G.shipCap() && !busy && (S.day % 3 === 0 || !S.custs.E.length)) add(1, 61, 'epharm', 'Sales', 'List on another e-pharmacy', 'Big, frequent orders for a ' + inrS(SEG.E.add) + ' listing fee. They pay after 30 days and fine late or short orders, so keep stock ready.', 'sales', 4);
    if (!busy && p.dispatch < G.shipCap()) {
      const seg = ['M', 'R', 'W'].filter((k) => S.custs[k].length < NAMES[k].length && free > SEG[k].add + 120000)
        .map((k) => { const n = S.custs[k].length || 1; return { k, g: Math.max(0, gpd(k)) * 30 / n }; }).sort((a, b) => b.g / SEG[b.k].add - a.g / SEG[a.k].add)[0];
      if (seg && seg.g * 4 > SEG[seg.k].add) add(1, 73, 'cust_' + seg.k, 'Sales', 'Onboard a new ' + SEG[seg.k].short.toLowerCase() + ' account', 'Each one has earned you about ' + inrS(seg.g) + ' gross profit a month, for a one-time ' + inrS(SEG[seg.k].add) + '.', 'sales', 2);
    }
    if (S.custs.H.length < NAMES.H.length && S.rep >= 60 && free > 600000 && r.gp * 30 > 150000) add(1, 52, 'tender', 'Sales', 'Bid for a hospital tender', 'Your chance is about ' + Math.round(Math.min(1, 0.3 + S.rep / 200) * 100) + '% at reputation ' + Math.round(S.rep) + '. Hospitals order ₹22,000 to ₹55,000 per item but pay after 45 days, so keep cash spare.', 'marketing');
  }
  const dry = S.brands.filter((b) => G.stock(b.id) + G.incomingUnits(b.id) < Math.max(50, (S.vel[b.id] || 0) * 10));
  if (dry.length && free > 150000) add(2, 75, 'batch', 'Own brand', 'Manufacture more ' + dry[0].name, 'Only ' + G.stock(dry[0].id) + ' left and a batch takes 6 days. Own brand earns 45 to 58% margin, far above any company product.', 'brand').v = dry[0].id;
  if (!S.brands.length && healthy && free > 600000) add(1, 67, 'brand', 'Own brand', 'Launch your own brand', 'Licence and trademark cost ₹1.5 lakh. Margin is 45 to 58%, against ' + (r.rev ? Math.round((r.gp / r.rev) * 100) + '%' : '3 to 12%') + ' on what you sell now.', 'brand');
  if (S.brands.length && S.aware < 50 && free > 250000 && G.stock(S.brands[0].id) > 50) add(1, 57, 'blitz', 'Own brand', 'Build own-brand awareness', 'Awareness is ' + Math.round(S.aware) + ' of 100, and it decides how often customers add your brand. The Launch Blitz adds 20.', 'marketing');

  // ── using the numbers
  const slowPay = S.recv.filter((x) => S.day - x.due > 7 && G.grade(x.cust) === 'C');
  if (slowPay.length && S.cpol === 'open') add(2, 59, 'credit', 'Cash', 'Turn on credit control', pl(new Set(slowPay.map((x) => x.cust)).size, 'slow payer') + ' owe you ' + inrS(sum(slowPay, (x) => x.amt)) + ' more than a week late. They can default from 15 days late.', 'accounts', 1);
  if (S.loan > 0 && free > S.loan + 1200000) add(1, 40, 'repay', 'Cash', 'Repay your loan', 'It costs ' + inr(S.loan * 0.011) + ' a month in interest and you have cash to spare.', 'accounts');
  const best = Object.keys(CHANNELS).filter((k) => k !== 'T' && k !== 'O' && S.tot.rev[k] > 50000).map((k) => ({ k, m: 1 - S.tot.cogs[k] / S.tot.rev[k] })).sort((a, b) => b.m - a.m);
  if (best.length > 1 && (all || S.day % 5 === 0)) { const a = best[0], z = best[best.length - 1]; add(1, 35, 'mix', 'Analytics', CHANNELS[a.k] + ' is your best-margin channel', 'It earns ' + (a.m * 100).toFixed(1) + '% against ' + (z.m * 100).toFixed(1) + '% from ' + CHANNELS[z.k] + '. When cash or stock is tight, serve it first.', 'advisor', 2, 'My numbers'); }
  if (traded && fill < 0.75) add(2, 69, 'fill', 'Analytics', 'Raise your fill rate from ' + Math.round(fill * 100) + '%', 'You deliver only ' + Math.round(fill * 100) + '% of what customers order. Buy deeper in fast sellers before paying for campaigns or new accounts.', 'sales', 1);

  // ── nothing pressing: a daily lesson, so the box always has something useful
  const L = [
    ['Check Market Demand', 'It shows best sellers with days of stock left, and what customers asked for that you did not have.', 'sales', 1],
    ['Compare channel margins', 'Open Analytics: grow the channels with high margin, and use low-margin ones only to fill spare capacity.', 'analytics', 0],
    ['Look through the trade market', 'New lots arrive daily at 5 to 18% below PTS. Buy only what sells before the expiry shown.', 'purchase', 1],
    ['Review credit limits', 'Raise limits for A payers so they can buy more, and cut them for C payers.', 'accounts', 1],
  ];
  const t = L[S.day % L.length]; add(0, 1, 'lesson', 'Tip', t[0], t[1], t[2], t[3]);

  out.sort((a, b) => b.level - a.level || b.score - a.score);
  if (all) return out;
  const sn = (S.seen && S.seen._later) || {};
  return out.filter((x) => !(sn[x.id] > S.day));
}
// why the growth ideas are missing from the list, in the player's words
export function growthWaits() {
  const S = G.S, fill = fillRate(), w = [];
  if (S.fillN < 8) return 'Ideas for growing a channel appear after your first 8 invoices (' + S.fillN + ' so far).';
  if (fill < 0.7) w.push('raise the fill rate from ' + Math.round(fill * 100) + '% to 70%');
  if (G.rangeSKUs() < 16) w.push('stock 16 products or more (you have ' + G.rangeSKUs() + ')');
  if (jammed()) w.push('clear the orders waiting at Dispatch');
  if (freeCash() < 150000) w.push('build free cash above ₹1.5 lakh (now ' + inrS(freeCash()) + ')');
  return w.length ? 'Before paying for more customers: ' + w.join(', ') + '.' : '';
}
// the short list for the main screen: the most urgent items, but always keep room for one growth idea
export function top(n = 4) {
  const a = advice(), pick = a.slice(0, n), g = a.find((x) => x.level === 1 && x.score > 50);
  if (g && pick.length === n && !pick.some((x) => x.level < 2)) pick[n - 1] = g;
  return pick;
}

// ───────────────────────── "what do my numbers mean?" ─────────────────────────
export function numbers() {
  const S = G.S, r = recent(30), rows = [], gm = r.rev ? r.gp / r.rev : 0, fill = fillRate(), rc = sum(S.recv, (x) => x.amt);
  const row = (name, val, target, ok, tip) => rows.push({ name, val, target, ok, tip });
  const be = gm > 0.005 ? monthCost() / 30 / gm : 0;
  row('Average daily sales', r.days ? inrS(r.rev) : '–', be ? 'over ' + inrS(be) : '–', be ? r.rev > be : null, be ? 'You need ' + inr(be) + ' of sales a day to cover salaries, rent and power. Everything above that is profit, before campaigns and freight.' : 'Appears after your first sales.');
  row('Gross margin', r.rev ? (gm * 100).toFixed(1) + '%' : '–', '8% or more', r.rev ? gm >= 0.08 : null, 'Raise it with own brand, clinics and retail, company authorisations (3% cheaper) and 10+1 schemes.');
  row('Fill rate', S.fillN ? Math.round(fill * 100) + '%' : '–', '85% or more', S.fillN ? fill >= 0.85 : null, 'Share of ordered value you delivered since you opened. Low means you run out: buy fast sellers for 10 to 14 days.');
  row('Order flow from range', Math.round(G.breadth() * 100) + '%', '100%', G.breadth() >= 1, 'You stock ' + G.rangeSKUs() + ' products. About 18 gives full order flow, 21 gives the maximum of 110%.');
  row('Debtor days', r.rev ? Math.round(rc / r.rev) : '–', 'under 25', r.rev ? rc / r.rev < 25 : null, 'Days of sales stuck with customers. Bring it down with Call all for payment, an Accountant and credit limits.');
  row('Inventory days', r.rev ? Math.round(G.invValue() / r.rev) : '–', '8 to 25', r.rev ? G.invValue() / r.rev >= 8 && G.invValue() / r.rev <= 25 : null, 'Below 8 you lose sales; above 25 cash sleeps on the racks and may expire.');
  row('Satisfaction', Math.round(S.sat), '75 or more', S.sat >= 75, 'Drives how often customers order and how fast they pay. Ship on time and answer complaints.');
  row('Free cash for 7 days', inrS(freeCash()), 'above ₹1 lakh', freeCash() > 100000, 'Bank balance after supplier bills, tax and month-end costs due this week. Spend from this, not from the bank balance.');
  return rows;
}
