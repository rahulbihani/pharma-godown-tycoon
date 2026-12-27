// Department screens (HTML overlays on top of the 3D world).
import * as G from './sim.js';
import * as ADV from './advisor.js';
import * as DO from './actions.js';
import { icon } from './icons.js';
import { GST, COMPANIES, COMPANY, PRODUCTS, MOLECULES, OWN_COST_F, SEG, CHANNELS, CH_COLOR, DEPT, DEPTS, ROLES, CAMPAIGNS } from './data.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { inr, inrS } = G;
let cur = null, tab = 0, hooks = {};
const st = { cid: 'alkem', cart: {}, mol: 0, bname: '', cat: 'all', q: '' };
export const isOpen = () => !!cur;
export function setHooks(h) { hooks = h; }

const B = (label, a, v = '', cls = '', dis = false) => `<button class="btn ${cls}" data-a="${a}" data-v="${v}" ${dis ? 'disabled' : ''}>${label}</button>`;
const tag = (t, color) => `<span class="tag" style="--c:${color}">${t}</span>`;
const segTag = (s) => tag(SEG[s].short, SEG[s].color);
const bar = (f, color = '#4ade80') => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, f * 100)).toFixed(1)}%;background:${color}"></i></div>`;
const kpi = (l, v, c = '') => `<div class="kpi"><small>${l}</small><b class="${c}">${v}</b></div>`;
const empty = (t) => `<div class="empty">${t}</div>`;
const pname = (pid) => { const p = G.prod(pid); return p ? esc(p.name) : '?'; };
const lineTxt = (o, bill) => o.lines.map((l) => { const s = G.stock(l.pid); return `<span class="${bill && s < l.q ? (s ? 'warn' : 'bad') : ''}">${l.q} × ${pname(l.pid)}${bill && s < l.q ? ' (have ' + s + ')' : ''}</span>`; }).join(' · ');

