// Carries out a piece of advice. Works on the sim only (no screen code), so the same table can be tested outside the browser.
import * as G from './sim.js';
import * as ADV from './advisor.js';
import { GST, COMPANY, PRODUCTS, SEG, CHANNELS, ROLES, CAMPAIGNS, OWN_COST_F } from './data.js';

const { inr, inrS, sum } = G;
const ok = (msg, more) => ({ ok: true, msg, ...more }), no = (msg) => ({ ok: false, msg });
function each(list, fn) { let n = 0, last = null; for (const x of [...list]) { const r = fn(x); if (r.ok) n++; else last = r; } return { n, last }; }
const done = (r, msg) => (r.n ? ok(msg(r.n)) : r.last || no('Nothing left to do here.'));

const late = () => G.S.payables.filter((p) => p.due < G.S.day);
const taxes = () => G.S.dues.filter((d) => d.due - G.S.day <= 5);
const toCall = () => G.S.recv.filter((r) => r.due <= G.S.day && r.called !== G.S.day);
const campOf = (id) => CAMPAIGNS.find((c) => c.id === id);
const swapFee = (pids) => sum(G.exchangeable().filter((b) => b.e - G.S.day <= 45 && pids.includes(b.pid)), (b) => b.fee);
const surplus = (pid) => Math.floor(G.stock(pid) - (G.S.vel[pid] || 0) * 30); // keep a month of demand
function batchSize(id) {
  const unit = G.prod(id).mrp * OWN_COST_F * (1 + GST), want = Math.min(5000, Math.max(1000, (G.S.vel[id] || 0) * 30));
  return Math.max(500, Math.floor(Math.min(want, (ADV.freeCash() * 0.4) / unit, G.capacity() - G.unitsTotal() - G.incomingUnits()) / 500) * 500);
}
function buyPlan() {
  const p = ADV.restockPlan(), by = {}; let n = 0, items = 0, last = null;
  for (const x of p.items) (by[x.cid] = by[x.cid] || {})[x.pid] = x.q;
  for (const cid in by) { const r = G.placePO(cid, by[cid]); if (r.ok) { n++; items += Object.keys(by[cid]).length; } else last = COMPANY[cid].name + ': ' + r.msg; }
  return n ? ok(items + ' product(s) ordered from ' + n + ' compan' + (n === 1 ? 'y' : 'ies') + '.' + (last ? ' Not placed · ' + last : '')) : no(last || 'Nothing needs buying right now.');
}
const buy = {
  when: () => ADV.restockPlan().items.length > 0,
  label: () => 'Place orders', cost: () => ADV.restockPlan().now, part: true, run: buyPlan,
  note: () => { const p = ADV.restockPlan(); return p.items.length + ' product(s), ' + inrS(p.total) + ' incl. GST' + (p.total - p.now > 1 ? ', of which ' + inrS(p.total - p.now) + ' on credit' : ''); },
};
const hire = (role) => ({ cost: (x) => ROLES[role || x.v][1] * 0.5, run: (x) => G.hire(role || x.v) });
const camp = (id) => ({ cost: () => G.campCost(campOf(id)), run: () => G.runCampaign(id) });
const cust = (k) => ({ cost: () => SEG[k].add, run: () => G.addCustomer(k) });

