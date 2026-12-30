// Static game data: suppliers, products, customers, departments.
// Every company here is invented. Prices are illustrative game values, not real market prices.
// Ids stay the same as earlier versions so old saved games still load.

export const GST = 0.05;          // GST on medicines
export const PTS_F = 0.686;       // price-to-stockist as a fraction of MRP
export const DAY_SECONDS = 24;    // real seconds per game day at 1x

// [name, pack, MRP, category, popularity 1-5, coldChain]
const C = (id, name, city, focus, tier, color, products) => ({
  id, name, city, focus, tier, color,
  deposit: [100000, 175000, 300000][tier],
  repNeed: [35, 48, 60][tier],
  credit: [30, 21, 21][tier],
  products,
});

export const COMPANIES = [
  C('sun', 'Suryanex Pharma', 'Mumbai', 'Cardiac · Neuro · Gastro', 2, '#f59e0b', [
    ['Rosuvastatin 10mg', '10 tabs', 185, 'cardiac', 5], ['Levetiracetam 500mg', '10 tabs', 120, 'cns', 3], ['Pantoprazole 40mg', '15 tabs', 110, 'gastro', 5]]),
  C('cipla', 'Pranavyu Labs', 'Mumbai', 'Respiratory · Anti-infective', 2, '#0ea5e9', [
    ['Salbutamol Inhaler 100mcg', '200 doses', 160, 'respiratory', 5], ['Budesonide Respules 0.5mg', '5 x 2ml', 210, 'respiratory', 3], ['Azithromycin 500mg', '3 tabs', 72, 'anti-infective', 5]]),
  C('drl', 'Deccan Remedia', 'Hyderabad', 'Gastro · Pain · Allergy', 2, '#7c3aed', [
    ['Omeprazole 20mg', '15 caps', 65, 'gastro', 5], ['Cetirizine 10mg', '10 tabs', 22, 'respiratory', 4], ['Ketorolac 10mg DT', '10 tabs', 95, 'pain', 3]]),
  C('lupin', 'Kesarix Healthcare', 'Mumbai', 'Anti-TB · Diabetes · Cephalosporins', 2, '#16a34a', [
    ['Rifampicin + Isoniazid', '10 tabs', 140, 'anti-infective', 2], ['Metformin SR 500mg', '10 tabs', 48, 'diabetes', 5], ['Cefixime 200mg', '10 tabs', 110, 'anti-infective', 4]]),
  C('zydus', 'Sabarmed Lifesciences', 'Ahmedabad', 'Cardiac · Gastro · Respiratory', 1, '#0891b2', [
    ['Atorvastatin 10mg', '10 tabs', 90, 'cardiac', 5], ['Pantoprazole + Domperidone', '10 caps', 150, 'gastro', 4], ['Etofylline + Theophylline', '30 tabs', 35, 'respiratory', 3]]),
  C('torrent', 'Narmadex Pharma', 'Ahmedabad', 'Cardiac · CNS', 1, '#dc2626', [
    ['Losartan 50mg', '10 tabs', 75, 'cardiac', 4], ['Escitalopram 10mg', '10 tabs', 105, 'cns', 3], ['Nebivolol 5mg', '10 tabs', 130, 'cardiac', 3]]),
  C('mankind', 'Lokvita Pharma', 'New Delhi', 'Mass market · Antibiotics · Vitamins', 1, '#ea580c', [
    ['Amoxicillin + Clavulanate 625', '10 tabs', 205, 'anti-infective', 5], ['Multivitamin Capsules', '15 caps', 110, 'vitamins', 4], ['Telmisartan 40mg', '10 tabs', 70, 'cardiac', 5]]),
  C('auro', 'Golconda Bioremedies', 'Hyderabad', 'Anti-infectives', 0, '#2563eb', [
    ['Cefpodoxime 200mg', '10 tabs', 135, 'anti-infective', 4], ['Ciprofloxacin 500mg', '10 tabs', 42, 'anti-infective', 4], ['Levofloxacin 500mg', '10 tabs', 95, 'anti-infective', 3]]),
  C('alkem', 'Konkanix Labs', 'Mumbai', 'Anti-infective · Gastro · Pain', 1, '#be123c', [
    ['Cefuroxime 500mg', '10 tabs', 290, 'anti-infective', 3], ['Rabeprazole 20mg', '10 tabs', 85, 'gastro', 4], ['Paracetamol 650mg', '15 tabs', 32, 'pain', 5]]),
  C('abbott', 'Meridiana Health India', 'Mumbai', 'Thyroid · Women’s health · Gastro', 2, '#0284c7', [
    ['Levothyroxine 50mcg', '100 tabs', 140, 'hormone', 5], ['Dydrogesterone 10mg', '10 tabs', 620, 'gynae', 3], ['Antacid Gel', '200 ml', 130, 'gastro', 4]]),
  C('glen', 'Sahyamed Therapeutics', 'Mumbai', 'Derma · Respiratory · Cardiac', 1, '#059669', [
    ['Clotrimazole Cream 1%', '30 g', 85, 'derma', 4], ['Telmisartan + Amlodipine', '10 tabs', 160, 'cardiac', 4], ['Montelukast + Levocetirizine', '10 tabs', 180, 'respiratory', 5]]),
  C('intas', 'Ambavati Pharma', 'Ahmedabad', 'CNS · Oncology', 1, '#9333ea', [
    ['Clonazepam 0.5mg', '10 tabs', 38, 'cns', 4], ['Sertraline 50mg', '10 tabs', 78, 'cns', 3], ['Imatinib 400mg', '10 tabs', 1900, 'onco', 1]]),
  C('macleods', 'Marinex Pharma', 'Mumbai', 'Cardiac · Diabetes · Anti-infective', 0, '#ca8a04', [
    ['Amlodipine 5mg', '10 tabs', 28, 'cardiac', 5], ['Ofloxacin + Ornidazole', '10 tabs', 110, 'anti-infective', 4], ['Glimepiride 2mg', '10 tabs', 60, 'diabetes', 4]]),
  C('biocon', 'Nandibio Labs', 'Bengaluru', 'Insulins · Biologics (cold chain)', 2, '#db2777', [
    ['Insulin Glargine Cartridge', '3 ml', 620, 'diabetes', 3, 1], ['Human Insulin 30/70 Vial', '10 ml', 160, 'diabetes', 4, 1], ['Tacrolimus 1mg', '10 caps', 310, 'onco', 1]]),
  C('ipca', 'Vaitarna Labs', 'Mumbai', 'Pain · Anti-malarial · Rheumatology', 0, '#65a30d', [
    ['Hydroxychloroquine 200mg', '10 tabs', 95, 'pain', 3], ['Aceclofenac + Paracetamol', '10 tabs', 70, 'pain', 5], ['Artemether + Lumefantrine', '6 tabs', 190, 'anti-infective', 2]]),
  C('alembic', 'Vishwamitri Pharma', 'Vadodara', 'Macrolides · Cough & cold', 0, '#0d9488', [
    ['Azithromycin 250mg', '6 tabs', 68, 'anti-infective', 4], ['Cough Syrup', '100 ml', 115, 'respiratory', 5], ['Roxithromycin 150mg', '10 tabs', 88, 'anti-infective', 2]]),
  C('ajanta', 'Elloravis Pharma', 'Mumbai', 'Ophthalmology · Derma · Cardiac', 0, '#4f46e5', [
    ['Lubricant Eye Drops', '10 ml', 145, 'eye', 4], ['Metoprolol XR 50mg', '10 tabs', 92, 'cardiac', 4], ['Antifungal Lotion', '30 ml', 165, 'derma', 3]]),
  C('gsk', 'Westbridge Pharma India', 'Mumbai', 'Antibiotics · Vaccines · Nutrition', 2, '#f97316', [
    ['Amoxicillin + Clavulanate 625 (Premium)', '10 tabs', 225, 'anti-infective', 5], ['Calcium + Vitamin D3', '15 tabs', 125, 'vitamins', 4], ['Hepatitis-B Vaccine', '1 ml', 320, 'vaccine', 2, 1]]),
  C('pfizer', 'Northpoint Pharma India', 'Mumbai', 'Vitamins · Pain · Neuro', 2, '#1d4ed8', [
    ['B-Complex + Vitamin C', '20 caps', 55, 'vitamins', 5], ['Pregabalin 75mg', '10 caps', 210, 'cns', 4], ['Piroxicam 20mg DT', '10 tabs', 95, 'pain', 3]]),
  C('emcure', 'Indrayani Pharma', 'Pune', 'Gynaecology · Iron · Haematology', 0, '#b45309', [
    ['Iron Sucrose Injection', '5 ml', 290, 'gynae', 2], ['Ferrous Ascorbate + Folic Acid', '10 tabs', 155, 'gynae', 4], ['Tranexamic Acid 500mg', '10 tabs', 210, 'gynae', 3]]),
];

