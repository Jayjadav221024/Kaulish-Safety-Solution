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
/* Palette: white page, ink text, accents derived from the theme       */
/* ------------------------------------------------------------------ */
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));

function palette(theme) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(theme || '') ? theme : '#166534';
  return {
    accent,
    deep: mix(accent, '#000000', 0.25),
    tint: mix(accent, '#FFFFFF', 0.9), // meta band, subtotal
    wash: mix(accent, '#FFFFFF', 0.955), // zebra rows
    edge: mix(accent, '#FFFFFF', 0.75), // borders on tinted areas
    onAccent: mix(accent, '#FFFFFF', 0.78), // secondary text on accent fills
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
const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'CO';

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
    margins: { top: 40, bottom: 0, left: 40, right: 40 },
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
  const PH = doc.page.height;
  const M = 40;
  const W = PW - M * 2;
  const PAGE_BOTTOM = PH - 54; // footer starts below this

  /* ---------------- drawing helpers ---------------- */
  const text = (str, x, y, o = {}) => {
    const { size = 9, font = 'r', color = C.text, ...rest } = o;
    doc.font(FONT[font]).fontSize(size).fillColor(color).text(String(str ?? ''), x, y, rest);
  };
  const height = (str, width, size = 9, font = 'r', extra = {}) =>
    doc.font(FONT[font]).fontSize(size).heightOfString(String(str ?? ''), { width, ...extra });
  const widthOf = (str, size = 9, font = 'r', extra = {}) => doc.font(FONT[font]).fontSize(size).widthOfString(String(str ?? ''), extra);
  const fit = (str, maxW, size, font = 'r') => {
    let t = String(str ?? '');
    if (widthOf(t, size, font) <= maxW) return t;
    while (t.length > 1 && widthOf(t + '…', size, font) > maxW) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  };
  const hline = (x1, x2, y, color = C.rule, w = 0.6) =>
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(w).strokeColor(color).stroke();
  const box = (x, y, w, h, { r = 7, fill, stroke, lw = 0.7 } = {}) => {
    doc.roundedRect(x, y, w, h, r);
    if (fill && stroke) doc.lineWidth(lw).fillAndStroke(fill, stroke);
    else if (fill) doc.fill(fill);
    else doc.lineWidth(lw).strokeColor(stroke || C.rule).stroke();
  };
  /** small caps section label */
  const label = (str, x, y, o = {}) =>
    text(str.toUpperCase(), x, y, { size: 6.4, font: 'm', color: C.muted, characterSpacing: 1, lineBreak: false, ...o });
  /** label with a short accent tick in front */
  const tagLabel = (str, x, y) => {
    doc.roundedRect(x, y + 0.5, 2.2, 7, 1).fill(C.accent);
    label(str, x + 7, y, { color: C.accent });
  };
  const pageChrome = () => {
    doc.rect(0, 0, PW, 5).fill(C.accent);
  };

  let y = 0;
  const newPage = () => {
    doc.addPage();
    pageChrome();
    y = 30;
    text(co.name || '', M, y, { size: 8.5, font: 'b', color: C.ink, lineBreak: false });
    text(`${docTitle} ${inv.number}  ·  continued`, M, y, { size: 8, color: C.muted, width: W, align: 'right', lineBreak: false });
    y += 24;
  };
  const ensureSpace = (h) => {
    if (y + h > PAGE_BOTTOM) newPage();
  };

  pageChrome();

  /* ================================================================ */
  /* 1. Header: brand (left) · title (right)                           */
  /* ================================================================ */
  y = 32;
  const rightW = 172;
  const rightX = M + W - rightW;
  const LOGO = 50;
  let drewLogo = false;
  if (co.logo) {
    try {
      doc.image(Buffer.from(co.logo.split(',')[1], 'base64'), M, y, { fit: [LOGO, LOGO], align: 'center', valign: 'center' });
      drewLogo = true;
    } catch {
      /* fall through to monogram */
    }
  }
  if (!drewLogo) {
    box(M, y, LOGO, LOGO, { r: 10, fill: C.accent });
    text(initials(co.name), M, y + 16.5, { size: 15, font: 'b', color: '#FFFFFF', width: LOGO, align: 'center', lineBreak: false });
  }
  const leftX = M + LOGO + 14;
  const leftW = rightX - leftX - 16;

  let ty = y - 1;
  text(co.name || '', leftX, ty, { size: 15, font: 'b', color: C.ink, width: leftW });
  ty += height(co.name || '', leftW, 15, 'b') + 1;
  if (co.tagline) {
    text(co.tagline, leftX, ty, { size: 7.8, font: 's', color: C.accent, width: leftW, characterSpacing: 0.3 });
    ty += 13;
  }
  ty += 4;
  const phones = [co.phone, co.altPhone].filter(Boolean).join(' / ');
  const contact = [
    joinAddress(co.address),
    [phones && `Ph: ${phones}`, co.email].filter(Boolean).join('   ·   '),
    [co.gstin && `GSTIN: ${co.gstin}`, co.pan && `PAN: ${co.pan}`].filter(Boolean).join('   ·   '),
  ].filter(Boolean);
  for (const l of contact) {
    text(l, leftX, ty, { size: 7.4, color: C.muted, width: leftW, lineGap: 1 });
    ty += height(l, leftW, 7.4, 'r', { lineGap: 1 }) + 2.5;
  }

  // title block
  let ry = y - 2;
  text(docTitle.toUpperCase(), rightX, ry, { size: 21, font: 'b', color: C.accent, width: rightW, align: 'right', characterSpacing: 1, lineBreak: false });
  ry += 27;
  text(isQuote ? 'ESTIMATE FOR YOUR APPROVAL' : 'ORIGINAL FOR RECIPIENT', rightX, ry, { size: 6.4, font: 's', color: C.faint, width: rightW, align: 'right', characterSpacing: 1.2, lineBreak: false });
  ry += 14;
  const numStr = `No. ${inv.number}`;
  const pillW = widthOf(numStr, 8.6, 'b') + 22;
  box(rightX + rightW - pillW, ry, pillW, 20, { r: 10, fill: C.tint });
  text(numStr, rightX + rightW - pillW, ry + 5.6, { size: 8.6, font: 'b', color: C.deep, width: pillW, align: 'center', lineBreak: false });
  ry += 20;

  y = Math.max(ty, ry, y + LOGO) + 14;

  /* ================================================================ */
  /* 2. Details band + amount card                                     */
  /* ================================================================ */
  const BAND_H = 44;
  const cardW = 158;
  const bandW = W - cardW - 10;
  const posStr = inv.placeOfSupply?.state ? `${inv.placeOfSupply.state}${inv.placeOfSupply.code ? ` (${inv.placeOfSupply.code})` : ''}` : '-';
  const meta = [
    [isQuote ? 'Quotation date' : 'Invoice date', fmtDate(inv.date)],
    [isQuote ? 'Valid till' : 'Due date', fmtDate(inv.dueDate)],
    ['Place of supply', posStr],
  ];
  box(M, y, bandW, BAND_H, { r: 8, fill: C.tint });
  const mw = bandW / meta.length;
  meta.forEach(([k, v], i) => {
    const mx = M + i * mw;
    if (i > 0) doc.moveTo(mx, y + 10).lineTo(mx, y + BAND_H - 10).lineWidth(0.6).strokeColor(C.edge).stroke();
    label(k, mx + 14, y + 11, { color: C.muted });
    text(fit(v, mw - 24, 9.4, 'm'), mx + 14, y + 23, { size: 9.4, font: 'm', color: C.ink, lineBreak: false });
  });
  const cx0 = M + W - cardW;
  box(cx0, y, cardW, BAND_H, { r: 8, fill: C.accent });
  label(isQuote ? 'Quoted amount' : isPaid ? 'Amount paid' : 'Amount due', cx0 + 14, y + 11, { color: C.onAccent });
  text(fit(money(isQuote || isPaid ? inv.grandTotal : balance), cardW - 28, 13.5, 'b'), cx0 + 14, y + 22, { size: 13.5, font: 'b', color: '#FFFFFF', lineBreak: false });
  y += BAND_H + 10;

  /* ================================================================ */
  /* 3. Bill to · Ship to                                              */
  /* ================================================================ */
  const shipParty = inv.shipSameAsBill ? inv.billTo : inv.shipTo;
  const pW = (W - 10) / 2;
  const PADC = 13;
  const partyBlock = (title, p = {}, x, draw) => {
    const iw = pW - PADC * 2;
    let py = y + 11;
    if (draw) tagLabel(title, x + PADC, py);
    py += 14;
    if (draw) text(p.name || '-', x + PADC, py, { size: 10, font: 'b', color: C.ink, width: iw });
    py += height(p.name || '-', iw, 10, 'b') + 3;
    const a = joinAddress(p.address);
    if (a) {
      if (draw) text(a, x + PADC, py, { size: 7.7, color: C.muted, width: iw, lineGap: 1 });
      py += height(a, iw, 7.7, 'r', { lineGap: 1 }) + 4;
    }
    for (const [k, v] of [['Mobile', p.phone], ['GSTIN', p.gstin]]) {
      if (!v) continue;
      if (draw) {
        text(`${k}: `, x + PADC, py, { size: 7.7, color: C.faint, lineBreak: false });
        text(v, x + PADC + widthOf(`${k}: `, 7.7), py, { size: 7.7, font: 's', color: C.text, lineBreak: false });
      }
      py += 12;
    }
    return py - y + 8;
  };
  const pH = Math.max(partyBlock('', inv.billTo, M, false), partyBlock('', shipParty, M, false), 66);
  box(M, y, pW, pH, { r: 8, stroke: C.rule });
  box(M + pW + 10, y, pW, pH, { r: 8, stroke: C.rule });
  partyBlock('Bill to', inv.billTo, M, true);
  partyBlock('Ship to', shipParty, M + pW + 10, true);

  if (isPaid) {
    const sw = 80;
    const sh = 28;
    const sx = M + W - sw - 12;
    const sy = y + 9;
    doc.save();
    doc.rotate(-10, { origin: [sx + sw / 2, sy + sh / 2] });
    doc.opacity(0.6);
    doc.roundedRect(sx, sy, sw, sh, 6).lineWidth(1.6).strokeColor(C.success).stroke();
    doc.roundedRect(sx + 3, sy + 3, sw - 6, sh - 6, 4).lineWidth(0.6).strokeColor(C.success).stroke();
    text('PAID', sx, sy + 7.5, { size: 12.5, font: 'b', color: C.success, width: sw, align: 'center', characterSpacing: 5, lineBreak: false });
    doc.restore();
  }
  y += pH + 14;

  /* ================================================================ */
  /* 4. Items table                                                    */
  /* ================================================================ */
  const items = inv.items || [];
  const hasDisc = items.some((i) => Number(i.discount) > 0);
  const cols = [
    { key: 'sn', label: '#', w: 26, align: 'center' },
    { key: 'item', label: 'Item & description', w: 0, align: 'left' },
    { key: 'hsn', label: 'HSN', w: 54, align: 'left' },
    { key: 'qty', label: 'Qty', w: 50, align: 'right' },
    { key: 'rate', label: 'Rate', w: 56, align: 'right' },
    hasDisc && { key: 'disc', label: 'Disc', w: 36, align: 'right' },
    { key: 'tax', label: 'GST', w: 60, align: 'right' },
    { key: 'amt', label: 'Amount', w: 76, align: 'right' },
  ].filter(Boolean);
  cols.find((c) => c.key === 'item').w = W - cols.reduce((s, c) => s + c.w, 0);
  let cx = M;
  for (const c of cols) {
    c.x = cx;
    cx += c.w;
  }
  const PAD = 6;
  const col = (k) => cols.find((c) => c.key === k);
  const cell = (c, str, cy, o = {}) => {
    const last = c === cols[cols.length - 1];
    text(str, c.x + PAD, cy, { width: c.w - PAD * (last ? 2 : 2), align: c.align, size: 8.4, ...o });
  };

  const HEAD_H = 24;
  const tableHeader = () => {
    // rounded top corners, square bottom
    doc.roundedRect(M, y, W, HEAD_H, 7).fill(C.accent);
    doc.rect(M, y + HEAD_H - 8, W, 8).fill(C.accent);
    for (const c of cols) cell(c, c.label.toUpperCase(), y + 8.6, { font: 'm', color: '#FFFFFF', size: 6.6, characterSpacing: 0.9, lineBreak: false });
    y += HEAD_H;
  };
  ensureSpace(HEAD_H + 44);
  tableHeader();

  const iw = col('item').w - PAD * 2;
  items.forEach((it, idx) => {
    const sub = [it.description, it.itemCode ? `Code: ${it.itemCode}` : ''].filter(Boolean).join('  ·  ');
    const nameH = height(it.name, iw, 8.7, 'm');
    const subH = sub ? height(sub, iw, 7.2) + 2 : 0;
    const rowH = Math.max(nameH + subH, 21) + 11;
    if (y + rowH > PAGE_BOTTOM) {
      newPage();
      tableHeader();
    }
    if (idx % 2 === 1) doc.rect(M, y, W, rowH).fill(C.wash);
    const cy = y + 6.5;
    cell(col('sn'), String(idx + 1).padStart(2, '0'), cy, { color: C.faint, font: 's' });
    cell(col('item'), it.name, cy, { size: 8.7, font: 'm', color: C.ink });
    if (sub) cell(col('item'), sub, cy + nameH + 2, { size: 7.2, color: C.muted });
    cell(col('hsn'), it.hsn || '-', cy, { color: C.muted });
    cell(col('qty'), fmtQty(it.qty), cy, { font: 's', color: C.ink });
    cell(col('qty'), it.unit || '', cy + 11.5, { size: 6.6, color: C.faint });
    cell(col('rate'), fmt(it.rate), cy);
    if (hasDisc) cell(col('disc'), it.discount ? `${fmtQty(it.discount)}%` : '-', cy, { color: C.muted });
    cell(col('tax'), fmt(it.taxAmount), cy);
    cell(col('tax'), `@ ${fmtQty(it.gstRate)}%`, cy + 11.5, { size: 6.6, color: C.faint });
    cell(col('amt'), fmt(it.amount), cy, { font: 'b', color: C.ink });
    y += rowH;
    hline(M, M + W, y, C.hair, 0.6);
  });

  // subtotal row
  ensureSpace(28);
  const units = [...new Set(items.map((i) => i.unit))];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const lineTotal = r2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
  const SUB_H = 26;
  doc.rect(M, y, W, SUB_H).fill(C.tint);
  hline(M, M + W, y + SUB_H, C.edge, 0.8);
  const sry = y + 8.6;
  cell(col('item'), 'Subtotal', sry, { font: 'b', color: C.deep });
  if (units.length === 1) {
    const qc = col('qty');
    text(`${fmtQty(totalQty)} ${units[0] || ''}`.trim(), col('hsn').x, sry, { width: qc.x + qc.w - PAD - col('hsn').x, align: 'right', size: 8.4, font: 'b', color: C.deep, lineBreak: false });
  }
  cell(col('tax'), fmt(inv.taxTotal), sry, { font: 'b', color: C.deep });
  cell(col('amt'), fmt(lineTotal), sry, { font: 'b', color: C.deep });
  y += SUB_H + 14;

  /* ================================================================ */
  /* 5. Left: words + payment card  |  Right: totals                   */
  /* ================================================================ */
  const LW = W * 0.55;
  const RW = W * 0.4;
  const RX = M + W - RW;

  const rates = [...new Set(items.map((i) => Number(i.gstRate)))];
  const single = rates.length === 1 ? rates[0] : null;
  const rows = [];
  if (inv.discountTotal > 0) {
    rows.push(['Gross amount', money(inv.grossTotal)]);
    rows.push(['Discount', money(-inv.discountTotal)]);
  }
  rows.push(['Taxable amount', money(inv.taxableTotal)]);
  if (inv.taxType === 'inter') rows.push([`IGST${single !== null ? ` @ ${fmtQty(single)}%` : ''}`, money(inv.igst)]);
  else {
    rows.push([`CGST${single !== null ? ` @ ${fmtQty(single / 2)}%` : ''}`, money(inv.cgst)]);
    rows.push([`SGST${single !== null ? ` @ ${fmtQty(single / 2)}%` : ''}`, money(inv.sgst)]);
  }
  if (inv.roundOff) rows.push(['Round off', money(inv.roundOff)]);

  const words = amountInWords(inv.grandTotal);
  const WPAD = 12;
  const wordsH = height(words, LW - WPAD * 2, 8.4, 'm', { lineGap: 1 });
  const wordsBoxH = 12 + 13 + wordsH + 11;

  const bank = co.bank || {};
  const bankRows = [
    ['A/c name', bank.accountName],
    ['A/c no.', bank.accountNumber],
    ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
  ].filter(([, v]) => v);
  const hasBank = bankRows.length > 0;
  const hasUpi = !!co.upiId;
  const QR = 66;
  const payInner = Math.max(hasBank ? 14 + bankRows.length * 12.5 : 0, hasUpi ? QR + 14 : 0);
  const payH = hasBank || hasUpi ? payInner + 24 : 0;
  const leftH = wordsBoxH + (payH ? 10 + payH : 0);
  const rightH = rows.length * 17 + 46 + (isQuote ? 0 : 38);
  ensureSpace(Math.max(leftH, rightH) + 10);

  const topY = y;
  // ---- left: amount in words
  box(M, topY, LW, wordsBoxH, { r: 8, fill: C.wash, stroke: C.edge, lw: 0.6 });
  tagLabel('Amount in words', M + WPAD, topY + 12);
  text(words, M + WPAD, topY + 25, { size: 8.4, font: 'm', color: C.ink, width: LW - WPAD * 2, lineGap: 1 });
  let ly = topY + wordsBoxH + 10;

  // ---- left: payment card
  if (payH) {
    box(M, ly, LW, payH, { r: 8, stroke: C.rule });
    const px = M + WPAD;
    const py = ly + 12;
    const qrZone = hasUpi ? QR + 22 : 0;
    const infoW = LW - WPAD * 2 - qrZone;
    if (hasBank) {
      tagLabel('Bank details', px, py);
      let by = py + 15;
      for (const [l, v] of bankRows) {
        text(l, px, by, { size: 7.5, color: C.muted, lineBreak: false });
        text(fit(v, infoW - 56, 7.5, 'm'), px + 56, by, { size: 7.5, font: 'm', color: C.ink, lineBreak: false });
        by += 12.5;
      }
    }
    if (hasUpi) {
      let upi = `upi://pay?pa=${encodeURIComponent(co.upiId)}&pn=${encodeURIComponent(co.name || '')}&cu=INR`;
      if (!isQuote && balance > 0) upi += `&am=${balance.toFixed(2)}&tn=${encodeURIComponent(inv.number)}`;
      const qr = await QRCode.toBuffer(upi, { margin: 0, width: 260, color: { dark: '#0F172A', light: '#FFFFFF' } });
      const qx = M + LW - WPAD - QR;
      if (hasBank) doc.moveTo(qx - 12, ly + 10).lineTo(qx - 12, ly + payH - 10).lineWidth(0.6).strokeColor(C.hair).stroke();
      text('SCAN TO PAY', qx, py - 1, { size: 6.2, font: 'm', color: C.accent, width: QR, align: 'center', characterSpacing: 1, lineBreak: false });
      doc.image(qr, qx + 4, py + 10, { width: QR - 8, height: QR - 8 });
      text(fit(co.upiId, QR + 10, 6.6), qx - 5, py + QR + 5, { size: 6.6, color: C.muted, width: QR + 10, align: 'center', lineBreak: false });
      if (!hasBank) {
        tagLabel('Pay with UPI', px, py);
        text(co.upiId, px, py + 16, { size: 10, font: 'b', color: C.ink, width: infoW });
        text('Google Pay  ·  PhonePe  ·  Paytm  ·  BHIM', px, py + 32, { size: 7.4, color: C.muted, width: infoW });
        if (!isQuote && balance > 0) text(`Scan the code to pay ${money(balance)} instantly.`, px, py + 46, { size: 7.4, color: C.muted, width: infoW });
      }
    }
    ly += payH;
  }

  // ---- right: totals
  let ty2 = topY + 2;
  for (const [l, v] of rows) {
    text(l, RX, ty2, { size: 8.4, color: C.muted, lineBreak: false });
    text(v, RX, ty2, { size: 8.4, font: 's', color: C.text, width: RW, align: 'right', lineBreak: false });
    ty2 += 17;
  }
  ty2 += 2;
  const GT_H = 34;
  box(RX, ty2, RW, GT_H, { r: 8, fill: C.accent });
  text(isQuote ? 'Total' : 'Grand Total', RX + 14, ty2 + 12, { size: 9.4, font: 'm', color: C.onAccent, lineBreak: false });
  text(fit(money(inv.grandTotal), RW - 100, 14, 'b'), RX, ty2 + 9.5, { size: 14, font: 'b', color: '#FFFFFF', width: RW - 14, align: 'right', lineBreak: false });
  ty2 += GT_H + 10;

  if (!isQuote) {
    text('Received', RX + 2, ty2, { size: 8.4, color: C.muted, lineBreak: false });
    text(money(inv.amountPaid), RX, ty2, { size: 8.4, font: 's', color: C.success, width: RW - 2, align: 'right', lineBreak: false });
    ty2 += 16;
    const balColor = balance > 0 ? C.danger : C.success;
    text(balance > 0 ? 'Balance due' : 'Fully paid', RX + 2, ty2, { size: 9, font: 'b', color: balColor, lineBreak: false });
    text(money(Math.max(balance, 0)), RX, ty2, { size: 9, font: 'b', color: balColor, width: RW - 2, align: 'right', lineBreak: false });
    ty2 += 18;
  }

  y = Math.max(ly, ty2) + 12;

  /* ================================================================ */
  /* 6. HSN summary (optional)                                         */
  /* ================================================================ */
  if (!isQuote && co.showHsnSummary && inv.taxTotal > 0) {
    const summary = hsnSummary(items);
    const intra = inv.taxType !== 'inter';
    const hdr = intra
      ? ['HSN/SAC', 'Taxable value', 'CGST %', 'CGST', 'SGST %', 'SGST', 'Total tax']
      : ['HSN/SAC', 'Taxable value', 'IGST %', 'IGST', 'Total tax'];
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
        text(v, hcols[i].x + 8, hy, { width: hcols[i].w - 16, align: i === 0 ? 'left' : 'right', size: 7.4, lineBreak: false, ...o })
      );
    ensureSpace(36 + (summary.length + 1) * 14 + 12);
    tagLabel('Tax summary', M, y);
    y += 13;
    box(M, y, W, 17, { r: 5, fill: C.tint });
    hrow(hdr.map((h) => h.toUpperCase()), y + 5.5, { font: 'm', color: C.deep, size: 6.2, characterSpacing: 0.6 });
    y += 17;
    for (const s of summary) {
      const half = r2(s.taxAmount / 2);
      hrow(
        intra
          ? [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate / 2)}%`, fmt(half), `${fmtQty(s.gstRate / 2)}%`, fmt(r2(s.taxAmount - half)), fmt(s.taxAmount)]
          : [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate)}%`, fmt(s.taxAmount), fmt(s.taxAmount)],
        y + 4
      );
      y += 14;
      hline(M, M + W, y, C.hair);
    }
    hrow(
      intra
        ? ['Total', fmt(inv.taxableTotal), '', fmt(inv.cgst), '', fmt(inv.sgst), fmt(inv.taxTotal)]
        : ['Total', fmt(inv.taxableTotal), '', fmt(inv.igst), fmt(inv.taxTotal)],
      y + 4,
      { font: 'b', color: C.ink }
    );
    y += 14 + 12;
  }

  /* ================================================================ */
  /* 7. Notes, terms & signature                                       */
  /* ================================================================ */
  const sigW = 172;
  const TW = W - sigW - 28;
  const blocks = [];
  if (inv.notes) blocks.push(['Notes', inv.notes]);
  if (inv.terms) blocks.push([isQuote ? 'Terms of this quotation' : 'Terms & conditions', inv.terms]);
  const blocksH = blocks.reduce((s, [, b]) => s + 15 + height(b, TW, 7.5, 'r', { lineGap: 1.6 }) + 12, 0);
  const SIG_H = 76;
  ensureSpace(Math.max(blocksH, SIG_H) + 4);

  const startY = y;
  for (const [title, body] of blocks) {
    tagLabel(title, M, y);
    y += 15;
    text(body, M, y, { size: 7.5, width: TW, color: C.muted, lineGap: 1.6 });
    y += height(body, TW, 7.5, 'r', { lineGap: 1.6 }) + 12;
  }
  const sx = M + W - sigW;
  box(sx, startY, sigW, SIG_H, { r: 8, stroke: C.rule });
  text(`For ${co.name || ''}`, sx + 10, startY + 11, { size: 7.8, font: 'b', color: C.ink, width: sigW - 20, align: 'center' });
  hline(sx + 22, sx + sigW - 22, startY + SIG_H - 26, C.faint, 0.5);
  text(co.signatoryName || 'Authorised Signatory', sx + 10, startY + SIG_H - 20, { size: 7.6, font: 'm', color: C.text, width: sigW - 20, align: 'center', lineBreak: false });
  if (co.signatoryName) text('Authorised Signatory', sx + 10, startY + SIG_H - 10, { size: 6.4, color: C.faint, width: sigW - 20, align: 'center', lineBreak: false });
  y = Math.max(y, startY + SIG_H);

  /* ================================================================ */
  /* 8. Footer on every page                                           */
  /* ================================================================ */
  const range = doc.bufferedPageRange();
  const footerContact = [co.phone && `+91 ${co.phone}`, co.email].filter(Boolean).join('   ·   ');
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = PH - 38;
    hline(M, M + W, fy - 10, C.rule, 0.6);
    text('Thank you for your business!', M, fy, { size: 8, font: 'b', color: C.accent, lineBreak: false });
    text(footerContact, M, fy, { size: 7, color: C.muted, width: W, align: 'center', lineBreak: false });
    text(`Page ${i - range.start + 1} of ${range.count}`, M, fy, { size: 7, color: C.faint, width: W, align: 'right', lineBreak: false });
    text('This is a computer-generated document.', M, fy + 11, { size: 6.2, color: C.faint, width: W, align: 'center', lineBreak: false });
    doc.rect(0, PH - 4, PW, 4).fill(C.accent);
  }

  doc.end();
  return finished;
}