// label = button text, cost = cash that leaves the bank now, part = can be done partly, solo = never included in "Do all"
const ACT = {
  paybill: { label: () => 'Pay', cost: () => sum(late(), (p) => p.amt), part: true, run: () => done(each(late(), (p) => G.payNow(p.id)), (n) => n + ' bill(s) paid.') },
  tax: { label: () => 'File', cost: () => sum(taxes(), (d) => d.amt + d.fee), part: true, run: () => done(each(taxes(), (d) => G.fileDue(d.id)), (n) => n + ' return(s) filed.') },
  collect: {
    label: () => 'Call all',
    run: () => { const l = toCall(), had = G.S.collected, r = each(l, (x) => G.callCustomer(x.id)); return l.length ? ok(r.n + ' of ' + l.length + ' bill(s) paid: ' + inr(G.S.collected - had) + ' received.') : no('No due bills left to call today.'); },
  },
  expired: { label: () => 'Claim or write off', run: () => done(each(G.S.claimPool.filter((c) => G.claimPct(c) || c.type === 'expiry'), (c) => (G.claimPct(c) ? G.fileClaim(c.id) : G.writeOff(c.id))), (n) => n + ' item(s) claimed or written off.') },
  claim: { label: () => 'File all', run: () => done(each(G.S.claimPool.filter((c) => G.claimPct(c)), (c) => G.fileClaim(c.id)), (n) => n + ' claim(s) filed.') },
  returns: { label: () => 'Credit note for all', run: () => done(each(G.returnsDue(), (r) => G.settleReturn(r.id, 'credit')), (n) => n + ' return(s) settled by credit note.') },
  tickets: { label: () => 'Apology call to all', run: () => done(each(G.S.tickets, (t) => G.resolveTicket(t.id, 0)), (n) => 'Apology calls made for ' + n + ' complaint(s).') },
  orders: {
    run: () => {
      const a = each(G.S.orders.filter((o) => o.st === 'new'), (o) => G.acceptOrder(o.id)), b = each(G.S.orders.filter((o) => o.st === 'ok'), (o) => G.billOrder(o.id)), c = each(G.S.orders.filter((o) => o.st === 'billed'), (o) => G.shipOrder(o.id));
      return a.n + b.n + c.n ? ok(a.n + ' accepted, ' + b.n + ' invoiced, ' + c.n + ' shipped.', { shipped: c.n }) : b.last || c.last || no('No order can move right now.');
    },
  },
  van: { cost: () => G.UPG.van, run: () => G.upgrade('van') },
  racks: { cost: () => G.UPG.racks, run: () => G.upgrade('racks') },
  restock: buy, range: buy, scheme: buy,
  slow: { label: (x) => 'Sell ' + surplus(x.v), run: (x) => { const s = G.stock(x.v), q = surplus(x.v); return s && q > 0 ? G.tradeSell(x.v, (q + 0.5) / s > 1 ? 1 : (q + 0.5) / s) : no('Nothing left to sell.'); }, note: () => 'Keeps a month of stock and sells the rest' },
  exchange: { label: () => 'Exchange', cost: (x) => swapFee(x.v), part: true, run: (x) => done(each(x.v, (pid) => G.exchangeStock(pid, 45)), (n) => n + ' product(s) sent back for fresh stock.') },
  liquidate: { label: () => 'Sell them', run: (x) => done(each(Object.keys(x.v), (pid) => G.tradeSell(pid, Math.min(1, (x.v[pid] + 0.5) / Math.max(1, G.stock(pid))))), (n) => n + ' short-dated product(s) sold to the trade.') },
  loan: { label: () => 'Borrow ₹5 L', run: () => G.takeLoan(500000) },
  spot: { label: () => 'Buy lot', cost: (x) => { const l = G.S.spot.find((s) => s.id === x.v); return l ? l.q * l.price * (1 + GST) : 0; }, run: (x) => G.buySpot(x.v) },
  auth: { label: () => 'Pay deposit', cost: (x) => COMPANY[x.v].deposit, run: (x) => G.authorise(x.v) },
  hire: hire(), hiredisp: hire('dispatch'), hirecr: hire('cr'), hireclaims: hire('claims'), hireacc: hire('accounts'), hirebuyer: hire('purchase'), analyst: hire('analytics'),
  camp_retail: camp('retail'), camp_trade: camp('trade'), camp_cme: camp('cme'), app: camp('app'), blitz: camp('blitz'),
  tender: { ...camp('tender'), label: () => 'Bid', solo: true },
  cust_R: cust('R'), cust_W: cust('W'), cust_M: cust('M'), epharm: cust('E'),
  batch: { label: (x) => 'Make ' + batchSize(x.v), cost: (x) => batchSize(x.v) * G.prod(x.v).mrp * OWN_COST_F * (1 + GST), run: (x) => G.manufacture(x.v, batchSize(x.v)) },
  credit: { label: () => 'Enforce limits', run: () => G.setPolicy('limit') },
  repay: { label: () => 'Repay', cost: () => G.S.loan, run: () => G.repayLoan(G.S.loan) },
};