export const PRODUCTS = {};
for (const c of COMPANIES) {
  c.pids = [];
  c.products.forEach((p, i) => {
    const id = c.id + i;
    PRODUCTS[id] = { id, cid: c.id, name: p[0], pack: p[1], mrp: p[2], cat: p[3], pop: p[4], cold: !!p[5] };
    c.pids.push(id);
  });
}
export const COMPANY = Object.fromEntries(COMPANIES.map((c) => [c.id, c]));

// Own-brand molecules: [name, pack, MRP, popularity]
export const MOLECULES = [
  ['Paracetamol 650mg', '15 tabs', 30, 5], ['Pantoprazole 40mg', '10 tabs', 95, 5], ['Azithromycin 500mg', '3 tabs', 70, 4],
  ['Cetirizine 10mg', '10 tabs', 20, 4], ['Multivitamin + Zinc', '15 caps', 99, 4], ['Calcium + Vitamin D3', '15 tabs', 110, 4],
  ['Aceclofenac + Paracetamol', '10 tabs', 65, 5], ['Metformin SR 500mg', '10 tabs', 45, 4], ['Amoxicillin + Clavulanate 625', '10 tabs', 190, 4],
  ['Protein Powder (Vanilla)', '200 g', 350, 3],
];
export const OWN_COST_F = 0.2; // contract manufacturing cost as fraction of MRP