export function toast(msg, good = true) {
  const t = document.createElement('div'); t.className = 'toast ' + (good ? 'good' : 'bad'); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

// ───────────────────────── panels ─────────────────────────
const TABS = { purchase: ['Companies', 'Trade Market', 'Incoming & Bills', 'By Category'], sales: ['Orders', 'Market Demand', 'Customers', 'MR Deals', 'Online'], accounts: ['Cash & Bills', 'Credit Control'], claims: ['Company Claims', 'Customer Returns', 'Expiry Exchange'], advisor: ['Today’s Advice', 'Buy List', 'My Numbers'] };
const ADVISOR = { id: 'advisor', name: 'Business Advisor', icon: '💡', color: '#60a5fa', blurb: 'What to do next to grow faster' };

// shown the first time each desk is opened
const TIPS = {
  purchase: 'Buy stock here. Pick a company on the left, type quantities (or +50 / +200) and press <b>Place order</b>. Customers mostly order what you stock, and a wider range brings more orders: aim for 15–20 products early. The <b>Asked</b> column shows what customers wanted that you did not have.',
  sales: 'New orders land here. <b>Accept</b> sends them to Billing. The <b>Market Demand</b> tab shows what sells and what customers asked for that you lacked: restock from there. Add more customers in the <b>Customers</b> tab, and e-pharmacies and app buyers in <b>Online</b>.',
  billing: 'Raise a GST tax invoice for each accepted order. Stock leaves the racks here. Items you lack are short-supplied, so restock first if “stock covers” is low.',
  dispatch: 'Ship invoiced orders before their deadline. Each van does 15 deliveries a day; buy more vans at Operations when orders pile up here.',
  accounts: 'Money customers owe you is collected automatically after their credit period; <b>Call for payment</b> speeds up overdue ones. Supplier bills are auto-paid on their due date if you have cash. <b>Credit Control</b> sets limits per customer and stops supply to slow payers.',
  hr: 'Staff run their desk for you every morning. A Sales Executive accepts orders, a Billing Clerk invoices and a Dispatch Helper ships: the first three hires automate the whole order loop.',
  tax: 'Each month close creates GST returns. File GSTR-1 and pay GSTR-3B before the due date to avoid late fees.',
  marketing: 'Campaigns raise demand, reputation or own-brand awareness. <b>Hospital Tender Bid</b> is how you win corporate hospitals.',
  brand: 'Your own brand earns 45–58% margin against 4–12% on company products. Launch a product, manufacture a batch (6 days), then build awareness with campaigns and field MRs.',
  ops: 'Watch rack space and expiry here. More racks = more products in stock = more orders.',
  cr: 'Resolve complaints quickly: open complaints drag satisfaction down every day.',
  claims: 'Expired and damaged stock comes here. Companies whose authorised distributor you are reimburse expiry claims. <b>Customer Returns</b> need a credit note or exchange within 10 days, and <b>Expiry Exchange</b> swaps your short-dated batches for fresh ones.',
  analytics: 'Margins by channel, your sales trend, and <b>what to do next</b> with a button that does it for you. Hire a Data Analyst to see lost sales by product.',
};

function cartOf(cid) { return (st.cart[cid] = st.cart[cid] || {}); }
function cartTotals(cid) {
  let val = 0, units = 0; const c = cartOf(cid);
  for (const pid of COMPANY[cid].pids) { const q = Math.floor(c[pid] || 0); val += q * G.buyPrice(pid); units += q; }
  return { val, units };
}
function cartLine(cid) {
  const t = cartTotals(cid);
  return `${t.units} units · Taxable ${inr(t.val)} + GST ${inr(t.val * GST)} = <b>${inr(t.val * (1 + GST))}</b>`;
}

const CATS = [...new Set(Object.values(PRODUCTS).map((p) => p.cat))].sort();
const catLabel = (c) => (c === 'all' ? 'All' : c.replace(/(^|-)\w/g, (m) => m.toUpperCase()));
// every typed word must appear in the product, company or category name
const matches = (pid) => { const p = PRODUCTS[pid], t = [p.name, p.pack, p.cat, COMPANY[p.cid].name].join(' ').toLowerCase(); return st.q.toLowerCase().split(/\s+/).every((w) => t.includes(w)); };
const searching = () => cur === 'purchase' && !!st.q.trim();
const catIds = () => Object.keys(PRODUCTS).filter((pid) => (searching() ? matches(pid) : st.cat === 'all' || PRODUCTS[pid].cat === st.cat))
  .sort((a, b) => PRODUCTS[a].cat.localeCompare(PRODUCTS[b].cat) || COMPANY[PRODUCTS[a].cid].name.localeCompare(COMPANY[PRODUCTS[b].cid].name));
function allCartLine() {
  let val = 0, units = 0, n = 0;
  for (const c of COMPANIES) { const t = cartTotals(c.id); val += t.val; units += t.units; if (t.units) n++; }
  return `${units} units from ${n} compan${n === 1 ? 'y' : 'ies'} · Taxable ${inr(val)} + GST ${inr(val * GST)} = <b>${inr(val * (1 + GST))}</b>`;
}
function catView() {
  const S = G.S, ids = catIds();
  if (searching() && !ids.length) return empty('No product matches “' + esc(st.q.trim()) + '”. Try a medicine, company or category name.');
  let h = searching() ? `<p class="hint">${ids.length} product(s) match “${esc(st.q.trim())}”.</p>` : `<p class="hint">Every product from all 20 companies, grouped by therapy category. Fill quantities across companies, then place every order at once: each company gets its own purchase order (quantities already in a company's cart are included).</p><div class="form" style="margin-bottom:10px">${['all', ...CATS].map((c) => B(catLabel(c), 'cat', c, c === st.cat ? 'pri' : '')).join('')}</div>`;
  h += `<table><tr><th>Product</th><th>Category</th><th>Company</th><th>Your rate</th><th>In stock</th><th>Demand/day</th><th>Asked</th><th>Order qty</th></tr>`;
  for (const pid of ids) {
    const p = PRODUCTS[pid], v = S.vel[pid] || 0, q = cartOf(p.cid)[pid];
    h += `<tr><td>${esc(p.name)} <small>${p.pack}</small>${p.cold ? ' ' + `<span class="cold">${icon('cold')}cold chain</span>` : ''}</td><td>${catLabel(p.cat)}</td><td>${COMPANY[p.cid].name}${S.auth[p.cid] ? ' <b class="good">✓</b>' : ''}</td><td>${inr(G.buyPrice(pid))}</td><td>${G.stock(pid)}${G.incomingUnits(pid) ? ' <small>+' + G.incomingUnits(pid) + ' coming</small>' : ''}</td><td>${v ? v.toFixed(1) : '–'}</td><td class="${S.req[pid] >= 0.5 && !G.stock(pid) ? 'warn' : ''}">${S.req[pid] >= 0.5 ? Math.max(1, Math.round(S.req[pid])) + '×' : '–'}</td><td class="qty nowrap"><input type="number" min="0" step="10" value="${q || ''}" placeholder="0" data-cart="${pid}" data-cid="${p.cid}"> ${B('+50', 'cadd', pid + '|50')}</td></tr>`;
  }
  h += `</table><div class="foot"><span id="cartline">${allCartLine()}</span><span>${B('+100 of each shown', 'caddall', 100)} ${B('Clear all carts', 'cclear')} ${B('Place all orders', 'poall', '', 'pri')}</span></div>`;
  return h + `<p class="hint">Rack space: ${G.unitsTotal() + G.incomingUnits()} / ${G.capacity()} units. Authorised companies need at least ₹25,000 per order.</p>`;
}

const GC = { A: '#4ade80', B: '#fbbf24', C: '#f87171' };
const gradeTag = (g) => tag(g + ' payer', GC[g]);
const P = {};
function onlineView() {
  const S = G.S, w = G.ePharmNeeds(), e = S.custs.E, b = S.custs.B;
  let h = `<div class="kpis">${kpi('E-pharmacies', e.length)}${kpi('B2B portal', S.app ? 'Live' : 'Not launched', S.app ? 'good' : 'warn')}${kpi('Portal buyers', b.length)}${kpi('Online sales', inrS(S.tot.rev.E + S.tot.rev.B))}</div><div class="cards">`;
  h += `<div class="card"><b>E-Pharmacies ${tag('PTS + ' + ((SEG.E.mult - 1) * 100).toFixed(0) + '%', SEG.E.color)}</b><small>Big, frequent orders on ${SEG.E.credit} days credit. They want delivery in 3 days: late orders, or orders under 60% filled, cost a 2% penalty. They also return the most goods.</small><small class="names">${e.map(esc).join(', ') || 'Not listed anywhere yet'}</small>${w ? `<small class="warn">${w}</small>` : ''}${B('Get listed · ' + inrS(SEG.E.add), 'cust', 'E', 'pri', !!w)}</div>`;
  h += `<div class="card"><b>Online B2B portal ${tag('PTS + ' + ((SEG.B.mult * (1 - S.disc / 100) - 1) * 100).toFixed(1) + '%', SEG.B.color)}</b><small>Small chemists order on your portal and pay in advance: no credit risk, 1.5% payment-gateway fee. New buyers sign up by themselves while satisfaction is above 50.</small><small class="names">${b.map(esc).join(', ') || 'No buyers yet'}</small>${S.app ? '' : B('Launch portal · ' + inrS(G.campCost(CAMPAIGNS.find((c) => c.id === 'app'))), 'camp', 'app', 'pri')}</div>`;
  h += `<div class="card"><b>Portal discount: ${S.disc}%</b><small>Each 2% brings about 30% more orders and faster sign-ups, at a thinner margin.</small><div class="form">${[0, 2, 4, 6].map((d) => B(d + '%', 'disc', d, S.disc === d ? 'pri' : '', !S.app)).join('')}</div></div></div>`;
  const os = S.orders.filter((o) => o.seg === 'E' || o.seg === 'B');
  h += '<h3>Open online orders</h3>' + (os.length ? `<table><tr><th>Buyer</th><th>Channel</th><th>Value</th><th>Stage</th><th>Deliver by</th></tr>${os.map((o) => `<tr><td>${esc(o.cust)}</td><td>${segTag(o.seg)}</td><td>${inr(o.amt || G.orderValue(o))}</td><td>${{ new: 'Accept in Orders', ok: 'At Billing', billed: 'At Dispatch' }[o.st]}</td><td class="${S.day > o.exp ? 'bad' : ''}">${G.dateStr(o.exp)}</td></tr>`).join('')}</table>` : empty('No online orders right now.'));
  return h;
}
// bills that are due and not yet followed up today
const callable = () => G.S.recv.filter((r) => r.due <= G.S.day && r.called !== G.S.day);
function callAllBar() {
  const due = G.S.recv.filter((r) => r.due <= G.S.day), n = callable().length;
  if (!due.length) return '';
  return `<div class="foot"><span>${due.length} bill(s) due · <b class="warn">${inr(G.sum(due, (r) => r.amt))}</b>${n < due.length ? ` · ${due.length - n} already called today` : ''}</span>${B('Call all for payment (' + n + ')', 'callall', '', 'pri', !n)}</div>`;
}
function creditView() {
  const S = G.S, list = [];
  for (const k in S.custs) if (k !== 'B') for (const c of S.custs[k]) list.push(G.creditInfo(c, k));
  list.sort((a, b) => b.odAmt - a.odAmt || b.used - a.used);
  const age = [0, 0, 0, 0]; for (const r of S.recv) { const d = S.day - r.due; age[d <= 0 ? 0 : d <= 7 ? 1 : d <= 30 ? 2 : 3] += r.amt; }
  let h = `<div class="kpis">${kpi('Not due yet', inrS(age[0]))}${kpi('1–7 days late', inrS(age[1]), age[1] ? 'warn' : '')}${kpi('8–30 days late', inrS(age[2]), age[2] ? 'bad' : '')}${kpi('Over 30 days', inrS(age[3]), age[3] ? 'bad' : '')}${kpi('Supply stopped', list.filter((c) => c.why).length)}</div>`;
  h += `<h3>Credit policy</h3><div class="form">${[['open', 'No checks'], ['limit', 'Enforce limits'], ['strict', 'Limits + stop when 7 days late']].map(([p, t]) => B(t, 'cpol', p, S.cpol === p ? 'pri' : '')).join('')}</div><p class="hint" style="margin-top:8px">A blocked customer cannot be invoiced at Billing until they pay. Customers pay sooner once supply stops, but blocked orders lapse. A payers are quick, C payers are slow and can default from 15 days late.</p>`;
  h += `<table><tr><th>Customer</th><th>Record</th><th>Owes you</th><th>Late</th><th>Credit limit</th><th>Status</th><th></th></tr>${list.map((c) => `<tr><td>${esc(c.cust)} ${segTag(c.seg)}</td><td>${gradeTag(c.grade)}</td><td>${inr(c.used)}${bar(c.used / c.limit, c.used > c.limit ? '#f87171' : '#22d3ee')}</td><td class="${c.od > 7 ? 'bad' : c.od ? 'warn' : ''}">${c.od ? c.od + 'd · ' + inrS(c.odAmt) : '–'}</td><td class="nowrap">${B('−', 'lim', c.seg + '|0.75|' + esc(c.cust))} ${inrS(c.limit)} ${B('+', 'lim', c.seg + '|1.25|' + esc(c.cust))}</td><td>${c.why ? `<span class="bad">${c.why}</span>` : '<span class="good">OK</span>'}</td><td>${B(S.hold[c.cust] ? 'Release' : 'Stop supply', 'hold', esc(c.cust))}</td></tr>`).join('')}</table>`;
  const rs = [...S.recv].sort((a, b) => a.due - b.due).slice(0, 40);
  h += '<h3>Collect bills</h3>' + callAllBar() + (rs.length ? `<table><tr><th>Customer</th><th>Amount</th><th>Due</th><th></th></tr>${rs.map((r) => `<tr><td>${esc(r.cust)} ${gradeTag(G.grade(r.cust))}</td><td>${inr(r.amt)}</td><td class="${r.due < S.day ? 'bad' : ''}">${G.dateStr(r.due)}</td><td class="nowrap">${r.due <= S.day ? B('Call for payment', 'call', r.id, 'pri', r.called === S.day) : ''} ${B('2% off to pay today', 'cdisc', r.id, '', !!r.off)} ${S.day - r.due >= 15 ? B('Legal notice · ₹2k', 'legal', r.id) : ''}</td></tr>`).join('')}</table>` : empty('No money owed to you.'));
  return h;
}
function returnsView() {
  const S = G.S, rs = G.returnsDue(), col = { salable: '#4ade80', expiry: '#f87171', damaged: '#fbbf24' };
  let h = `<p class="hint">Customers send back part of some deliveries. A credit note is knocked off their oldest bill (or refunded). Exchange sends fresh stock instead. Resaleable goods return to your racks; expired and damaged goods move to Company Claims. After 10 days the customer deducts the amount and satisfaction drops.</p><div class="foot"><span>${rs.length} return(s) waiting${rs.length ? ` · refusing all costs about ${(rs.length * 1.2).toFixed(1)} satisfaction` : ''}</span><span>${B('Refuse all', 'retall', 'reject', '', !rs.length)} ${B('Credit note for all', 'retall', 'credit', 'pri', !rs.length)}</span></div>`;
  return h + (rs.length ? rs.map((r) => { const s = G.stock(r.pid); return `<div class="row"><div><b>${esc(r.cust)}</b> ${segTag(r.seg)} ${tag(G.RET_NAME[r.type], col[r.type])}<br><small>${r.q} × ${pname(r.pid)} · ${inr(r.q * r.p * (1 + GST))} incl. GST · received ${G.dateStr(r.arrive)} · fresh stock ${s}</small></div><div class="nowrap">${B('Credit note', 'ret', r.id + '|credit', 'pri')} ${r.type === 'salable' ? '' : B('Exchange', 'ret', r.id + '|swap', '', s < r.q)} ${B('Refuse', 'ret', r.id + '|reject')}</div></div>`; }).join('') : empty('No returns waiting. They arrive 4–12 days after a delivery.'));
}
function exchangeView() {
  const S = G.S, xs = G.exchangeable(), can = [...new Set(xs.filter((x) => x.can).map((x) => x.pid))];
  let h = `<p class="hint">Companies that made you their authorised distributor take back batches with ${G.XCH_DAYS} days or less to expiry and send fresh stock in 4 days, for a ${Math.round(G.XCH_FEE * 100)}% handling charge. Other stock can be sold off at Operations.</p><div class="foot"><span>${xs.length} short-dated batch(es) on your racks</span>${B('Exchange all possible (' + can.length + ')', 'xchall', '', 'pri', !can.length)}</div>`;
  return h + (xs.length ? `<table><tr><th>Product</th><th>Company</th><th>Qty</th><th>Expires in</th><th>Value at cost</th><th>Charge</th><th></th></tr>${xs.map((x) => `<tr><td>${pname(x.pid)}</td><td>${G.compName(G.prod(x.pid).cid)}</td><td>${x.q}</td><td class="${x.e - S.day <= 20 ? 'bad' : 'warn'}">${x.e - S.day} days</td><td>${inr(x.q * x.c)}</td><td>${x.can ? inr(x.fee) : '–'}</td><td>${x.can ? B('Exchange', 'xch', x.pid, 'pri') : '<small>Not authorised</small>'}</td></tr>`).join('')}</table>` : empty('No batch is close to expiry.'));
}
// stock whose trade rate covers what it cost (the rows shown in green)
const avgCost = (pid) => G.sum(G.S.inv[pid], (b) => b.q * b.c) / G.stock(pid);
const profitable = () => Object.keys(G.S.inv).filter((pid) => G.stock(pid) > 0 && G.tradePrice(pid) >= avgCost(pid));
// trade-market lots priced more than 9% below PTS, deepest discount first
const lotOff = (l) => 1 - l.price / G.pts(G.prod(l.pid));
const deepLots = () => G.S.spot.filter((l) => lotOff(l) > 0.09).sort((a, b) => lotOff(b) - lotOff(a));
function demandRows() {
  const S = G.S, ids = new Set([...Object.keys(S.vel).filter((k) => S.vel[k] > 0.2), ...Object.keys(S.req)]);
  return [...ids].filter((pid) => PRODUCTS[pid]).map((pid) => ({ pid, v: S.vel[pid] || 0, asked: S.req[pid] || 0, s: G.stock(pid), inc: G.incomingUnits(pid) }));
}
P.purchase = () => {
  const S = G.S;
  if (tab === 3 || searching()) return catView();
  if (tab === 1) {
    let h = `<p class="hint">Trader desk: surplus and short-dated lots from other stockists, cash & carry. Buy below PTS, sell through your orders, or flip to the trade.</p>${(() => { const dl = deepLots(), t = G.sum(dl, (l) => l.q * l.price * (1 + GST)); return S.spot.length ? `<div class="foot"><span>${dl.length ? `${dl.length} lot(s) more than 9% below PTS · <b>${inr(t)}</b> incl. GST` : 'No lot is more than 9% below PTS today.'}</span>${B('Buy all lots over 9% off (' + dl.length + ')', 'spotdeep', '', 'pri', !dl.length)}</div>` : ''; })()}<table><tr><th>Lot</th><th>Company</th><th>Qty</th><th>Rate</th><th>vs PTS</th><th>Shelf life</th><th>Total (incl. GST)</th><th></th></tr>`;
    for (const l of S.spot) { const p = G.prod(l.pid), d = (l.price / G.pts(p) - 1) * 100; h += `<tr><td>${esc(p.name)}<small> ${p.pack}</small></td><td>${COMPANY[p.cid].name}</td><td>${l.q}</td><td>${inr(l.price)}</td><td class="good">${d.toFixed(1)}%</td><td class="${l.shelf < 60 ? 'warn' : ''}">${l.shelf} days</td><td>${inr(l.q * l.price * (1 + GST))}</td><td>${B('Buy lot', 'spot', l.id, 'pri')}</td></tr>`; }
    h += `</table>${S.spot.length ? '' : empty('All lots taken. New lots tomorrow.')}<h3>Sell stock to the trade (instant cash, 8% below PTS)</h3>`;
    const ids = Object.keys(S.inv);
    if (!ids.length) return h + empty('No stock to sell.');
    const gp = profitable(), amt = G.sum(gp, (x) => G.stock(x) * G.tradePrice(x)), gain = amt - G.sum(gp, (x) => G.stock(x) * avgCost(x));
    h += `<div class="foot"><span>${gp.length ? `${gp.length} product(s) in profit · sells for <b>${inr(amt)}</b> + GST · profit <b class="good">${inr(gain)}</b>` : 'Nothing sells at a profit to the trade right now.'}</span>${B('Sell all in profit (' + gp.length + ')', 'tsellgreen', '', 'pri', !gp.length)}</div>`;
    h += `<table><tr><th>Product</th><th>Stock</th><th>Avg cost</th><th>Trade rate</th><th></th></tr>`;
    for (const pid of ids) { const q = G.stock(pid), c = avgCost(pid), tp = G.tradePrice(pid); h += `<tr><td>${pname(pid)}</td><td>${q}</td><td>${inr(c)}</td><td class="${tp >= c ? 'good' : 'bad'}">${inr(tp)}</td><td>${B('Sell half', 'tsell', pid + '|0.5')} ${B('Sell all', 'tsell', pid + '|1')}</td></tr>`; }
    return h + '</table>';
  }
  if (tab === 2) {
    let h = '<h3>Goods in transit</h3>';
    h += S.pos.length ? `<table><tr><th>Supplier</th><th>Items</th><th>Value</th><th>Arrives</th></tr>` + S.pos.map((p) => `<tr><td>${COMPANY[p.cid].name}</td><td>${p.lines.map((l) => (l.q + l.free) + ' × ' + pname(l.pid) + (l.free ? ' <span class="good">(+' + l.free + ' free)</span>' : '')).join(' · ')}</td><td>${inr(p.val)}</td><td>${G.dateStr(p.arrive)}</td></tr>`).join('') + '</table>' : empty('Nothing in transit.');
    h += '<h3>Supplier bills (auto-paid on due date if cash is available)</h3>';
    h += S.payables.length ? `<table><tr><th>Company</th><th>Amount</th><th>Due</th><th></th></tr>` + S.payables.map((p) => `<tr><td>${G.compName(p.cid)}</td><td>${inr(p.amt)}</td><td class="${p.due < S.day ? 'bad' : ''}">${G.dateStr(p.due)}${p.due < S.day ? ' · overdue' : ''}</td><td>${B('Pay now', 'pay', p.id)}</td></tr>`).join('') + '</table>' : empty('No supplier bills outstanding.');
    return h;
  }
  const c = COMPANY[st.cid], auth = !!S.auth[c.id];
  let list = '<div class="colist">';
  for (const x of COMPANIES) list += `<button class="co ${x.id === c.id ? 'on' : ''}" data-a="co" data-v="${x.id}"><i style="background:${x.color}"></i><span>${x.name}<small>${x.city}</small></span>${S.auth[x.id] ? '<b class="good">✓</b>' : ''}${S.scheme && S.scheme.cid === x.id ? `<span class="gift" title="Scheme live">${icon('gift')}</span>` : ''}</button>`;
  list += '</div>';
  let h = `<div class="cohead"><div><h3 style="margin:0">${c.name} <small>· ${c.city}</small></h3><small>${c.focus}</small></div><div>${auth ? tag('Authorised distributor · PTS rate · ' + c.credit + ' days credit', '#4ade80') : tag('Open market · PTS + 3% · cash & carry', '#fbbf24')}</div></div>`;
  if (!auth) h += `<div class="note">Become their authorised distributor: security deposit <b>${inr(c.deposit)}</b> (refundable, stays in your net worth), needs reputation <b>${c.repNeed}+</b>. You get the PTS rate, credit, free-goods schemes and expiry / rate-difference claims. ${B('Get distributorship', 'auth', c.id, 'pri', S.rep < c.repNeed || S.cash < c.deposit)}</div>`;
  if (S.scheme && S.scheme.cid === c.id) h += `<div class="note good">${icon('gift')} Scheme live: 10 + 1 free on every product${auth ? '' : ' (authorised distributors only)'} until ${G.dateStr(S.scheme.end)}.</div>`;
  if (S.blocked[c.id]) h += `<div class="note bad">Supply stopped: an overdue bill is pending. Pay it at Accounts.</div>`;
  h += `<table><tr><th>Product</th><th>MRP</th><th>Your rate</th><th>Retail margin</th><th>In stock</th><th>Demand/day</th><th>Asked</th><th>Order qty</th></tr>`;
  const cart = cartOf(c.id);
  for (const pid of c.pids) {
    const p = PRODUCTS[pid], bp = G.buyPrice(pid), v = S.vel[pid] || 0;
    h += `<tr><td>${esc(p.name)} <small>${p.pack}</small>${p.cold ? ' ' + `<span class="cold">${icon('cold')}cold chain</span>` : ''}</td><td>${inr(p.mrp)}</td><td>${inr(bp)}</td><td class="good">${((G.sellPrice(pid, 'R') / bp - 1) * 100).toFixed(1)}%</td><td>${G.stock(pid)}${G.incomingUnits(pid) ? ' <small>+' + G.incomingUnits(pid) + ' coming</small>' : ''}</td><td>${v ? v.toFixed(1) : '–'}</td><td class="${S.req[pid] >= 0.5 && !G.stock(pid) ? 'warn' : ''}">${S.req[pid] >= 0.5 ? Math.max(1, Math.round(S.req[pid])) + '×' : '–'}</td><td class="qty"><input type="number" min="0" step="10" value="${cart[pid] || ''}" placeholder="0" data-cart="${pid}"> ${B('+50', 'add', pid + '|50')} ${B('+200', 'add', pid + '|200')}</td></tr>`;
  }
  h += `</table><div class="foot"><span id="cartline">${cartLine(c.id)}</span><span>${B('+100 of each', 'addall', 100)} ${B('Clear', 'clear')} ${B('Place order', 'po', c.id, 'pri')}</span></div>`;
  h += `<p class="hint">Range in stock: <b>${G.rangeSKUs()}</b> products (order flow ${Math.round(G.breadth() * 100)}%). Rack space: ${G.unitsTotal() + G.incomingUnits()} / ${G.capacity()} units. GST 5% on purchases is your input tax credit.</p>`;
  return `<div class="split">${list}<div>${h}</div></div>`;
};

P.ops = () => {
  const S = G.S, used = G.unitsTotal(), cap = G.capacity();
  let h = `<div class="kpis">${kpi('Stock units', used + ' / ' + cap)}${kpi('Stock value (cost)', inrS(G.invValue()))}${kpi('SKUs in stock', Object.keys(S.inv).length)}${kpi('Delivery vans', S.vehicles)}${kpi('Cold room', S.cold ? 'Installed' : 'No')}</div>${bar(used / cap, used / cap > 0.9 ? '#f87171' : '#22d3ee')}`;
  h += `<div class="cards"><div class="card"><b>Heavy-duty racks</b><small>+25,000 units capacity · rent +₹12,000/month</small>${B('Install · ' + inrS(G.UPG.racks), 'upg', 'racks', 'pri')}</div><div class="card"><b>Walk-in cold room (2–8°C)</b><small>Unlocks insulins and vaccines · power +₹15,000/month</small>${B(S.cold ? 'Installed' : 'Install · ' + inrS(G.UPG.cold), 'upg', 'cold', 'pri', S.cold)}</div><div class="card"><b>Delivery van</b><small>+15 dispatches per day</small>${B('Buy · ' + inrS(G.UPG.van), 'upg', 'van', 'pri')}</div></div>`;
  const ids = Object.keys(S.inv).sort((a, b) => G.nearestExpiry(a) - G.nearestExpiry(b));
  h += `<div class="foot"><h3 style="margin:0">Inventory (FEFO: first expiry, first out)</h3>${B('Liquidate stock expiring within 30 days (55% of cost)', 'liq')}</div>`;
  if (!ids.length) return h + empty('The racks are empty. Buy stock at Purchase.');
  h += `<table><tr><th>Product</th><th>Company</th><th>Qty</th><th>Value</th><th>Batches</th><th>Nearest expiry</th><th>Days of cover</th></tr>`;
  for (const pid of ids) { const p = G.prod(pid), q = G.stock(pid), e = G.nearestExpiry(pid), v = S.vel[pid] || 0; h += `<tr><td>${esc(p.name)}</td><td>${G.compName(p.cid)}</td><td>${q}</td><td>${inr(G.sum(S.inv[pid], (b) => b.q * b.c))}</td><td>${S.inv[pid].length}</td><td class="${e <= 30 ? 'bad' : e <= 60 ? 'warn' : ''}">${e} days</td><td>${v > 0.1 ? Math.round(q / v) : '–'}</td></tr>`; }
  return h + '</table>';
};

P.sales = () => {
  const S = G.S;
  if (tab === 1) {
    const rows = demandRows(), b = G.breadth();
    let h = `<div class="kpis">${kpi('Products in stock', G.rangeSKUs())}${kpi('Order flow from range', Math.round(b * 100) + '%', b >= 1 ? 'good' : 'warn')}${kpi('Fill rate', S.fillN ? Math.round((S.fillSum / S.fillN) * 100) + '%' : '–')}</div>${bar(b / 1.1, b >= 1 ? '#4ade80' : '#fbbf24')}<p class="hint">Customers mostly order products you already stock. Stocking about 18 products gives full order flow; more gives a small bonus. “Asked” counts recent orders for products you did not have.</p>`;
    const asked = rows.filter((r) => r.asked >= 0.5 && !r.s).sort((a, b) => b.asked - a.asked).slice(0, 8);
    h += '<h3>Customers asked, you had none</h3>';
    h += asked.length ? `<table><tr><th>Product</th><th>Company</th><th>Asked</th><th>Coming</th><th></th></tr>` + asked.map((r) => { const p = PRODUCTS[r.pid]; return `<tr><td>${esc(p.name)}</td><td>${COMPANY[p.cid].name}</td><td class="warn">${Math.max(1, Math.round(r.asked))}×</td><td>${r.inc || '–'}</td><td>${B('Buy at Purchase →', 'gobuy', r.pid, 'pri')}</td></tr>`; }).join('') + '</table>' : empty('Nothing missed recently.');
    const top = rows.filter((r) => r.v > 0.2 && G.S.known[r.pid]).sort((a, b) => b.v * PRODUCTS[b.pid].mrp - a.v * PRODUCTS[a.pid].mrp).slice(0, 10);
    h += '<h3>Best sellers: days of stock left</h3>';
    h += top.length ? `<table><tr><th>Product</th><th>Company</th><th>Demand/day</th><th>In stock</th><th>Days left</th><th></th></tr>` + top.map((r) => { const p = PRODUCTS[r.pid], dl = r.v ? (r.s + r.inc) / r.v : 99; return `<tr><td>${esc(p.name)}</td><td>${COMPANY[p.cid].name}</td><td>${r.v.toFixed(1)}</td><td>${r.s}${r.inc ? ' <small>+' + r.inc + '</small>' : ''}</td><td class="${dl < 4 ? 'bad' : dl < 8 ? 'warn' : 'good'}">${dl >= 99 ? '–' : Math.round(dl)}</td><td>${dl < 8 ? B('Restock →', 'gobuy', r.pid) : ''}</td></tr>`; }).join('') + '</table>' : empty('Demand data builds up after your first few days of trading.');
    return h;
  }
  if (tab === 2) {
    let h = '<p class="hint">Each channel pays a different price over your PTS cost. Own-brand products earn far more in every channel.</p><div class="cards">';
    for (const k in SEG) { const s = SEG[k]; h += `<div class="card"><b>${s.name} ${tag(S.custs[k].length + ' accounts', s.color)}</b><small>Price: PTS + ${((s.mult - 1) * 100).toFixed(1)}% · ${s.credit ? 'Credit ' + s.credit + ' days' : 'Prepaid'} · Typical line ${inrS((s.val[0] + s.val[1]) / 2)}</small><small class="names">${S.custs[k].map(esc).join(', ') || 'None yet'}</small>${k === 'H' ? '<small>Won through tenders at Marketing.</small>' : k === 'E' || k === 'B' ? B('Open Online tab', 'tab', 4) : B('Onboard new account · ' + inrS(s.add), 'cust', k, 'pri')}</div>`; }
    return h + '</div>';
  }
  if (tab === 3) {
    let h = '<p class="hint">Company medical representatives (MRs) generate prescriptions in your area and offer target deals. Hit the sales target on their company’s products within 30 days and earn an incentive credit note.</p><h3>Active target deals</h3>';
    h += S.mrDeals.length ? S.mrDeals.map((d) => `<div class="row"><div><b>${COMPANY[d.cid].name}</b> · ${inrS(d.done)} of ${inrS(d.target)} · incentive ${(d.pct * 100).toFixed(1)}% · ends ${G.dateStr(d.end)}${bar(d.done / d.target, '#fbbf24')}</div></div>`).join('') : empty('No active deals.');
    h += '<h3>Offers from MRs this month</h3>';
    h += S.mrOffers.length ? S.mrOffers.map((o) => `<div class="row"><div><b>${COMPANY[o.cid].name} MR</b>: sell ${inr(o.target)} in 30 days → <span class="good">${(o.pct * 100).toFixed(1)}% incentive (≈ ${inr(o.target * o.pct)}+)</span></div>${B('Sign deal', 'deal', o.id, 'pri')}</div>`).join('') : empty('No offers right now. New offers every month.');
    return h;
  }
  if (tab === 4) return onlineView();
  const os = S.orders.filter((o) => o.st === 'new');
  let h = `<div class="foot"><span>${os.length} new order(s) · ${S.orders.filter((o) => o.st === 'ok').length} waiting at Billing · ${S.orders.filter((o) => o.st === 'billed').length} waiting at Dispatch</span>${B('Accept all', 'acceptall', '', 'pri', !os.length)}</div>`;
  if (!os.length) return h + empty('No new orders. Orders arrive every day from your customers. Stock more products (see Market Demand) and add accounts in the Customers tab or run campaigns at Marketing.');
  for (const o of os) { const f = G.fillable(o); h += `<div class="row"><div><b>${esc(o.cust)}</b> ${segTag(o.seg)} <b>${inr(G.orderValue(o))}</b> ${G.creditBlock(o.cust, o.seg) ? tag('Credit hold', '#f87171') : ''} <small>· needed by ${G.dateStr(o.exp)} · stock covers <span class="${f < 0.5 ? 'bad' : f < 0.95 ? 'warn' : 'good'}">${Math.round(f * 100)}%</span></small><br><small>${lineTxt(o, true)}</small></div><div class="nowrap">${B('Accept', 'accept', o.id, 'pri')} ${B('Decline', 'reject', o.id)}</div></div>`; }
  return h;
};

// products on accepted orders with zero stock: units still needed after what is already coming
function missingStock(oid) {
  const need = {};
  for (const o of G.S.orders) if (o.st === 'ok' && (!oid || o.id === oid)) for (const l of o.lines) if (PRODUCTS[l.pid]) need[l.pid] = (need[l.pid] || 0) + l.q;
  for (const pid in need) { const q = need[pid] - G.stock(pid) - G.incomingUnits(pid); if (q > 0) need[pid] = Math.ceil(q / 10) * 10; else delete need[pid]; }
  return need;
}
P.billing = () => {
  const S = G.S, os = S.orders.filter((o) => o.st === 'ok'), miss = Object.keys(missingStock()).length;
  let h = `<div class="foot"><span>${os.length} accepted order(s) to invoice${miss ? ' · <span class="bad">' + miss + ' product(s) short of stock</span>' : ''}</span><span>${B('Buy all short items' + (miss ? ' (' + miss + ')' : ''), 'buymissing', '', '', !miss)} ${B('Invoice all', 'billall', '', 'pri', !os.length)}</span></div>`;
  h += os.length ? os.map((o) => `<div class="row"><div><b>${esc(o.cust)}</b> ${segTag(o.seg)} <b>${inr(G.orderValue(o))}</b> + GST ${G.creditBlock(o.cust, o.seg) ? tag('Credit hold', '#f87171') : ''}<br><small>${lineTxt(o, true)}</small></div><div class="nowrap">${(() => { const m = Object.keys(missingStock(o.id)).length; return B('Buy short items' + (m ? ' (' + m + ')' : ''), 'buymissing', o.id, '', !m) + ' '; })()}${B('Raise invoice', 'bill', o.id, 'pri')} ${B('Cancel', 'reject', o.id)}</div></div>`).join('') : empty('Nothing to invoice. Accept orders at Sales (1st floor).');
  h += '<h3>Recent tax invoices</h3>';
  h += S.invoices.length ? `<table><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Taxable</th><th>CGST 2.5%</th><th>SGST 2.5%</th><th>Total</th></tr>` + S.invoices.map((i) => `<tr><td>${i.no}</td><td>${G.dateStr(i.day)}</td><td>${esc(i.cust)}</td><td>${inr(i.amt)}</td><td>${inr(i.gst / 2)}</td><td>${inr(i.gst / 2)}</td><td><b>${inr(i.amt + i.gst)}</b></td></tr>`).join('') + '</table>' : empty('No invoices yet.');
  return h;
};

P.dispatch = () => {
  const S = G.S, os = S.orders.filter((o) => o.st === 'billed');
  let h = `<div class="kpis">${kpi('Delivery vans', S.vehicles)}${kpi('Dispatches left today', S.shipLeft, S.shipLeft ? '' : 'bad')}${kpi('Waiting to ship', os.length)}${kpi('Transport', S.strike > 0 ? 'Strike' : 'Normal', S.strike > 0 ? 'bad' : 'good')}</div><div class="foot"><span>Freight: ₹100 + 0.2% of invoice per delivery.</span>${B('Ship all', 'shipall', '', 'pri', !os.length)}</div>`;
  h += os.length ? os.map((o) => `<div class="row"><div><b>${o.no}</b> · ${esc(o.cust)} ${segTag(o.seg)} <b>${inr(o.amt + o.gst)}</b> <small class="${S.day > o.exp ? 'bad' : ''}">· ${S.day > o.exp ? 'Late' : 'deliver by ' + G.dateStr(o.exp)}</small></div>${B('Ship', 'ship', o.id, 'pri')}</div>`).join('') : empty('Nothing to dispatch. Invoice orders at Billing first.');
  return h;
};

P.marketing = () => {
  const S = G.S;
  let h = `<div class="kpis">${kpi('Reputation', Math.round(S.rep) + ' / 100')}${kpi('Customer satisfaction', Math.round(S.sat) + ' / 100')}${kpi('Own-brand awareness', Math.round(S.aware) + ' / 100')}${kpi('Accounts', G.custCount())}</div><div class="cards">`;
  for (const c of CAMPAIGNS) { const on = c.days > 0 && G.camp(c.id), done = c.id === 'app' && S.app; h += `<div class="card"><b>${c.name}</b><small>${c.desc}</small>${on ? tag('Running until ' + G.dateStr(S.camps[c.id]), '#4ade80') : done ? tag('Live', '#4ade80') : B('Launch · ' + inrS(G.campCost(c)), 'camp', c.id, 'pri')}</div>`; }
  return h + '</div>';
};

P.cr = () => {
  const S = G.S;
  let h = `<div class="kpis">${kpi('Customer satisfaction', Math.round(S.sat) + ' / 100', S.sat < 50 ? 'bad' : 'good')}${kpi('Open complaints', S.tickets.length, S.tickets.length ? 'warn' : 'good')}${kpi('Order fill rate', S.fillN ? Math.round((S.fillSum / S.fillN) * 100) + '%' : '–')}</div>${bar(S.sat / 100, S.sat < 50 ? '#f87171' : '#4ade80')}<p class="hint">Open complaints drag satisfaction down every day, and satisfaction drives how often customers order and how fast they pay.</p>`;
  const n = S.tickets.length;
  if (n) h += `<div class="foot"><span>All ${n} complaint(s): credit notes cost about ${inrS(n * 1650)}, replacements about ${inrS(n * 4250)}</span><span>${B('Apology call to all', 'tickall', 0)} ${B('Credit note to all', 'tickall', 1)} ${B('Priority replacement to all', 'tickall', 2, 'pri')}</span></div>`;
  h += S.tickets.length ? S.tickets.map((t) => `<div class="row"><div><b>${esc(t.cust)}</b> · ${t.type} <small>· raised ${G.dateStr(t.day)}</small></div><div class="nowrap">${B('Apology call', 'tick', t.id + '|0')} ${B('Credit note', 'tick', t.id + '|1')} ${B('Priority replacement', 'tick', t.id + '|2', 'pri')}</div></div>`).join('') : empty('No complaints. Customers are happy.');
  return h;
};

P.claims = () => {
  if (tab === 1) return returnsView();
  if (tab === 2) return exchangeView();
  const S = G.S, nm = { expiry: 'Expiry', breakage: 'Breakage', ratediff: 'Rate difference' };
  let h = `<p class="hint">Expired goods and rate differences are reimbursed only by companies whose authorised distributor you are. Transit breakage is covered 80% by insurance. Expired stock left lying here gets you fined by the Drug Inspector.</p><h3>To be processed</h3>`;
  const can = S.claimPool.filter((c) => G.claimPct(c)), left = S.claimPool.length - can.length;
  if (S.claimPool.length) h += `<div class="foot"><span>${can.length} claimable · <b class="good">${inr(G.sum(can, (c) => c.val * G.claimPct(c)))}</b>${left ? ` · ${left} not claimable` : ''}</span>${B('File all claims (' + can.length + ')', 'claimall', '', 'pri', !can.length)}</div>`;
  h += S.claimPool.length ? S.claimPool.map((c) => { const pct = G.claimPct(c); return `<div class="row"><div>${tag(nm[c.type], c.type === 'expiry' ? '#f87171' : '#fbbf24')} ${esc(c.desc)} · ${G.compName(c.cid)} · <b>${inr(c.val)}</b> ${pct ? '<span class="good">claimable ' + pct * 100 + '%</span>' : '<span class="bad">not claimable</span>'}</div><div class="nowrap">${B('File claim', 'claim', c.id, 'pri', !pct)} ${B('Write off', 'woff', c.id)}</div></div>`; }).join('') : empty('Nothing pending.');
  h += '<h3>Claims with companies</h3>';
  h += S.claims.length ? `<table><tr><th>Company</th><th>Type</th><th>Amount</th><th>Expected</th></tr>` + S.claims.map((c) => `<tr><td>${G.compName(c.cid)}</td><td>${nm[c.type]}</td><td>${inr(c.val)}</td><td>${G.dateStr(c.settle)}</td></tr>`).join('') + '</table>' : empty('No claims in process.');
  return h;
};

P.accounts = () => {
  if (tab === 1) return creditView();
  const S = G.S, rc = G.sum(S.recv, (r) => r.amt), py = G.sum(S.payables, (p) => p.amt), m = S.month;
  let h = `<div class="kpis">${kpi('Bank balance', inrS(S.cash), S.cash < 0 ? 'bad' : '')}${kpi('Receivables', inrS(rc))}${kpi('Payables', inrS(py))}${kpi('Loan', inrS(S.loan))}${kpi('Security deposits', inrS(S.deposits))}${kpi('Net worth', inrS(G.netWorth()), 'good')}</div>`;
  h += `<div class="foot"><span>This month: sales ${inrS(m.rev)} · gross profit ${inrS(m.rev - m.cogs)} · expenses ${inrS(m.opex)} · <b>net ${inrS(m.rev - m.cogs - m.opex)}</b> <small>(payroll ${inrS(G.payroll())} + rent ${inrS(35000 + S.rentExtra)} due at month end)</small></span><span>${B('Take loan +₹5L', 'loan', 500000)} ${B('Repay ₹5L', 'repay', 500000, '', S.loan <= 0)}</span></div>`;
  h += '<h3>Receivables</h3>' + callAllBar();
  const rs = [...S.recv].sort((a, b) => a.due - b.due);
  h += rs.length ? `<table><tr><th>Customer</th><th>Channel</th><th>Amount</th><th>Due</th><th></th></tr>` + rs.slice(0, 40).map((r) => `<tr><td>${esc(r.cust)}</td><td>${segTag(r.seg)}</td><td>${inr(r.amt)}</td><td class="${r.due <= S.day ? 'bad' : ''}">${G.dateStr(r.due)}${r.due <= S.day ? ' · ' + (S.day - r.due) + 'd overdue' : ''}</td><td>${r.due <= S.day ? B('Call for payment', 'call', r.id, 'pri', r.called === S.day) : ''}</td></tr>`).join('') + '</table>' : empty('No money owed to you.');
  h += '<h3>Supplier bills</h3>';
  h += S.payables.length ? `<table><tr><th>Company</th><th>Amount</th><th>Due</th><th></th></tr>` + S.payables.map((p) => `<tr><td>${G.compName(p.cid)}</td><td>${inr(p.amt)}</td><td class="${p.due < S.day ? 'bad' : ''}">${G.dateStr(p.due)}</td><td>${B('Pay now', 'pay', p.id)}</td></tr>`).join('') + '</table>' : empty('No supplier bills.');
  if (S.pl.length) h += '<h3>Profit & loss by month</h3><table><tr><th>Month</th><th>Sales</th><th>Cost of goods</th><th>Expenses</th><th>Net profit</th></tr>' + S.pl.map((p) => `<tr><td>${G.monthName(p.mo)}</td><td>${inr(p.rev)}</td><td>${inr(p.cogs)}</td><td>${inr(p.opex)}</td><td class="${p.profit >= 0 ? 'good' : 'bad'}"><b>${inr(p.profit)}</b></td></tr>`).join('') + '</table>';
  return h;
};

P.tax = () => {
  const S = G.S, g = S.gst, net = g.out - g.itc - g.credit;
  let h = `<div class="kpis">${kpi('Output GST (this month)', inr(g.out))}${kpi('Input tax credit', inr(g.itc))}${kpi('Credit carried forward', inr(g.credit))}${kpi(net >= 0 ? 'Net payable so far' : 'Excess credit', inr(Math.abs(net)), net > 0 ? 'warn' : 'good')}</div>`;
  h += `<p class="hint">GST on medicines is 5% (CGST 2.5% + SGST 2.5%). Every month: file GSTR-1 by the 11th and pay GSTR-3B by the 20th. Output tax on sales minus input credit on purchases is what you pay. Late filing adds ₹100/day plus interest and hurts reputation. Advance income tax is due every quarter.</p><h3>Returns due</h3>`;
  h += S.dues.length ? S.dues.map((d) => `<div class="row"><div><b>${d.label}</b> · ${inr(d.amt)}${d.fee ? ' <span class="bad">+ late fee ' + inr(d.fee) + '</span>' : ''} <small class="${S.day > d.due ? 'bad' : ''}">· due ${G.dateStr(d.due)}</small></div>${B(d.amt + d.fee > 0 ? 'File & pay' : 'File return', 'file', d.id, 'pri')}</div>`).join('') : empty('All returns filed. Next returns are generated when the month closes.');
  return h;
};

const AREA_C = { Cash: '#34d399', Claims: '#fbbf24', Sales: '#4ade80', Restocking: '#22d3ee', Purchase: '#f59e0b', Growth: '#a78bfa', 'Own brand': '#c084fc', Analytics: '#60a5fa', Tip: '#9aa7bd' };
const later = (id) => ((G.S.seen._later || {})[id] || 0) > G.S.day;
// one suggestion: what it says, a button that carries it out, and a way to open the desk instead
function adviceRow(x, label, color, extra = '') {
  const o = DO.offer(x), go = B(x.btn + ' →', 'advgo', x.dept + '|' + x.tab, o ? '' : 'pri');
  return `<div class="row"><div>${tag(label, color)} <b>${esc(x.title)}</b><br><small>${esc(x.why)}${o && o.note ? ' ' + esc(o.note) + '.' : ''}${o && o.off ? ` <span class="warn">Needs ${inrS(o.cost)} in the bank.</span>` : ''}</small></div><div class="nowrap">${extra}${o ? B(o.label + (o.cost ? ' · ' + inrS(o.cost) : ''), 'doit', x.id, 'pri', o.off) + ' ' : ''}${go}</div></div>`;
}
const limitNote = (ids) => {
  const used = DO.usedToday(), list = used.length > 1 ? used.slice(0, -1).join(', ') + ' and ' + used[used.length - 1] : used[0];
  return (ids.includes('loan') ? '<b class="warn">Includes borrowing ₹5 lakh.</b> ' : '') + (used.length ? 'Already ' + list + ' today, so it won’t again until tomorrow. ' : '');
};
function doAllBar(where) {
  const ids = DO.queue(where); if (ids.length < 2) return '';
  const aside = where === 'advisor' && ADV.advice(true).some((x) => later(x.id) && DO.offer(x));
  return `<div class="foot"><span>${where === 'advisor' ? 'Works down this list and does any follow-up that opens up, such as hiring or buying' : 'Runs each suggestion in this order'}, rechecking your cash before every step. ${limitNote(ids)}Tender bids are left for you to click${aside ? ', and items you set to Later are skipped' : ''}.</span>${B('Do all (' + ids.length + ')', 'doall', where, 'pri')}</div>`;
}
function insightView() {
  const { say, list } = DO.insights();
  let h = `<h3>What to do next, from these numbers</h3>${say.length ? `<p class="hint">${say.map(esc).join(' ')}</p>` : ''}`;
  if (!list.length) return h + empty('Nothing needs changing right now. Check again tomorrow.');
  h += doAllBar('analytics');
  return h + list.map((x) => adviceRow(x, x.see, AREA_C[x.area])).join('');
}
P.advisor = () => {
  const S = G.S;
  if (tab === 1) {
    const r = ADV.restockPlan();
    let h = `<p class="hint">What to buy today, sized to your demand, free cash and rack space. Filling the carts does not spend anything: you check the quantities and press Place all orders at Purchase.</p>`;
    if (!r.items.length) return h + empty(ADV.jammed() ? 'Hold buying for now: too many invoiced orders are waiting for a van. Ship and collect first.' : ADV.freeCash() < 60000 ? 'No free cash to buy with right now. Collect dues at Accounts first.' : 'Nothing needs buying today: your stock covers demand.');
    h += `<div class="foot"><span>${r.items.length} product(s) from ${r.companies} compan${r.companies === 1 ? 'y' : 'ies'} · <b>${inr(r.total)}</b> incl. GST · ${r.now < r.total - 1 ? inr(r.now) + ' to pay now, the rest on credit' : 'paid now'}</span>${B('Fill my purchase carts →', 'fillcart', '', 'pri')}</div>`;
    return h + `<table><tr><th>Product</th><th>Company</th><th>Why</th><th>In stock</th><th>Demand/day</th><th>Buy</th><th>Cost</th></tr>${r.items.map((x) => `<tr><td>${pname(x.pid)}</td><td>${COMPANY[x.cid].name}${S.auth[x.cid] ? ' <b class="good">✓</b>' : ''}</td><td class="${x.rank === 0 ? 'warn' : ''}">${x.why}</td><td>${G.stock(x.pid)}${G.incomingUnits(x.pid) ? ' <small>+' + G.incomingUnits(x.pid) + '</small>' : ''}</td><td>${(S.vel[x.pid] || 0) >= 0.05 ? S.vel[x.pid].toFixed(1) : '–'}</td><td><b>${x.q}</b></td><td>${inr(x.val)}</td></tr>`).join('')}</table>`;
  }
  if (tab === 2) return `<p class="hint">Your own figures against a healthy level, and what to do about each one. Sales, margin and days use your last 30 days.</p><table><tr><th>Measure</th><th>Yours</th><th>Healthy</th><th>What it means for you</th></tr>${ADV.numbers().map((n) => `<tr><td><b>${n.name}</b></td><td class="${n.ok === null ? '' : n.ok ? 'good' : 'warn'}"><b>${n.val}</b></td><td class="nowrap">${n.target}</td><td>${n.tip}</td></tr>`).join('')}</table><div class="foot"><span></span>${B('Open Analytics →', 'advgo', 'analytics|0')}</div>`;
  const all = ADV.advice(true), groups = [[3, 'Do first: money at risk'], [2, 'Sales being held up'], [1, 'Ways to grow'], [0, 'Tip of the day']];
  let h = `<div class="kpis">${kpi('Free cash this week', inrS(ADV.freeCash()), ADV.freeCash() < 0 ? 'bad' : 'good')}${kpi('Order flow from range', Math.round(G.breadth() * 100) + '%', G.breadth() >= 1 ? 'good' : 'warn')}${kpi('Fill rate', S.fillN ? Math.round((S.fillSum / S.fillN) * 100) + '%' : '–')}${kpi('Month closes in', ADV.daysToClose() + ' days')}</div><p class="hint">Updated from your books as you play. Work from the top: the green button does it for you and Go opens the desk. Free cash is your bank balance after the bills, tax and month-end costs of the next 7 days.</p>`;
  h += doAllBar('advisor');
  for (const [lv, t] of groups) { const a = all.filter((x) => x.level === lv); if (a.length) h += `<h3>${t}</h3>` + a.map((x) => adviceRow(x, x.area, AREA_C[x.area], later(x.id) ? B('Show in box again', 'unlater', x.id) + ' ' : '')).join(''); }
  return h;
};
// the box on the main screen
let boxHtml = '';
export function adviceBox() {
  const S = G.S, el = $('#advice'); if (!el || !S) return;
  const shut = !!S.seen._adv, a = ADV.top();
  let h = `<div class="ahead"><b>What to do today</b><span><button data-x="all">See all</button><button data-x="fold" title="Show or hide (T)" aria-label="Show or hide advice">${icon(shut ? 'down' : 'up')}</button></span></div>`;
  if (shut) h += `<small>${esc(a[0].title)}</small>`;
  else {
    const ids = DO.queue('advisor');
    if (ids.length) h += `<div class="aall"><small>Does all of today’s advice, not only the items shown here. ${limitNote(ids)}</small><button class="go" data-x="doall" title="Works down the full list under See all, and any follow-up that opens up, rechecking your cash before every step">Do all (${ids.length})</button></div>`;
    h += a.map((x) => `<div class="adv lv${x.level}"><div><b>${esc(x.title)}</b><small>${esc(x.why)}</small></div><div><button class="go" data-x="go" data-v="${x.dept}|${x.tab}">${x.btn === 'Go' ? 'Go' : 'Open'}</button>${x.level ? `<button data-x="later" data-v="${x.id}" title="Hide this for 3 days">Later</button>` : ''}</div></div>`).join('');
  }
  if (h !== boxHtml) { boxHtml = h; el.innerHTML = h; }
}
export function foldAdvice() { const s = G.S.seen; if (s._adv) delete s._adv; else s._adv = 1; G.save(); adviceBox(); }
function goTo(v) { const [id, t] = v.split('|'); if (id === 'advisor' || !hooks.go) openPanel(id, +t); else hooks.go(id, +t); }
function initAdvice() {
  $('#advice').addEventListener('click', (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return; b.blur();
    const x = b.dataset.x, v = b.dataset.v;
    if (x === 'all') openPanel('advisor');
    else if (x === 'fold') foldAdvice();
    else if (x === 'go') goTo(v);
    else if (x === 'doall') { const r = A.doall('advisor'); toast(r.msg, r.ok); G.checkQuests(); G.save(); if (hooks.sync) hooks.sync(); else adviceBox(); }
    else if (x === 'later') { (G.S.seen._later = G.S.seen._later || {})[v] = G.S.day + 3; G.save(); adviceBox(); }
  });
}

P.hr = () => {
  const S = G.S;
  let h = `<div class="kpis">${kpi('Employees', G.staffTotal())}${kpi('Monthly payroll', inrS(G.payroll()))}${kpi('You', 'Proprietor')}</div><p class="hint">Staff do their department’s work every morning, so you can stop running between desks and focus on growth. Joining cost is half a month’s salary.</p><table><tr><th>Department</th><th>Role</th><th>Salary / month</th><th>What they do</th><th>Team</th><th></th></tr>`;
  for (const k in ROLES) { const r = ROLES[k]; h += `<tr><td><span class="who">${icon(k)}${DEPT[k].name}</span></td><td>${r[0]}</td><td>${inr(r[1])}</td><td><small>${r[2]}</small></td><td><b>${S.staff[k]}</b></td><td class="nowrap">${B('Hire', 'hire', k, 'pri', S.staff[k] >= 5)} ${B('Relieve', 'fire', k, '', !S.staff[k])}</td></tr>`; }
  return h + '</table>';
};

P.analytics = () => {
  const S = G.S, tr = S.tot.rev, tc = S.tot.cogs, total = G.sum(Object.keys(tr), (k) => tr[k]) || 1;
  const rc = G.sum(S.recv, (r) => r.amt), last = S.hist.slice(-30), rev30 = G.sum(last, (d) => d.rev) || 1;
  let h = `<div class="kpis">${kpi('Lifetime sales', inrS(total > 1 ? total : 0))}${kpi('Blended gross margin', total > 1 ? ((1 - G.sum(Object.keys(tc), (k) => tc[k]) / total) * 100).toFixed(1) + '%' : '–')}${kpi('Fill rate', S.fillN ? Math.round((S.fillSum / S.fillN) * 100) + '%' : '–')}${kpi('Debtor days', last.length ? Math.round(rc / (rev30 / last.length)) : '–')}${kpi('Inventory days', last.length ? Math.round(G.invValue() / (rev30 / last.length)) : '–')}</div>`;
  h += '<h3>Revenue and margin by channel</h3><table><tr><th>Channel</th><th>Sales</th><th>Share</th><th>Gross profit</th><th>Margin</th><th style="width:34%"></th></tr>';
  for (const k in CHANNELS) { const mg = tr[k] ? (1 - tc[k] / tr[k]) : 0; h += `<tr><td><b>${tag(CHANNELS[k], CH_COLOR[k])}</b></td><td>${inr(tr[k])}</td><td>${((tr[k] / total) * 100).toFixed(0)}%</td><td>${inr(tr[k] - tc[k])}</td><td class="${mg > 0.2 ? 'good' : mg < 0 ? 'bad' : ''}"><b>${tr[k] ? (mg * 100).toFixed(1) + '%' : '–'}</b></td><td>${bar(tr[k] / total, CH_COLOR[k])}</td></tr>`; }
  h += '</table>' + insightView() + '<h3>Daily sales, last 30 days</h3>';
  const mx = Math.max(1, ...last.map((d) => d.rev));
  h += last.length ? `<p class="hint">Click a bar to see that day’s figures.</p><div class="chart">${last.map((d) => `<i data-a="bar" data-v="${d.d}" class="${st.bar === d.d ? 'on' : ''}" title="${G.dateStr(d.d)}: ${inr(d.rev)}" style="height:${Math.max(2, (d.rev / mx) * 100)}%"></i>`).join('')}</div>` : empty('Charts appear after your first day of trading.');
  const sel = last.find((d) => d.d === st.bar);
  if (sel) {
    const avg = G.sum(last, (d) => d.rev) / last.length, cost = sel.opex || 0, net = sel.gp - cost, rank = 1 + last.filter((d) => d.rev > sel.rev).length, vs = avg > 0 ? Math.round((sel.rev / avg - 1) * 100) : 0;
    h += `<div class="foot"><b>${G.dateStr(sel.d)} · Day ${sel.d}</b>${B('Close', 'bar', sel.d)}</div><div class="kpis">${kpi('Sales', inr(sel.rev))}${kpi('Gross profit', inr(sel.gp), sel.gp < 0 ? 'bad' : 'good')}${kpi('Margin', sel.rev ? ((sel.gp / sel.rev) * 100).toFixed(1) + '%' : '–')}${kpi('Costs paid', inr(cost))}${kpi('Net for the day', inr(net), net < 0 ? 'bad' : 'good')}${kpi('Vs 30-day average', avg > 0 ? (vs >= 0 ? '+' : '') + vs + '%' : '–', vs >= 0 ? 'good' : 'warn')}</div><p class="hint">Rank ${rank} of ${last.length} days by sales. Costs paid covers freight, penalties, hiring and campaigns; salaries, rent and power land on the first day of each month.</p>`;
  }
  const pdays = last.filter((d) => 'buy' in d), pmx = Math.max(1, ...last.map((d) => d.buy || 0));
  h += '<h3>Daily purchases, last 30 days</h3>';
  h += pdays.length ? `<p class="hint">Stock bought each day, before GST: company orders, trade market lots and own-brand batches. Click a bar to see that day’s figures.</p><div class="chart">${last.map((d) => `<i data-a="pbar" data-v="${d.d}" class="${st.pbar === d.d ? 'on' : ''}" title="${G.dateStr(d.d)}: ${'buy' in d ? inr(d.buy) : 'not recorded'}" style="height:${Math.max(2, ((d.buy || 0) / pmx) * 100)}%"></i>`).join('')}</div>` : empty('The purchase chart fills from today: each day’s buying is recorded as you play.');
  const ps = pdays.find((d) => d.d === st.pbar);
  if (ps) {
    const b = ps.buy || 0, gross = b * (1 + GST), cr = ps.bcr || 0, pavg = G.sum(pdays, (d) => d.buy || 0) / pdays.length, pvs = pavg > 0 ? Math.round((b / pavg - 1) * 100) : 0;
    const cos = Object.keys(ps.bc || {}).sort((x, y) => ps.bc[y] - ps.bc[x]);
    h += `<div class="foot"><b>${G.dateStr(ps.d)} · Day ${ps.d}</b>${B('Close', 'pbar', ps.d)}</div><div class="kpis">${kpi('Bought, before GST', inr(b))}${kpi('GST paid (input credit)', inr(b * GST))}${kpi('Paid in cash', inr(gross - cr))}${kpi('On supplier credit', inr(cr))}${kpi('Orders · units', (ps.bn || 0) + ' · ' + Math.round(ps.bu || 0).toLocaleString('en-IN'))}${kpi('Vs 30-day average', pavg > 0 ? (pvs >= 0 ? '+' : '') + pvs + '%' : '–', pvs > 50 ? 'warn' : '')}</div>`;
    h += `<p class="hint">Company orders ${inr(ps.po || 0)} · trade market ${inr(ps.spot || 0)} · own-brand batches ${inr(ps.mfg || 0)}. Sales that day were ${inr(ps.rev)}${b ? ', ' + (ps.rev / b).toFixed(2) + '× what you bought' : ''}.</p>`;
    h += cos.length ? `<table><tr><th>Supplier</th><th>Bought, before GST</th><th>Share</th><th style="width:34%"></th></tr>${cos.map((c) => `<tr><td>${G.compName(c)}${S.auth[c] ? ' <b class="good">✓</b>' : ''}</td><td>${inr(ps.bc[c])}</td><td>${Math.round((ps.bc[c] / Math.max(1, b)) * 100)}%</td><td>${bar(ps.bc[c] / Math.max(1, b), c === 'own' ? '#c084fc' : COMPANY[c] ? COMPANY[c].color : '#94a3b8')}</td></tr>`).join('')}</table>` : empty('Nothing was bought that day.');
  }
  const top = Object.keys(S.sold).sort((a, b) => S.sold[b] - S.sold[a]).slice(0, 6), lost = Object.keys(S.lost).sort((a, b) => S.lost[b] * G.prod(b).mrp - S.lost[a] * G.prod(a).mrp).slice(0, 8);
  h += `<div class="two"><div><h3>Top sellers</h3>${top.length ? '<table>' + top.map((p) => `<tr><td>${pname(p)}</td><td>${S.sold[p]} units</td></tr>`).join('') + '</table>' : empty('No sales yet.')}</div><div><h3>Stock-outs (lost sales)</h3>${S.staff.analytics ? (lost.length ? '<table>' + lost.map((p) => `<tr><td>${pname(p)} <small>${G.compName(G.prod(p).cid)}</small></td><td class="bad">${S.lost[p]} units short</td></tr>`).join('') + '</table>' : empty('No stock-outs recorded.')) : empty('Hire a Data Analyst (HR) to see which products customers asked for that you could not supply.')}</div></div>`;
  return h;
};

P.brand = () => {
  const S = G.S, m = MOLECULES[st.mol];
  let h = `<p class="hint">Your own brand is made by a contract manufacturer (third-party / loan licence) at about ${OWN_COST_F * 100}% of MRP. You own the trademark, so there is no company taking its cut: gross margins of 45–58% against 3–12% on company products. Demand depends on brand awareness: build it with Marketing campaigns and your own field MRs (HR).</p><div class="kpis">${kpi('Brands', S.brands.length)}${kpi('Awareness', Math.round(S.aware) + ' / 100')}${kpi('Field MRs', S.staff.brand)}${kpi('Own-brand sales', inrS(S.tot.rev.O))}</div>${bar(S.aware / 100, '#c084fc')}`;
  h += `<h3>Launch a new product (₹1,50,000: drug licence endorsement, artwork, trademark)</h3><div class="row"><div class="form"><select data-set="mol">${MOLECULES.map((x, i) => `<option value="${i}" ${i === st.mol ? 'selected' : ''} ${S.brands.some((b) => b.mol === i) ? 'disabled' : ''}>${x[0]} · ${x[1]} · MRP ₹${x[2]}</option>`).join('')}</select><input type="text" maxlength="18" placeholder="Brand name, e.g. Zenocure" value="${esc(st.bname)}" data-set="bname"><small>Cost ${inr(m[2] * OWN_COST_F)}/unit · sells at ${inr(m[2] * SEG.R.own)} to retailers · margin <b class="good">${((1 - OWN_COST_F / SEG.R.own) * 100).toFixed(0)}%</b></small></div>${B('Launch brand', 'launch', '', 'pri')}</div><h3>My brands</h3>`;
  if (!S.brands.length) return h + empty('No own-brand products yet.');
  for (const b of S.brands) h += `<div class="row"><div><b>${esc(b.name)}</b> <small>${b.pack} · MRP ${inr(b.mrp)} · cost ${inr(b.mrp * OWN_COST_F)}</small><br><small>In stock <b>${G.stock(b.id)}</b>${G.incomingUnits(b.id) ? ' · ' + G.incomingUnits(b.id) + ' being manufactured' : ''} · sold ${S.sold[b.id] || 0} · prices: retail ${inr(b.mrp * SEG.R.own)}, clinics ${inr(b.mrp * SEG.M.own)}, hospital ${inr(b.mrp * SEG.H.own)}, wholesale ${inr(b.mrp * SEG.W.own)}</small></div><div class="nowrap">${[2000, 5000, 10000].map((q) => B('Make ' + q / 1000 + 'k · ' + inrS(q * b.mrp * OWN_COST_F * (1 + GST)), 'mfg', b.id + '|' + q, q === 2000 ? 'pri' : '')).join(' ')}</div></div>`;
  return h;
};

// ───────────────────────── actions ─────────────────────────
function each(list, fn) { let n = 0, last = null; for (const o of list) { const r = fn(o.id); if (r.ok) n++; else last = r; } return { n, last }; }
const A = {
  co: (v) => { st.cid = v; },
  add: (v) => { const [pid, q] = v.split('|'); const c = cartOf(st.cid); c[pid] = (c[pid] || 0) + +q; },
  addall: (v) => { const c = cartOf(st.cid); for (const pid of COMPANY[st.cid].pids) if (!PRODUCTS[pid].cold || G.S.cold) c[pid] = (c[pid] || 0) + +v; },
  clear: () => { st.cart[st.cid] = {}; },
  cat: (v) => { st.cat = v; },
  cadd: (v) => { const [pid, q] = v.split('|'); const c = cartOf(PRODUCTS[pid].cid); c[pid] = (c[pid] || 0) + +q; },
  caddall: (v) => { for (const pid of catIds()) { if (PRODUCTS[pid].cold && !G.S.cold) continue; const c = cartOf(PRODUCTS[pid].cid); c[pid] = (c[pid] || 0) + +v; } },
  cclear: () => { st.cart = {}; },
  poall: () => {
    let n = 0, last = null;
    for (const c of COMPANIES) {
      if (!cartTotals(c.id).units) continue;
      const r = G.placePO(c.id, cartOf(c.id));
      if (r.ok) { n++; st.cart[c.id] = {}; } else last = { ok: false, msg: c.name + ': ' + r.msg };
    }
    if (!n && !last) return { ok: false, msg: 'Cart is empty: enter quantities first.' };
    return n ? { ok: true, msg: n + ' purchase order(s) placed.' + (last ? ' Not placed · ' + last.msg : '') } : last;
  },
  po: (v) => { const r = G.placePO(v, cartOf(v)); if (r.ok) st.cart[v] = {}; return r; },
  auth: (v) => G.authorise(v),
  spot: (v) => G.buySpot(+v),
  spotdeep: () => {
    const ls = deepLots(); let n = 0, last = null;
    for (const l of ls) { const r = G.buySpot(l.id); if (r.ok) n++; else last = r.msg; }
    if (!ls.length) return { ok: false, msg: 'No lot is more than 9% below PTS today.' };
    return n ? { ok: true, msg: n + ' of ' + ls.length + ' lot(s) bought.' + (last ? ' Not bought · ' + last : '') } : { ok: false, msg: last };
  },
  tsell: (v) => { const [pid, f] = v.split('|'); return G.tradeSell(pid, +f); },
  tsellgreen: () => {
    const ids = profitable(), m = G.S.month, rev = m.rev, gp = m.rev - m.cogs;
    const r = each(ids.map((id) => ({ id })), (id) => G.tradeSell(id, 1));
    return r.n ? { ok: true, msg: 'Sold ' + r.n + ' product(s) to the trade for ' + inr(m.rev - rev) + ': profit ' + inr(m.rev - m.cogs - gp) + '.' } : { ok: false, msg: 'Nothing sells at a profit right now.' };
  },
  pay: (v) => G.payNow(+v),
  upg: (v) => G.upgrade(v),
  liq: () => G.liquidate(),
  accept: (v) => G.acceptOrder(+v),
  reject: (v) => G.rejectOrder(+v),
  acceptall: () => { const r = each(G.S.orders.filter((o) => o.st === 'new'), G.acceptOrder); return { ok: true, msg: r.n + ' order(s) accepted → Billing.' }; },
  bill: (v) => G.billOrder(+v),
  buymissing: (v) => {
    const need = missingStock(v ? +v : 0), by = {};
    for (const pid in need) (by[PRODUCTS[pid].cid] = by[PRODUCTS[pid].cid] || {})[pid] = need[pid];
    let n = 0, last = null;
    for (const cid in by) {
      const cart = by[cid];
      if (G.S.auth[cid]) { let val = 0; for (const pid in cart) val += cart[pid] * G.buyPrice(pid); if (val > 0 && val < 25000) { const k = 25000 / val; for (const pid in cart) cart[pid] = Math.ceil(cart[pid] * k * 1.02); } }
      const r = G.placePO(cid, cart);
      if (r.ok) n++; else last = COMPANY[cid].name + ': ' + r.msg;
    }
    if (!n && !last) return { ok: false, msg: 'Nothing to buy: every product is in stock or already coming.' };
    return n ? { ok: true, msg: n + ' purchase order(s) placed for out-of-stock items.' + (last ? ' Not placed · ' + last : '') } : { ok: false, msg: last };
  },
  billall: () => { const r = each(G.S.orders.filter((o) => o.st === 'ok'), G.billOrder); return r.n ? { ok: true, msg: r.n + ' invoice(s) raised → Dispatch.' + (r.last ? ' Others waiting: ' + r.last.msg : '') } : r.last; },
  ship: (v) => { const r = G.shipOrder(+v); if (r.ok && hooks.truck) hooks.truck(); return r; },
  shipall: () => { const r = each(G.S.orders.filter((o) => o.st === 'billed'), G.shipOrder); if (r.n && hooks.truck) hooks.truck(); return r.n ? { ok: true, msg: r.n + ' order(s) dispatched.' + (r.last ? ' Vans are full for today.' : '') } : r.last; },
  cust: (v) => G.addCustomer(v),
  deal: (v) => G.acceptDeal(+v),
  camp: (v) => G.runCampaign(v),
  tick: (v) => { const [id, m] = v.split('|'); return G.resolveTicket(+id, +m); },
  tickall: (v) => {
    const cash = G.S.cash, r = each(G.S.tickets, (id) => G.resolveTicket(id, +v)), spent = cash - G.S.cash;
    if (!r.n) return r.last || { ok: false, msg: 'No open complaints.' };
    return { ok: true, msg: ['Apology calls made', 'Credit notes issued', 'Priority replacements sent'][+v] + ' for ' + r.n + ' complaint(s)' + (spent ? ', ' + inr(spent) + ' spent' : '') + '.' + (r.last ? ' Others still open: ' + r.last.msg : '') };
  },
  claim: (v) => G.fileClaim(+v),
  claimall: () => {
    const cs = G.S.claimPool.filter((c) => G.claimPct(c)), val = G.sum(cs, (c) => c.val * G.claimPct(c)), r = each(cs, G.fileClaim);
    return r.n ? { ok: true, msg: r.n + ' claim(s) filed for ' + inr(val) + '.' } : { ok: false, msg: 'Nothing claimable right now.' };
  },
  woff: (v) => G.writeOff(+v),
  call: (v) => G.callCustomer(+v),
  callall: () => {
    const rs = callable(), got = G.S.collected;
    if (!rs.length) return { ok: false, msg: 'No due bills left to call today.' };
    const r = each(rs, G.callCustomer), amt = G.S.collected - got;
    return r.n ? { ok: true, msg: r.n + ' of ' + rs.length + ' bill(s) paid: ' + inr(amt) + ' received.' + (r.n < rs.length ? ' The rest asked for a few more days.' : '') } : { ok: false, msg: 'Called for ' + rs.length + ' bill(s). All asked for a few more days.' };
  },
  disc: (v) => G.setDiscount(+v),
  cpol: (v) => G.setPolicy(v),
  lim: (v) => { const [seg, k, ...c] = v.split('|'); return G.setLimit(c.join('|'), seg, +k); },
  hold: (v) => G.toggleHold(v),
  cdisc: (v) => G.offerDiscount(+v),
  legal: (v) => G.legalNotice(+v),
  ret: (v) => { const [id, m] = v.split('|'); return G.settleReturn(+id, m); },
  retall: (v) => { const r = each(G.returnsDue(), (id) => G.settleReturn(id, v)); return { ok: true, msg: r.n + (v === 'reject' ? ' return(s) refused. Those customers are unhappy.' : ' return(s) settled by credit note.') }; },
  xch: (v) => G.exchangeStock(v),
  xchall: () => { const ids = [...new Set(G.exchangeable().filter((x) => x.can).map((x) => x.pid))]; const r = each(ids.map((id) => ({ id })), (id) => G.exchangeStock(id)); return r.n ? { ok: true, msg: r.n + ' product(s) sent back for fresh stock.' } : r.last; },
  loan: (v) => G.takeLoan(+v),
  repay: (v) => G.repayLoan(+v),
  file: (v) => G.fileDue(+v),
  hire: (v) => G.hire(v),
  fire: (v) => G.fire(v),
  launch: () => { const r = G.launchBrand(st.mol, st.bname); if (r.ok) st.bname = ''; return r; },
  mfg: (v) => { const [id, q] = v.split('|'); return G.manufacture(id, +q); },
  tab: (v) => { tab = +v; st.q = ''; },
  gobuy: (v) => { const p = PRODUCTS[v]; st.cid = p.cid; const c = cartOf(p.cid); c[v] = Math.max(c[v] || 0, Math.ceil(Math.max(100, (G.S.vel[v] || 0) * 12) / 10) * 10); if (hooks.go) setTimeout(() => hooks.go('purchase'), 0); return { ok: true, msg: 'Added to the ' + COMPANY[p.cid].name + ' cart at Purchase.' }; },
  doit: (v) => { const r = DO.apply(v); if (r.shipped && hooks.truck) hooks.truck(); return r; },
  doall: (v) => { const r = v === 'advisor' ? DO.applyToday() : DO.applyAll(DO.queue(v)); if (r.shipped && hooks.truck) hooks.truck(); return r; }, // also used by the box on the main screen
  advgo: (v) => { setTimeout(() => goTo(v), 0); },
  bar: (v) => { st.bar = st.bar === +v ? null : +v; },
  pbar: (v) => { st.pbar = st.pbar === +v ? null : +v; },
  unlater: (v) => { delete G.S.seen._later[v]; },
  fillcart: () => {
    const r = ADV.restockPlan();
    for (const x of r.items) { const c = cartOf(x.cid); c[x.pid] = Math.max(c[x.pid] || 0, x.q); }
    st.cat = 'all'; setTimeout(() => goTo('purchase|3'), 0);
    return { ok: true, msg: 'Carts filled with ' + r.items.length + ' product(s). Check them, then press Place all orders.' };
  },
  tipok: () => { G.S.seen[cur] = 1; },
  close: () => { closePanel(); },
};

const body = () => `${G.S.seen[cur] || !TIPS[cur] ? '' : `<div class="tip"><div><b>First visit</b><br>${TIPS[cur]}</div>${B('Got it', 'tipok')}</div>`}${P[cur]()}`;
export function render() {
  if (!cur) return;
  const d = cur === 'advisor' ? ADVISOR : DEPT[cur], old = $('#pbody'), top = old ? old.scrollTop : 0;
  const tabs = TABS[cur] ? `<div class="tabs">${TABS[cur].map((t, i) => `<button class="${i === tab && !searching() ? 'on' : ''}" data-a="tab" data-v="${i}">${t}</button>`).join('')}${cur === 'purchase' ? `<input id="psearch" type="search" placeholder="Search products" aria-label="Search products" autocomplete="off" value="${esc(st.q)}">` : ''}</div>` : '';
  $('#panel').innerHTML = `<div class="phead" style="--c:${d.color}">${icon(d.id)}<div><h2>${d.name}</h2><small>${d.blurb}${cur === 'advisor' ? '' : d.lv ? ' · 1st floor' : ' · Ground floor'}</small></div><div class="pcash"><span>Bank <b>${inrS(G.S.cash)}</b></span><button class="btn" data-a="close" data-v="" title="Close (Esc)">${icon('close')}Close</button></div></div>${tabs}<div id="pbody">${body()}</div>`;
  $('#pbody').scrollTop = top;
}
export function openPanel(id, t = 0) { if (cur && cur !== id && G.S) G.S.seen[cur] = 1; cur = id; tab = t; st.q = ''; $('#overlay').classList.add('show'); render(); }
export function closePanel() { if (cur && G.S) { G.S.seen[cur] = 1; G.save(); } cur = null; $('#overlay').classList.remove('show'); }

export function initUI() {
  initAdvice();
  $('#panel').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const r = A[b.dataset.a](b.dataset.v);
    if (r && r.msg) toast(r.msg, r.ok);
    G.checkQuests(); G.save();
    if (hooks.sync) hooks.sync();
    render();
  });
  $('#panel').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.cart) { cartOf(t.dataset.cid || st.cid)[t.dataset.cart] = Math.max(0, Math.floor(+t.value || 0)); const cl = $('#cartline'); if (cl) cl.innerHTML = tab === 3 || searching() ? allCartLine() : cartLine(st.cid); }
    if (t.id === 'psearch') { st.q = t.value; $('#pbody').innerHTML = body(); $('#pbody').scrollTop = 0; document.querySelectorAll('#panel .tabs button').forEach((b, i) => b.classList.toggle('on', i === tab && !searching())); }
    if (t.dataset.set === 'bname') st.bname = t.value;
  });
  $('#panel').addEventListener('change', (e) => { if (e.target.dataset.set === 'mol') { st.mol = +e.target.value; render(); } });
  $('#overlay').addEventListener('pointerdown', (e) => { if (e.target.id === 'overlay') closePanel(); });
}

// ───────────────────────── directory (Tab) ─────────────────────────
export function directory(onPick) {
  const p = G.pending(), el = $('#dir');
  if (el.classList.contains('show')) { el.classList.remove('show'); return; }
  const floor = (lv, name) => `<h3>${name}</h3><div class="dgrid">${DEPTS.filter((d) => d.lv === lv).map((d) => `<button data-d="${d.id}" style="--c:${d.color}">${icon(d.id)}<b>${d.name}</b>${p[d.id] ? '<em>' + p[d.id] + '</em>' : ''}</button>`).join('')}</div>`;
  el.innerHTML = `<div class="dirbox"><h2>Department directory</h2><small>Click to walk straight there (intercom shortcut). Esc to close. Numbers show work waiting.</small>${floor(1, '1st floor')}${floor(0, 'Ground floor')}</div>`;
  el.classList.add('show');
  el.onclick = (e) => { const b = e.target.closest('[data-d]'); el.classList.remove('show'); if (b) onPick(b.dataset.d); };
}
export const dirOpen = () => $('#dir').classList.contains('show');
export const closeDir = () => $('#dir').classList.remove('show');
