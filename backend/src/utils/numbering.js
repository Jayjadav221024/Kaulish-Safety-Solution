import { Counter } from '../models/index.js';

/** Indian financial year label, e.g. a date in Dec 2026 -> "26-27" */
export function financialYear(date = new Date()) {
  const d = new Date(date);
  const startYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${String(startYear).slice(-2)}-${String(startYear + 1).slice(-2)}`;
}

function format(prefix, fy, seq) {
  return `${prefix}/${fy}/${String(seq).padStart(3, '0')}`;
}

function prefixFor(type, company) {
  return (type === 'quotation' ? company?.quotationPrefix || 'QT' : company?.invoicePrefix || 'INV').trim();
}

/** Look at the next number without consuming it (for the form preview). */
export async function peekNextNumber(type, date, company) {
  const fy = financialYear(date);
  const counter = await Counter.findOne({ key: `${type}:${fy}` });
  return format(prefixFor(type, company), fy, (counter?.seq || 0) + 1);
}

/** Atomically reserve the next number. */
export async function reserveNextNumber(type, date, company) {
  const fy = financialYear(date);
  const counter = await Counter.findOneAndUpdate(
    { key: `${type}:${fy}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return format(prefixFor(type, company), fy, counter.seq);
}