// Selling channels. mult = price over PTS for company goods; own = fraction of MRP for own brand.
export const SEG = {
  W: { name: 'Wholesalers', short: 'Wholesale', mult: 1.05, own: 0.38, credit: 21, val: [14000, 38000], lines: [2, 5], base: 0.22, pay: 0.3, color: '#38bdf8', add: 15000 },
  R: { name: 'Retail Chemists', short: 'Retail', mult: 1.111, own: 0.45, credit: 14, val: [1500, 4200], lines: [2, 5], base: 0.36, pay: 0.35, color: '#4ade80', add: 5000 },
  H: { name: 'Corporate Hospitals', short: 'Hospital', mult: 1.07, own: 0.4, credit: 45, val: [22000, 55000], lines: [3, 6], base: 0.2, pay: 0.15, color: '#f472b6', add: 0 },
  M: { name: 'MR / Doctor Clinics', short: 'MR channel', mult: 1.133, own: 0.48, credit: 10, val: [2400, 6500], lines: [2, 4], base: 0.3, pay: 0.4, color: '#fbbf24', add: 8000 },
  E: { name: 'E-Pharmacies', short: 'E-Pharmacy', mult: 1.06, own: 0.42, credit: 30, val: [3500, 9500], lines: [3, 6], base: 0.3, pay: 0.35, color: '#fb7185', add: 40000 },
  B: { name: 'Online B2B Buyers', short: 'Online B2B', mult: 1.09, own: 0.44, credit: 0, val: [2000, 6000], lines: [2, 5], base: 0.36, pay: 1, color: '#818cf8', add: 0 },
};
// share of shipments that come back, and default credit limit per account
export const RETURN_P = { W: 0.05, R: 0.07, H: 0.03, M: 0.05, E: 0.14, B: 0.08 };
export const CREDIT_LIMIT = { W: 800000, R: 150000, H: 2000000, M: 150000, E: 600000, B: 0 };
export const CHANNELS = { W: 'Wholesalers', R: 'Retailers', H: 'Hospitals', M: 'MR channel', E: 'E-Pharmacies', B: 'Online B2B', O: 'Own brand', T: 'Trading' };
export const CH_COLOR = { W: '#38bdf8', R: '#4ade80', H: '#f472b6', M: '#fbbf24', E: '#fb7185', B: '#818cf8', O: '#c084fc', T: '#94a3b8' };

