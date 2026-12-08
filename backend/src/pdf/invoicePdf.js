import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { amountInWords } from '../utils/numberToWords.js';
import { hsnSummary, r2 } from '../utils/calc.js';

/* ------------------------------------------------------------------ */
/* Fonts (Inter, SIL OFL) - falls back to Helvetica         */
/* ------------------------------------------------------------------ */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(__dirname, '../assets/fonts');
const FONT_FILES = {
  R: 'Inter_400Regular.ttf',
  S: 'Inter_500Medium.ttf',
  M: 'Inter_600SemiBold.ttf',
  B: 'Inter_700Bold.ttf',
  X: 'Inter_700Bold.ttf',
};
const HAS_FONTS = Object.values(FONT_FILES).every((f) => fs.existsSync(path.join(FONT_DIR, f)));
const FONT = HAS_FONTS
  ? { r: 'R', s: 'S', m: 'M', b: 'B', x: 'X' }
  : { r: 'Helvetica', s: 'Helvetica', m: 'Helvetica-Bold', b: 'Helvetica-Bold', x: 'Helvetica-Bold' };
const RS = HAS_FONTS ? '₹' : 'Rs.';

/* ------------------------------------------------------------------ */
/* Palette: white page, ink text, one quiet accent from the theme      */
/* ------------------------------------------------------------------ */
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));

function palette(theme) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(theme || '') ? theme : '#166534';
  return {
    accent,
    accentSoft: mix(accent, '#FFFFFF', 0.92),
    ink: '#0F172A',
    text: '#1E293B',
    muted: '#64748B',
    faint: '#94A3B8',
    rule: '#E2E8F0',
    hair: '#EEF2F6',
    danger: '#B42318',
    success: '#15803D',
  };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */
const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => `${Number(n) < 0 ? '- ' : ''}${RS} ${fmt(Math.abs(Number(n) || 0))}`;
const fmtQty = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '-';
const joinAddress = (a = {}) =>
  [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.pincode].filter(Boolean).join(', ');

