/**
 * Money maths for invoices. Kept in sync with frontend/src/utils/calc.js
 */
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function computeLine(item) {
  const qty = Number(item.qty) || 0;
  const rate = Number(item.rate) || 0;
  const discount = Math.min(Math.max(Number(item.discount) || 0, 0), 100);
  const gstRate = Number(item.gstRate) || 0;

  const grossAmount = r2(qty * rate);
  const discountAmount = r2((grossAmount * discount) / 100);
  const taxableValue = r2(grossAmount - discountAmount);
  const taxAmount = r2((taxableValue * gstRate) / 100);
  const amount = r2(taxableValue + taxAmount);

  return { ...item, qty, rate, discount, gstRate, grossAmount, discountAmount, taxableValue, taxAmount, amount };
}

export function computeTotals(items = [], { intra = true, roundOff = true } = {}) {
  const lines = items.map(computeLine);

  const grossTotal = r2(lines.reduce((s, l) => s + l.grossAmount, 0));
  const discountTotal = r2(lines.reduce((s, l) => s + l.discountAmount, 0));
  const taxableTotal = r2(lines.reduce((s, l) => s + l.taxableValue, 0));
  const taxTotal = r2(lines.reduce((s, l) => s + l.taxAmount, 0));

  const cgst = intra ? r2(taxTotal / 2) : 0;
  const sgst = intra ? r2(taxTotal - cgst) : 0;
  const igst = intra ? 0 : taxTotal;

  const exact = r2(taxableTotal + taxTotal);
  const grandTotal = roundOff ? Math.round(exact) : exact;
  const roundOffAmt = r2(grandTotal - exact);

  return {
    items: lines,
    grossTotal,
    discountTotal,
    taxableTotal,
    taxTotal,
    cgst,
    sgst,
    igst,
    roundOff: roundOffAmt,
    grandTotal: r2(grandTotal),
  };
}

/** Group taxable value & tax by HSN + rate (for the GST summary table). */
export function hsnSummary(items = []) {
  const map = new Map();
  for (const it of items) {
    const key = `${it.hsn || '-'}|${it.gstRate}`;
    const row = map.get(key) || { hsn: it.hsn || '-', gstRate: it.gstRate, taxableValue: 0, taxAmount: 0 };
    row.taxableValue = r2(row.taxableValue + (it.taxableValue || 0));
    row.taxAmount = r2(row.taxAmount + (it.taxAmount || 0));
    map.set(key, row);
  }
  return [...map.values()];
}