export const NAMES = {
  E: ['DawaiDoor Online', 'GoliExpress', 'MediCart 24', 'Sehat Basket', 'QuickRx India', 'Aushadhi Online'],
  B: ['Sri Balaji Medicals (online)', 'Krishna Pharmacy (online)', 'Apna Medico (online)', 'Green Cross Chemist (online)', 'Maa Durga Medicals (online)', 'Star Pharmacy (online)', 'Nirog Chemist (online)', 'Ganesh Medicals (online)', 'Arogya Store (online)', 'Metro Chemist (online)', 'Seva Medicos (online)', 'Ashirwad Pharmacy (online)', 'Pooja Medicals (online)', 'Navjeevan Chemist (online)'],
  R: ['Jai Ambe Medicos', 'New Life Chemist', 'Gupta Medical Hall', 'Sai Kripa Pharmacy', 'Wellness Chemist & Druggist', 'City Care Medicos', 'Mahavir Medical Stores', 'Lifeline Pharmacy', 'Shiv Shakti Medicos', 'Om Sai Chemist', 'National Medical Agency', 'Royal Chemists', 'Annapurna Medicals', 'Shree Ganesh Pharmacy', 'Noor Medical Store', 'St. Thomas Medicals', 'Balaji Chemist', 'Green Cross Pharmacy', 'Kaveri Medicals', 'Punjab Medical Hall', 'Janta Medical Store', 'Sunrise Chemists', 'Krishna Medicos', 'Family Care Pharmacy'],
  W: ['Agarwal Pharma Traders', 'Laxmi Drug House', 'Bharat Medical Agencies', 'Shah Brothers Pharma', 'Unique Drug Distributors', 'Patel Surgicals & Pharma', 'Venkateshwara Agencies', 'Singh Medicine Traders', 'Eastern Drug Syndicate', 'Deccan Pharma Wholesale'],
  H: ['Sanjeevani Multispeciality Hospital', 'Medicity Heart Institute', 'Aarogyam Super Speciality', 'Lotus Women & Child Hospital', 'Shanti Cancer Centre', 'Global Care Hospitals', 'Trinity Ortho & Trauma', 'Narmada Kidney Institute'],
  M: ['Dr. Mehta Clinic (MR Rakesh)', 'Dr. Iyer Nursing Home (MR Suresh)', 'Dr. Khan Polyclinic (MR Imran)', 'Dr. Sharma Diabetes Centre (MR Pooja)', 'Dr. Nair Child Clinic (MR Anil)', 'Dr. Joshi Ortho Clinic (MR Kavita)', 'Dr. Banerjee Skin Clinic (MR Dev)', 'Dr. Fernandes ENT (MR Neha)', 'Dr. Rao Heart Clinic (MR Vikram)', 'Dr. Kapoor Gynae Centre (MR Ritu)'],
};