// what the button for this advice should say, or null when it needs your own decision at the desk
export function offer(x) {
  const a = ACT[x.id]; if (!a || (a.when && !a.when())) return null;
  const cost = a.cost ? a.cost(x) : 0;
  return { label: a.label ? a.label(x) : 'Do it', cost, note: a.note ? a.note(x) : '', off: !a.part && cost > G.S.cash, solo: !!a.solo };
}
// always works from today's numbers: the advice may have changed since the button was drawn
export function apply(id) {
  const x = ADV.advice(true).find((y) => y.id === id), a = x && ACT[id];
  return a && (!a.when || a.when()) ? a.run(x) : no('This is no longer needed.');
}
// one after the other, checking the numbers again before each, so later steps stay within the cash that is left
export function applyAll(ids) {
  const start = G.S.cash, owed = G.S.loan, had = G.S.collected, did = [], not = []; let shipped = 0;
  for (const id of ids) {
    const x = ADV.advice(true).find((y) => y.id === id);
    if (!x || !ready(x)) { not.push(id); continue; }
    const r = runOne(x); if (r.ok) { did.push(id); shipped += r.shipped || 0; } else not.push(id);
  }
  return { ok: did.length > 0, did, not, shipped, got: G.S.collected - had, net: G.S.cash - start, msg: did.length + ' of ' + ids.length + ' suggestion(s) done. Bank balance ' + (G.S.cash >= start ? 'up ' : 'down ') + inr(Math.abs(G.S.cash - start)) + (G.S.loan > owed ? ', including a new loan of ' + inrS(G.S.loan - owed) : '') + '.' + (not.length ? ' The rest no longer fit today’s cash or stock.' : '') };
}

// Today's Advice: always takes the most urgent item next, including follow-ups that open up on the way (accepted stock, freed cash).
// It borrows only if the loan was already on the page when the button was pressed.
export function applyToday() {
  const first = queue('advisor'), mayBorrow = first.includes('loan'), tried = new Set(), buys = ['restock', 'range', 'scheme'];
  const start = G.S.cash, owed = G.S.loan, did = []; let shipped = 0;
  for (let i = 0; i < 40; i++) {
    const x = ADV.advice().find((y) => !tried.has(y.id) && (y.id !== 'loan' || mayBorrow) && ready(y)); if (!x) break;
    for (const id of buys.includes(x.id) ? buys : [x.id]) tried.add(id);
    const r = runOne(x); if (r.ok) { did.push(x.title); shipped += r.shipped || 0; }
  }
  if (!did.length) return no('Nothing could be done right now.');
  return ok(did.length + ' thing(s) done: ' + did.slice(0, 4).join(', ') + (did.length > 4 ? ' and ' + (did.length - 4) + ' more' : '') + '. Bank balance ' + (G.S.cash >= start ? 'up ' : 'down ') + inr(Math.abs(G.S.cash - start)) + (G.S.loan > owed ? ', including a new loan of ' + inrS(G.S.loan - owed) : '') + '.', { did, shipped });
}