/* ================================================================== */
export async function buildInvoicePdf(inv, company) {
  const co = company?.toObject ? company.toObject() : company || {};
  const C = palette(co.pdfTheme);
  const isQuote = inv.type === 'quotation';
  const docTitle = isQuote ? 'Quotation' : 'Tax Invoice';
  const balance = r2((inv.grandTotal || 0) - (inv.amountPaid || 0));
  const isPaid = !isQuote && inv.grandTotal > 0 && balance <= 0;

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 40, bottom: 0, left: 44, right: 44 },
    bufferPages: true,
    info: { Title: `${docTitle} ${inv.number}`, Author: co.name || '', Creator: 'Kualish Billing' },
  });
  if (HAS_FONTS) Object.entries(FONT_FILES).forEach(([k, f]) => doc.registerFont(k, path.join(FONT_DIR, f)));

  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const finished = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const PW = doc.page.width;
  const M = 44;
  const W = PW - M * 2;
  const PAGE_BOTTOM = doc.page.height - 50; // footer rule sits at height - 44

  /* ---------------- drawing helpers ---------------- */
  const text = (str, x, y, o = {}) => {
    const { size = 9, font = 'r', color = C.text, ...rest } = o;
    doc.font(FONT[font]).fontSize(size).fillColor(color).text(String(str ?? ''), x, y, rest);
  };
  const height = (str, width, size = 9, font = 'r', extra = {}) =>
    doc.font(FONT[font]).fontSize(size).heightOfString(String(str ?? ''), { width, ...extra });
  const widthOf = (str, size = 9, font = 'r') => doc.font(FONT[font]).fontSize(size).widthOfString(String(str ?? ''));
  const fit = (str, maxW, size, font = 'r') => {
    let t = String(str ?? '');
    if (widthOf(t, size, font) <= maxW) return t;
    while (t.length > 1 && widthOf(t + '…', size, font) > maxW) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  };
  const hline = (x1, x2, y, color = C.rule, w = 0.6) =>
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(w).strokeColor(color).stroke();
  /** small, quiet section label */
  const label = (str, x, y, o = {}) =>
    text(str.toUpperCase(), x, y, { size: 6.6, font: 's', color: C.faint, characterSpacing: 1.1, lineBreak: false, ...o });

  let y = 0;
  const newPage = () => {
    doc.addPage();
    y = 40;
    text(co.name || '', M, y, { size: 8, font: 'm', color: C.ink, lineBreak: false });
    text(`${docTitle} ${inv.number} · continued`, M, y, { size: 8, color: C.muted, width: W, align: 'right', lineBreak: false });
    y += 26;
  };
  const ensureSpace = (h) => {
    if (y + h > PAGE_BOTTOM) newPage();
  };

  /* ================================================================ */
  /* 1. Header: company (left) · document title + meta (right)         */
  /* ================================================================ */
  y = 40;
  const rightW = 190;
  const rightX = M + W - rightW;
  let leftX = M;

  // logo, if uploaded — no tile, no frame
  if (co.logo) {
    try {
      doc.image(Buffer.from(co.logo.split(',')[1], 'base64'), M, y, { fit: [46, 46], align: 'left', valign: 'top' });
      leftX = M + 58;
    } catch {
      leftX = M;
    }
  }
  const leftW = rightX - leftX - 20;

  let ty = y - 2;
  text(co.name || '', leftX, ty, { size: 14, font: 'b', color: C.ink, width: leftW });
  ty += height(co.name || '', leftW, 14, 'b') + 1;
  if (co.tagline) {
    text(co.tagline, leftX, ty, { size: 7.8, color: C.muted, width: leftW });
    ty += 12;
  }
  ty += 6;
  const phones = [co.phone, co.altPhone].filter(Boolean).join(' / ');
  const contact = [
    joinAddress(co.address),
    [phones, co.email].filter(Boolean).join('  ·  '),
    [co.gstin && `GSTIN ${co.gstin}`, co.pan && `PAN ${co.pan}`].filter(Boolean).join('  ·  '),
  ].filter(Boolean);
  for (const l of contact) {
    text(l, leftX, ty, { size: 7.6, color: C.muted, width: leftW, lineGap: 1 });
    ty += height(l, leftW, 7.6, 'r', { lineGap: 1 }) + 2;
  }

  // title + meta
  let ry = y - 2;
  text(docTitle, rightX, ry, { size: 18, font: 'm', color: C.ink, width: rightW, align: 'right', lineBreak: false });
  ry += 24;
  text(isQuote ? 'Estimate for your approval' : 'Original for recipient', rightX, ry, { size: 7.4, color: C.faint, width: rightW, align: 'right', lineBreak: false });
  ry += 18;
  const posStr = inv.placeOfSupply?.state ? `${inv.placeOfSupply.state}${inv.placeOfSupply.code ? ` (${inv.placeOfSupply.code})` : ''}` : '-';
  const meta = [
    [isQuote ? 'Quotation no.' : 'Invoice no.', inv.number],
    [isQuote ? 'Date' : 'Invoice date', fmtDate(inv.date)],
    [isQuote ? 'Valid till' : 'Due date', fmtDate(inv.dueDate)],
    ['Place of supply', posStr],
  ];
  for (const [k, v] of meta) {
    text(k, rightX, ry, { size: 7.8, color: C.muted, lineBreak: false });
    text(fit(v, rightW - 80, 7.8, 'm'), rightX, ry, { size: 7.8, font: 'm', color: C.ink, width: rightW, align: 'right', lineBreak: false });
    ry += 13;
  }

  y = Math.max(ty, ry) + 16;
  hline(M, M + W, y, C.rule, 0.8);
  y += 18;

  /* ================================================================ */
  /* 2. Bill to · Ship to · Amount                                     */
  /* ================================================================ */
  const shipParty = inv.shipSameAsBill ? inv.billTo : inv.shipTo;
  const amtW = 150;
  const pW = (W - amtW - 24) / 2;
  const partyBlock = (title, p = {}, x, draw) => {
    let py = y;
    if (draw) label(title, x, py);
    py += 13;
    if (draw) text(p.name || '-', x, py, { size: 9.6, font: 'm', color: C.ink, width: pW - 10 });
    py += height(p.name || '-', pW - 10, 9.6, 'm') + 3;
    const a = joinAddress(p.address);
    if (a) {
      if (draw) text(a, x, py, { size: 7.8, color: C.muted, width: pW - 10, lineGap: 1 });
      py += height(a, pW - 10, 7.8, 'r', { lineGap: 1 }) + 3;
    }
    for (const [k, v] of [['Mobile', p.phone], ['GSTIN', p.gstin]]) {
      if (!v) continue;
      if (draw) {
        text(`${k} `, x, py, { size: 7.8, color: C.faint, lineBreak: false });
        text(v, x + widthOf(`${k} `, 7.8), py, { size: 7.8, font: 's', color: C.text, lineBreak: false });
      }
      py += 12;
    }
    return py - y;
  };
  const pH = Math.max(partyBlock('', inv.billTo, M, false), partyBlock('', shipParty, M, false), 52);
  partyBlock('Bill to', inv.billTo, M, true);
  partyBlock('Ship to', shipParty, M + pW + 12, true);

  // amount summary (right) — the one place the accent colour speaks up
  const ax = M + W - amtW;
  label(isQuote ? 'Quoted amount' : isPaid ? 'Amount paid' : 'Amount due', ax, y, { width: amtW, align: 'right' });
  text(money(isQuote || isPaid ? inv.grandTotal : balance), ax - 20, y + 13, { size: 16, font: 'b', color: C.ink, width: amtW + 20, align: 'right', lineBreak: false });
  if (!isQuote) {
    const st = isPaid ? 'Paid in full' : `Due ${fmtDate(inv.dueDate)}`;
    text(st, ax, y + 35, { size: 7.6, font: 's', color: isPaid ? C.success : C.muted, width: amtW, align: 'right', lineBreak: false });
  }
  if (isPaid) {
    const sw = 84;
    const sh = 28;
    const sx = ax + amtW - sw;
    const sy = y + 50;
    doc.save();
    doc.rotate(-8, { origin: [sx + sw / 2, sy + sh / 2] });
    doc.opacity(0.55);
    doc.roundedRect(sx, sy, sw, sh, 4).lineWidth(1.2).strokeColor(C.success).stroke();
    text('PAID', sx, sy + 7.5, { size: 13, font: 'b', color: C.success, width: sw, align: 'center', characterSpacing: 4, lineBreak: false });
    doc.restore();
  }
  y += Math.max(pH, isPaid ? 82 : 52) + 18;

  /* ================================================================ */
  /* 3. Items table — hairlines only                                   */
  /* ================================================================ */
  const items = inv.items || [];
  const hasDisc = items.some((i) => Number(i.discount) > 0);
  const cols = [
    { key: 'sn', label: '#', w: 22, align: 'left' },
    { key: 'item', label: 'Item', w: 0, align: 'left' },
    { key: 'hsn', label: 'HSN', w: 54, align: 'left' },
    { key: 'qty', label: 'Qty', w: 52, align: 'right' },
    { key: 'rate', label: 'Rate', w: 58, align: 'right' },
    hasDisc && { key: 'disc', label: 'Disc', w: 36, align: 'right' },
    { key: 'tax', label: 'GST', w: 60, align: 'right' },
    { key: 'amt', label: 'Amount', w: 72, align: 'right' },
  ].filter(Boolean);
  cols.find((c) => c.key === 'item').w = W - cols.reduce((s, c) => s + c.w, 0);
  let cx = M;
  for (const c of cols) {
    c.x = cx;
    cx += c.w;
  }
  const PAD = 5;
  const col = (k) => cols.find((c) => c.key === k);
  const cell = (c, str, cy, o = {}) => {
    const first = c === cols[0];
    const last = c === cols[cols.length - 1];
    const x = first ? c.x : c.x + PAD;
    const w = c.w - (first ? PAD : last ? PAD : PAD * 2);
    text(str, x, cy, { width: last ? c.w - PAD : w, align: c.align, size: 8.4, ...o });
  };

  const tableHeader = () => {
    hline(M, M + W, y, C.ink, 0.8);
    y += 8;
    for (const c of cols) cell(c, c.label.toUpperCase(), y, { font: 's', color: C.muted, size: 6.6, characterSpacing: 1, lineBreak: false });
    y += 15;
    hline(M, M + W, y, C.rule, 0.6);
  };
  ensureSpace(24 + 40);
  tableHeader();

  const iw = col('item').w - PAD * 2;
  items.forEach((it, idx) => {
    const sub = [it.description, it.itemCode ? `Code ${it.itemCode}` : ''].filter(Boolean).join('  ·  ');
    const nameH = height(it.name, iw, 8.6, 'm');
    const subH = sub ? height(sub, iw, 7.3) + 2 : 0;
    const rowH = Math.max(nameH + subH, 20) + 12;
    if (y + rowH > PAGE_BOTTOM) {
      newPage();
      tableHeader();
    }
    const cy = y + 8;
    cell(col('sn'), String(idx + 1), cy, { color: C.faint });
    cell(col('item'), it.name, cy, { size: 8.6, font: 'm', color: C.ink });
    if (sub) cell(col('item'), sub, cy + nameH + 2, { size: 7.3, color: C.muted });
    cell(col('hsn'), it.hsn || '-', cy, { color: C.muted });
    cell(col('qty'), fmtQty(it.qty), cy);
    cell(col('qty'), it.unit || '', cy + 11.5, { size: 6.8, color: C.faint });
    cell(col('rate'), fmt(it.rate), cy);
    if (hasDisc) cell(col('disc'), it.discount ? `${fmtQty(it.discount)}%` : '-', cy, { color: C.muted });
    cell(col('tax'), fmt(it.taxAmount), cy);
    cell(col('tax'), `${fmtQty(it.gstRate)}%`, cy + 11.5, { size: 6.8, color: C.faint });
    cell(col('amt'), fmt(it.amount), cy, { font: 'm', color: C.ink });
    y += rowH;
    hline(M, M + W, y, C.hair, 0.6);
  });

  // subtotal row
  ensureSpace(28);
  const units = [...new Set(items.map((i) => i.unit))];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const lineTotal = r2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
  hline(M, M + W, y, C.rule, 0.8);
  const sry = y + 8;
  cell(col('item'), 'Subtotal', sry, { font: 'm', color: C.ink });
  if (units.length === 1) {
    const qc = col('qty');
    text(`${fmtQty(totalQty)} ${units[0] || ''}`.trim(), col('hsn').x, sry, { width: qc.x + qc.w - PAD - col('hsn').x, align: 'right', size: 8.4, font: 'm', color: C.ink, lineBreak: false });
  }
  cell(col('tax'), fmt(inv.taxTotal), sry, { font: 'm', color: C.ink });
  cell(col('amt'), fmt(lineTotal), sry, { font: 'm', color: C.ink });
  y += 24 + 18;

  /* ================================================================ */
  /* 4. Left: words, bank, UPI  |  Right: totals                        */
  /* ================================================================ */
  const LW = W * 0.52;
  const RW = W * 0.38;
  const RX = M + W - RW;

  const rates = [...new Set(items.map((i) => Number(i.gstRate)))];
  const single = rates.length === 1 ? rates[0] : null;
  const rows = [];
  if (inv.discountTotal > 0) {
    rows.push(['Gross amount', money(inv.grossTotal)]);
    rows.push(['Discount', money(-inv.discountTotal)]);
  }
  rows.push(['Taxable amount', money(inv.taxableTotal)]);
  if (inv.taxType === 'inter') rows.push([`IGST${single !== null ? ` ${fmtQty(single)}%` : ''}`, money(inv.igst)]);
  else {
    rows.push([`CGST${single !== null ? ` ${fmtQty(single / 2)}%` : ''}`, money(inv.cgst)]);
    rows.push([`SGST${single !== null ? ` ${fmtQty(single / 2)}%` : ''}`, money(inv.sgst)]);
  }
  if (inv.roundOff) rows.push(['Round off', money(inv.roundOff)]);

  const words = amountInWords(inv.grandTotal);
  const wordsH = height(words, LW, 8.2, 'r', { lineGap: 1 });
  const bank = co.bank || {};
  const bankRows = [
    ['Account name', bank.accountName],
    ['Account no.', bank.accountNumber],
    ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
  ].filter(([, v]) => v);
  const hasBank = bankRows.length > 0;
  const hasUpi = !!co.upiId;
  const QR = 70;
  const payH = hasBank || hasUpi ? Math.max(hasBank ? 14 + bankRows.length * 12.5 : 0, hasUpi ? QR + 16 : 0) : 0;
  const leftH = 14 + wordsH + (payH ? 18 + payH : 0);
  const rightH = rows.length * 16 + 40 + (isQuote ? 0 : 34);
  ensureSpace(Math.max(leftH, rightH) + 10);

  const topY = y;
  // ---- left
  let ly = topY;
  label('Amount in words', M, ly);
  ly += 13;
  text(words, M, ly, { size: 8.2, font: 'r', color: C.text, width: LW, lineGap: 1 });
  ly += wordsH + 18;

  if (payH) {
    const infoW = hasUpi ? LW - QR - 18 : LW;
    let by = ly;
    if (hasBank) {
      label('Bank details', M, by);
      by += 14;
      for (const [l, v] of bankRows) {
        text(l, M, by, { size: 7.6, color: C.muted, lineBreak: false });
        text(fit(v, infoW - 72, 7.6, 's'), M + 72, by, { size: 7.6, font: 's', color: C.ink, lineBreak: false });
        by += 12.5;
      }
    }
    if (hasUpi) {
      let upi = `upi://pay?pa=${encodeURIComponent(co.upiId)}&pn=${encodeURIComponent(co.name || '')}&cu=INR`;
      if (!isQuote && balance > 0) upi += `&am=${balance.toFixed(2)}&tn=${encodeURIComponent(inv.number)}`;
      const qr = await QRCode.toBuffer(upi, { margin: 0, width: 260, color: { dark: '#0F172A', light: '#FFFFFF' } });
      const qx = M + LW - QR;
      doc.image(qr, qx, ly, { width: QR, height: QR });
      text(fit(co.upiId, QR + 30, 6.8), qx - 15, ly + QR + 5, { size: 6.8, color: C.muted, width: QR + 30, align: 'center', lineBreak: false });
      if (!hasBank) {
        label('Scan & pay with UPI', M, ly);
        text(co.upiId, M, ly + 14, { size: 9.5, font: 'm', color: C.ink, width: infoW });
        text('Google Pay · PhonePe · Paytm · BHIM', M, ly + 29, { size: 7.4, color: C.muted, width: infoW });
      }
    }
    ly += payH;
  }

  // ---- right: totals
  let ty2 = topY;
  for (const [l, v] of rows) {
    text(l, RX, ty2, { size: 8.4, color: C.muted, lineBreak: false });
    text(v, RX, ty2, { size: 8.4, color: C.text, width: RW, align: 'right', lineBreak: false });
    ty2 += 16;
  }
  ty2 += 2;
  hline(RX, RX + RW, ty2, C.ink, 0.8);
  ty2 += 10;
  text(isQuote ? 'Total' : 'Grand total', RX, ty2 + 2, { size: 9.4, font: 'm', color: C.ink, lineBreak: false });
  text(money(inv.grandTotal), RX, ty2, { size: 13, font: 'b', color: C.ink, width: RW, align: 'right', lineBreak: false });
  ty2 += 22;
  doc.rect(RX + RW - 36, ty2, 36, 1.6).fill(C.accent); // the only splash of colour
  ty2 += 12;

  if (!isQuote) {
    text('Received', RX, ty2, { size: 8.4, color: C.muted, lineBreak: false });
    text(money(inv.amountPaid), RX, ty2, { size: 8.4, color: C.text, width: RW, align: 'right', lineBreak: false });
    ty2 += 16;
    const balColor = balance > 0 ? C.danger : C.success;
    text('Balance due', RX, ty2, { size: 8.8, font: 'm', color: balColor, lineBreak: false });
    text(money(Math.max(balance, 0)), RX, ty2, { size: 8.8, font: 'b', color: balColor, width: RW, align: 'right', lineBreak: false });
    ty2 += 18;
  }

  y = Math.max(ly, ty2) + 10;

  /* ================================================================ */
  /* 5. HSN summary (optional)                                         */
  /* ================================================================ */
  if (!isQuote && co.showHsnSummary && inv.taxTotal > 0) {
    const summary = hsnSummary(items);
    const intra = inv.taxType !== 'inter';
    const hdr = intra
      ? ['HSN/SAC', 'Taxable value', 'CGST rate', 'CGST amt', 'SGST rate', 'SGST amt', 'Total tax']
      : ['HSN/SAC', 'Taxable value', 'IGST rate', 'IGST amt', 'Total tax'];
    const weights = intra ? [1.2, 1.3, 0.8, 1.1, 0.8, 1.1, 1.1] : [1.4, 1.5, 1, 1.4, 1.4];
    const tot = weights.reduce((a, b) => a + b, 0);
    let hx = M;
    const hcols = weights.map((w) => {
      const c = { x: hx, w: (w / tot) * W };
      hx += c.w;
      return c;
    });
    const hrow = (vals, hy, o = {}) =>
      vals.forEach((v, i) =>
        text(v, hcols[i].x + (i === 0 ? 0 : 4), hy, { width: hcols[i].w - (i === 0 ? 4 : i === vals.length - 1 ? 4 : 8), align: i === 0 ? 'left' : 'right', size: 7.4, lineBreak: false, ...o })
      );
    ensureSpace(34 + (summary.length + 1) * 15 + 14);
    label('Tax summary', M, y);
    y += 12;
    hline(M, M + W, y, C.rule, 0.6);
    y += 6;
    hrow(hdr.map((h) => h.toUpperCase()), y, { font: 's', color: C.muted, size: 6.4, characterSpacing: 0.6 });
    y += 13;
    hline(M, M + W, y, C.hair);
    for (const s of summary) {
      const half = r2(s.taxAmount / 2);
      hrow(
        intra
          ? [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate / 2)}%`, fmt(half), `${fmtQty(s.gstRate / 2)}%`, fmt(r2(s.taxAmount - half)), fmt(s.taxAmount)]
          : [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate)}%`, fmt(s.taxAmount), fmt(s.taxAmount)],
        y + 4.5
      );
      y += 15;
      hline(M, M + W, y, C.hair);
    }
    hrow(
      intra
        ? ['Total', fmt(inv.taxableTotal), '', fmt(inv.cgst), '', fmt(inv.sgst), fmt(inv.taxTotal)]
        : ['Total', fmt(inv.taxableTotal), '', fmt(inv.igst), fmt(inv.taxTotal)],
      y + 4.5,
      { font: 'm', color: C.ink }
    );
    y += 15 + 12;
  }

  /* ================================================================ */
  /* 6. Notes, terms & signature                                       */
  /* ================================================================ */
  const TW = W * 0.56;
  const blocks = [];
  if (inv.notes) blocks.push(['Notes', inv.notes]);
  if (inv.terms) blocks.push(['Terms & conditions', inv.terms]);
  const blocksH = blocks.reduce((s, [, b]) => s + 14 + height(b, TW, 7.5, 'r', { lineGap: 1.6 }) + 12, 0);
  ensureSpace(16 + Math.max(blocksH - 12, 86));

  if (y > 80) {
    hline(M, M + W, y, C.hair);
    y += 16;
  }
  const startY = y;
  for (const [title, body] of blocks) {
    label(title, M, y);
    y += 13;
    text(body, M, y, { size: 7.5, width: TW, color: C.muted, lineGap: 1.6 });
    y += height(body, TW, 7.5, 'r', { lineGap: 1.6 }) + 12;
  }
  const sigW = 170;
  const sx = M + W - sigW;
  text(`For ${co.name || ''}`, sx, startY, { size: 7.8, font: 'm', color: C.ink, width: sigW, align: 'right' });
  hline(sx + 30, sx + sigW, startY + 58, C.faint, 0.5);
  text(co.signatoryName || 'Authorised signatory', sx, startY + 63, { size: 7.6, font: 'm', color: C.text, width: sigW, align: 'right' });
  if (co.signatoryName) text('Authorised signatory', sx, startY + 74, { size: 6.8, color: C.faint, width: sigW, align: 'right' });
  y = Math.max(y, startY + 86);

  /* ================================================================ */
  /* 7. Footer on every page                                           */
  /* ================================================================ */
  const range = doc.bufferedPageRange();
  const footerContact = [co.phone && `+91 ${co.phone}`, co.email].filter(Boolean).join('  ·  ');
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = doc.page.height - 34;
    hline(M, M + W, fy - 10, C.hair, 0.6);
    text('Thank you for your business.', M, fy, { size: 7.4, font: 'm', color: C.text, lineBreak: false });
    text(footerContact, M, fy, { size: 7, color: C.faint, width: W, align: 'center', lineBreak: false });
    text(`${i - range.start + 1} / ${range.count}`, M, fy, { size: 7, color: C.faint, width: W, align: 'right', lineBreak: false });
    text('Computer-generated document', M, fy + 11, { size: 6.2, color: C.faint, width: W, align: 'center', lineBreak: false });
  }

  doc.end();
  return finished;
}