// Departments: id, name, floor (0 ground / 1 mezzanine), x, z, icon, colour, blurb
export const DEPTS = [
  { id: 'purchase', name: 'Purchase', lv: 0, x: -13, z: 10.2, icon: '📦', color: '#f59e0b', blurb: 'Buy from 20 pharma majors · trade market' },
  { id: 'ops', name: 'Operations', lv: 0, x: 7, z: 2.5, icon: '🏭', color: '#22d3ee', blurb: 'Inventory, racks, cold room, expiry' },
  { id: 'dispatch', name: 'Dispatch & Logistics', lv: 0, x: 6, z: 10.2, icon: '🚚', color: '#fb923c', blurb: 'Ship invoiced orders' },
  { id: 'billing', name: 'Billing', lv: 0, x: -12, z: -7, icon: '🧾', color: '#a3e635', blurb: 'Raise GST invoices' },
  { id: 'brand', name: 'Own Brand Studio', lv: 0, x: 0, z: -8.5, icon: '⭐', color: '#c084fc', blurb: 'Launch & manufacture your own brand' },
  { id: 'sales', name: 'Sales', lv: 1, x: -16, z: -10.5, icon: '🤝', color: '#4ade80', blurb: 'Orders, customers, online channels, MR deals' },
  { id: 'marketing', name: 'Marketing', lv: 1, x: -11.4, z: -10.5, icon: '📣', color: '#f472b6', blurb: 'Campaigns, schemes, tenders' },
  { id: 'cr', name: 'Customer Relations', lv: 1, x: -6.8, z: -10.5, icon: '☎️', color: '#38bdf8', blurb: 'Complaints & satisfaction' },
  { id: 'claims', name: 'Claims', lv: 1, x: -2.2, z: -10.5, icon: '📋', color: '#fbbf24', blurb: 'Company claims, customer returns, expiry exchange' },
  { id: 'accounts', name: 'Accounts', lv: 1, x: 2.4, z: -10.5, icon: '💰', color: '#34d399', blurb: 'Cash, credit control, payables, loan' },
  { id: 'tax', name: 'Taxation & GST', lv: 1, x: 7, z: -10.5, icon: '🏛️', color: '#f87171', blurb: 'GSTR-1, GSTR-3B, advance tax' },
  { id: 'hr', name: 'Human Resources', lv: 1, x: 11.6, z: -10.5, icon: '👥', color: '#a78bfa', blurb: 'Hire staff to automate departments' },
  { id: 'analytics', name: 'Analytics', lv: 1, x: 16, z: -10.5, icon: '📊', color: '#60a5fa', blurb: 'Channel margins, trends, stock-outs' },
];
export const DEPT = Object.fromEntries(DEPTS.map((d) => [d.id, d]));

// Staff roles: dept id -> [title, monthly salary, what they do]
export const ROLES = {
  sales: ['Sales Executive', 22000, 'Auto-accepts 8 orders/day'],
  billing: ['Billing Clerk', 16000, 'Auto-invoices 8 orders/day'],
  dispatch: ['Dispatch Helper', 15000, 'Auto-ships 6 orders/day (within van capacity)'],
  purchase: ['Purchase Officer', 24000, 'Auto-reorders fast movers from authorised companies'],
  ops: ['Store Keeper', 17000, 'Less transit breakage · +10% rack capacity each (max 3)'],
  accounts: ['Accountant', 26000, 'Faster collections from customers'],
  tax: ['Tax Consultant', 28000, 'Files GST returns on time automatically'],
  cr: ['Customer Care Exec', 18000, 'Resolves 3 complaints/day'],
  claims: ['Claims Clerk', 18000, 'Files claims, settles customer returns, exchanges near-expiry stock'],
  marketing: ['Marketing Manager', 32000, 'Campaigns cost 25% less'],
  analytics: ['Data Analyst', 35000, 'Demand forecast: +8% orders, shows stock-out hints'],
  brand: ['Field MR (own brand)', 30000, 'Builds own-brand awareness & clinic demand'],
};

export const CAMPAIGNS = [
  { id: 'retail', name: 'Retailer Scheme Month', cost: 40000, days: 30, desc: 'Retail chemist demand +40% for 30 days' },
  { id: 'trade', name: 'Wholesale Trade Scheme', cost: 30000, days: 30, desc: 'Wholesaler demand +40% for 30 days' },
  { id: 'cme', name: 'Doctor CME & MR Meet', cost: 60000, days: 30, desc: 'MR-channel demand +50%, own-brand awareness +8' },
  { id: 'tender', name: 'Hospital Tender Bid', cost: 50000, days: 0, desc: 'Chance to win a corporate hospital rate contract' },
  { id: 'expo', name: 'Pharma Expo Stall', cost: 100000, days: 0, desc: 'Reputation +5, new retailers and a wholesaler' },
  { id: 'blitz', name: 'Own-Brand Launch Blitz', cost: 80000, days: 0, desc: 'Own-brand awareness +20 (needs an own brand)' },
  { id: 'app', name: 'B2B Ordering App', cost: 200000, days: -1, desc: 'Permanent: all demand +15%, opens the prepaid Online B2B channel' },
];

export const TICKET_TYPES = ['Late delivery', 'Short supply on invoice', 'Damaged carton', 'Wrong batch delivered', 'Rate mismatch on bill', 'Scheme not passed on'];