// ───────────────────────── what the Analytics numbers suggest ─────────────────────────
const margin = (k) => { const t = G.S.tot; return t.rev[k] ? 1 - t.cogs[k] / t.rev[k] : 0; };
const pc = (v) => (v * 100).toFixed(1) + '%';
const chan = (k) => () => CHANNELS[k] + ' margin ' + (G.S.tot.rev[k] ? pc(margin(k)) : '–');
const fillTxt = () => 'Fill rate ' + (G.S.fillN ? Math.round((G.S.fillSum / G.S.fillN) * 100) + '%' : '–');
const daysOf = (v) => { const h = G.S.hist.slice(-30), r = sum(h, (d) => d.rev); return r > 0 ? Math.round(v / (r / h.length)) : '–'; };
const debt = () => 'Debtor days ' + daysOf(sum(G.S.recv, (r) => r.amt)), inv = () => 'Inventory days ' + daysOf(G.invValue());
const blend = () => { const t = G.S.tot, r = sum(Object.values(t.rev), (v) => v); return 'Gross margin ' + (r ? pc(1 - sum(Object.values(t.cogs), (v) => v) / r) : '–'); };
const SEE = {
  collect: debt, credit: debt, loan: fillTxt, restock: fillTxt, range: fillTxt, scheme: blend, fill: fillTxt, racks: inv, slow: inv, exchange: inv, liquidate: inv,
  van: () => G.pending().dispatch + ' orders waiting', auth: blend, spot: blend, analyst: () => 'Daily sales',
  cust_R: chan('R'), cust_W: chan('W'), cust_M: chan('M'), camp_retail: chan('R'), camp_trade: chan('W'), camp_cme: chan('M'), epharm: chan('E'), app: chan('B'), tender: chan('H'),
  brand: blend, batch: chan('O'), blitz: chan('O'),
};
// the order matters: company authorisation brings supplier credit, so it goes before buying stock
const ORDER = ['collect', 'slow', 'liquidate', 'exchange', 'credit', 'auth', 'van', 'restock', 'range', 'scheme', 'fill', 'loan'];
const rank = (x) => { const i = ORDER.indexOf(x.id); return i < 0 ? ORDER.length : i; };
// all "Do all" buttons together do each of these at most once a day; the day it was last done is kept in the save
const DAILY = { restock: '_buy', range: '_buy', scheme: '_buy', spot: '_lot', loan: '_loan' };
const usedUp = (id) => !!DAILY[id] && G.S.seen[DAILY[id]] === G.S.day;
export const usedToday = () => [['restock', 'restocked'], ['spot', 'bought a trade market lot'], ['loan', 'borrowed']].filter(([id]) => usedUp(id)).map(([, t]) => t);
const ready = (x) => { const o = offer(x); return !!o && !o.off && !o.solo && !usedUp(x.id); };
const runOne = (x) => { const r = ACT[x.id].run(x); if (r.ok && DAILY[x.id]) G.S.seen[DAILY[x.id]] = G.S.day; return r; };
// what "Do all" starts with: for Analytics its own list, for Today's Advice the page from top to bottom, minus items set to Later
export function queue(where) {
  let bought = false;
  return (where === 'analytics' ? insights().list : ADV.advice()).filter((x) => {
    if (!ready(x)) return false;
    if (ACT[x.id] === buy) { if (bought) return false; bought = true; } // one round of buying per click
    return true;
  }).map((x) => x.id);
}
export function insights() {
  const S = G.S, all = ADV.advice(true), list = []; let bought = false;
  for (const x of all) {
    if (!SEE[x.id] || (x.id === 'fill' && bought)) continue; // the buying list is the answer to a low fill rate
    if (ACT[x.id] === buy) { if (bought || !buy.when()) continue; bought = true; } // one buying list, shown once
    list.push({ ...x, see: SEE[x.id]() });
  }
  // money in first, then company credit, then stock, then growth
  list.sort((a, b) => rank(a) - rank(b));
  const say = [], ks = Object.keys(CHANNELS).filter((k) => k !== 'T' && k !== 'O' && S.tot.rev[k] > 50000).sort((a, b) => margin(b) - margin(a));
  if (ks.length > 1) { const a = ks[0], z = ks[ks.length - 1]; say.push(CHANNELS[a] + ' earns the best margin, ' + pc(margin(a)) + ', and ' + CHANNELS[z] + ' the lowest, ' + pc(margin(z)) + '.'); }
  const h = S.hist.slice(-14); if (h.length === 14) { const a = sum(h.slice(0, 7), (d) => d.rev), b = sum(h.slice(7), (d) => d.rev); if (a > 0) say.push('Sales in the last 7 days are ' + (Math.abs(b / a - 1) < 0.02 ? 'level with' : Math.round(Math.abs(b / a - 1) * 100) + '% ' + (b > a ? 'above' : 'below')) + ' the week before.'); }
  if (!list.some((x) => x.level === 1 && /^(cust_|camp_|app|epharm)/.test(x.id))) { const w = ADV.growthWaits(); if (w) say.push(w); }
  return { say, list };
}
