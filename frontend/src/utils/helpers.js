/* ---------------- formatting ---------------- */
export const formatMoney = (n, withSymbol = true) => {
  const v = Number(n || 0);
  const s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? '−' : ''}${withSymbol ? '₹' : ''}${s}`;
};

export const formatCompact = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)}K`;
  return `₹${v.toFixed(0)}`;
};

export const formatQty = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

export const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/** yyyy-mm-dd for <input type="date"> in local time */
export const toInputDate = (d = new Date()) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};

export const addDays = (d, days) => {
  const x = new Date(d);
  x.setDate(x.getDate() + Number(days || 0));
  return x;
};

export const joinAddress = (a = {}) =>
  [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.pincode].filter(Boolean).join(', ');

export const isOverdue = (inv) =>
  inv.type === 'invoice' && ['unpaid', 'partial'].includes(inv.status) && inv.dueDate && new Date(inv.dueDate) < new Date();

export const errorMessage = (err) => {
  const status = err?.response?.status;
  if (!err?.response || [502, 503, 504].includes(status)) {
    return 'Cannot reach the server. Make sure the backend is running (run "npm run dev" in the project root folder).';
  }
  return err.response.data?.message || err.message || 'Something went wrong';
};

/* ---------------- maths (mirrors backend/src/utils/calc.js) ---------------- */
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function computeTotals(items = [], { intra = true, roundOff = true } = {}) {
  const lines = items.map((it) => {
    const qty = Number(it.qty) || 0;
    const rate = Number(it.rate) || 0;
    const discount = Math.min(Math.max(Number(it.discount) || 0, 0), 100);
    const gstRate = Number(it.gstRate) || 0;
    const grossAmount = r2(qty * rate);
    const discountAmount = r2((grossAmount * discount) / 100);
    const taxableValue = r2(grossAmount - discountAmount);
    const taxAmount = r2((taxableValue * gstRate) / 100);
    return { grossAmount, discountAmount, taxableValue, taxAmount, amount: r2(taxableValue + taxAmount), gstRate };
  });
  const sum = (k) => r2(lines.reduce((s, l) => s + l[k], 0));
  const taxableTotal = sum('taxableValue');
  const taxTotal = sum('taxAmount');
  const cgst = intra ? r2(taxTotal / 2) : 0;
  const sgst = intra ? r2(taxTotal - cgst) : 0;
  const exact = r2(taxableTotal + taxTotal);
  const grandTotal = roundOff ? Math.round(exact) : exact;
  return {
    lines,
    grossTotal: sum('grossAmount'),
    discountTotal: sum('discountAmount'),
    taxableTotal,
    taxTotal,
    cgst,
    sgst,
    igst: intra ? 0 : taxTotal,
    roundOff: r2(grandTotal - exact),
    grandTotal: r2(grandTotal),
  };
}

/* ---------------- amount in words (Indian system) ---------------- */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const three = (n) =>
  [Math.floor(n / 100) ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n % 100 ? two(n % 100) : ''].filter(Boolean).join(' ');
function intWords(n) {
  if (!n) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 1e7);
  if (crore) parts.push(`${intWords(crore)} Crore`);
  if (Math.floor((n % 1e7) / 1e5)) parts.push(`${two(Math.floor((n % 1e7) / 1e5))} Lakh`);
  if (Math.floor((n % 1e5) / 1e3)) parts.push(`${two(Math.floor((n % 1e5) / 1e3))} Thousand`);
  if (n % 1000) parts.push(three(n % 1000));
  return parts.join(' ');
}
export function amountInWords(amount) {
  const v = Math.round((Number(amount) || 0) * 100);
  const rupees = Math.floor(v / 100);
  const paise = v % 100;
  return `${intWords(rupees)} Rupees${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

/* ---------------- constants ---------------- */
export const UNITS = ['NOS', 'PCS', 'KGS', 'MTR', 'SQ FT', 'SQ MTR', 'RFT', 'ROLL', 'BAG', 'SET', 'BOX', 'JOB', 'HRS'];
export const GST_RATES = [0, 5, 12, 18, 28];
export const PAYMENT_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card', 'Other'];

export const STATES = [
  ['Andaman and Nicobar Islands', '35'], ['Andhra Pradesh', '37'], ['Arunachal Pradesh', '12'], ['Assam', '18'],
  ['Bihar', '10'], ['Chandigarh', '04'], ['Chhattisgarh', '22'], ['Dadra and Nagar Haveli and Daman and Diu', '26'],
  ['Delhi', '07'], ['Goa', '30'], ['Gujarat', '24'], ['Haryana', '06'], ['Himachal Pradesh', '02'],
  ['Jammu and Kashmir', '01'], ['Jharkhand', '20'], ['Karnataka', '29'], ['Kerala', '32'], ['Ladakh', '38'],
  ['Lakshadweep', '31'], ['Madhya Pradesh', '23'], ['Maharashtra', '27'], ['Manipur', '14'], ['Meghalaya', '17'],
  ['Mizoram', '15'], ['Nagaland', '13'], ['Odisha', '21'], ['Puducherry', '34'], ['Punjab', '03'],
  ['Rajasthan', '08'], ['Sikkim', '11'], ['Tamil Nadu', '33'], ['Telangana', '36'], ['Tripura', '16'],
  ['Uttar Pradesh', '09'], ['Uttarakhand', '05'], ['West Bengal', '19'],
].map(([name, code]) => ({ name, code }));

export const stateByCode = (code) => STATES.find((s) => s.code === code);

/** GSTIN format check: 2-digit state code + PAN + entity + Z + checksum */
export const isValidGstin = (g) => !g || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g.toUpperCase());
