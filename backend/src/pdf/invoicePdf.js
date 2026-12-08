import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { amountInWords } from '../utils/numberToWords.js';
import { hsnSummary, r2 } from '../utils/calc.js';

/* ------------------------------------------------------------------ */
/* Fonts (Plus Jakarta Sans, SIL OFL) - falls back to Helvetica         */
/* ------------------------------------------------------------------ */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(__dirname, '../assets/fonts');
const FONT_FILES = {
  R: 'PlusJakartaSans_400Regular.ttf',
  S: 'PlusJakartaSans_500Medium.ttf',
  M: 'PlusJakartaSans_600SemiBold.ttf',
  B: 'PlusJakartaSans_700Bold.ttf',
  X: 'PlusJakartaSans_800ExtraBold.ttf',
};
const HAS_FONTS = Object.values(FONT_FILES).every((f) => fs.existsSync(path.join(FONT_DIR, f)));
const FONT = HAS_FONTS
  ? { r: 'R', s: 'S', m: 'M', b: 'B', x: 'X' }
  : { r: 'Helvetica', s: 'Helvetica', m: 'Helvetica-Bold', b: 'Helvetica-Bold', x: 'Helvetica-Bold' };
const RS = HAS_FONTS ? '₹' : 'Rs.';

/* ------------------------------------------------------------------ */
/* Colour helpers                                                      */
/* ------------------------------------------------------------------ */
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));

function palette(theme) {
  const base = /^#[0-9a-fA-F]{6}$/.test(theme || '') ? theme : '#166534';
  return {
    primary: base,
    dark: mix(base, '#000000', 0.35),
    soft: mix(base, '#FFFFFF', 0.9),
    softer: mix(base, '#FFFFFF', 0.955),
    line: mix(base, '#FFFFFF', 0.78),
    onDark: mix(base, '#FFFFFF', 0.78),
    text: '#1E293B',
    muted: '#64748B',
    border: '#E2E8F0',
    white: '#FFFFFF',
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
  const docTitle = isQuote ? 'QUOTATION' : 'TAX INVOICE';
  const balance = r2((inv.grandTotal || 0) - (inv.amountPaid || 0));
  const isPaid = !isQuote && inv.grandTotal > 0 && balance <= 0;

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 30, bottom: 0, left: 36, right: 36 },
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
  const M = 36;
  const W = PW - M * 2;
  const PAGE_BOTTOM = doc.page.height - 50;

  /* ---------------- drawing helpers ---------------- */
  const text = (str, x, y, o = {}) => {
    const { size = 9, font = 'r', color = C.text, ...rest } = o;
    doc.font(FONT[font]).fontSize(size).fillColor(color).text(String(str ?? ''), x, y, rest);
  };
  const height = (str, width, size = 9, font = 'r', extra = {}) =>
    doc.font(FONT[font]).fontSize(size).heightOfString(String(str ?? ''), { width, ...extra });
  const widthOf = (str, size = 9, font = 'r') => doc.font(FONT[font]).fontSize(size).widthOfString(String(str ?? ''));
  /** shortens a string with an ellipsis so it fits on one line */
  const fit = (str, maxW, size, font = 'r') => {
    let t = String(str ?? '');
    if (widthOf(t, size, font) <= maxW) return t;
    while (t.length > 1 && widthOf(t + '…', size, font) > maxW) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  };
  const hline = (x1, x2, y, color = C.border, w = 0.7) =>
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(w).strokeColor(color).stroke();
  const box = (x, y, w, h, { fill, stroke, r = 8, lw = 0.8 } = {}) => {
    doc.roundedRect(x, y, w, h, r);
    if (fill && stroke) doc.lineWidth(lw).fillAndStroke(fill, stroke);
    else if (fill) doc.fill(fill);
    else if (stroke) doc.lineWidth(lw).strokeColor(stroke).stroke();
  };
  const label = (str, x, y, color = C.muted, o = {}) =>
    text(str.toUpperCase(), x, y, { size: 6.8, font: 'b', color, characterSpacing: 0.9, lineBreak: false, ...o });

  let y = 0;
  const newPage = () => {
    doc.addPage();
    doc.rect(0, 0, PW, 6).fill(C.primary);
    y = 26;
    text(`${docTitle}  ·  ${inv.number}  (continued)`, M, y, { size: 8, font: 'm', color: C.muted });
    y += 20;
  };
  const ensureSpace = (h) => {
    if (y + h > PAGE_BOTTOM) newPage();
  };

  /* ================================================================ */
  /* 1. Header band                                                    */
  /* ================================================================ */
  const LOGO = 60;
  const leftX = M + LOGO + 16;
  const rightW = W * 0.3;
  const leftW = W - LOGO - 16 - rightW - 10;
  const rightX = M + W - rightW;

  // measure the company block to size the band
  const addr = joinAddress(co.address);
  const phones = [co.phone, co.altPhone].filter(Boolean).join(' / ');
  const contactLines = [
    addr,
    [phones && `Ph: ${phones}`, co.email && `Email: ${co.email}`].filter(Boolean).join('  ·  '),
    [co.gstin && `GSTIN: ${co.gstin}`, co.pan && `PAN: ${co.pan}`].filter(Boolean).join('   ·   '),
  ].filter(Boolean);
  let blockH = height(co.name, leftW, 17, 'x') + (co.tagline ? 13 : 0) + 4;
  for (const l of contactLines) blockH += height(l, leftW, 7.8) + 2;
  const bandH = Math.max(118, 28 + blockH + 18);

  doc.rect(0, 0, PW, bandH).fill(C.primary);
  // subtle decorative rings
  doc.save();
  doc.fillOpacity(0.07).circle(PW - 40, 10, 110).fill(C.white);
  doc.fillOpacity(0.05).circle(PW - 150, bandH + 30, 80).fill(C.white);
  doc.restore();
  doc.rect(0, bandH, PW, 3).fill(C.dark);

  // logo tile
  const ly = 30;
  box(M, ly, LOGO, LOGO, { fill: C.white, r: 12 });
  let logoDrawn = false;
  if (co.logo) {
    try {
      doc.image(Buffer.from(co.logo.split(',')[1], 'base64'), M + 5, ly + 5, { fit: [LOGO - 10, LOGO - 10], align: 'center', valign: 'center' });
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    const initials = (co.name || 'K').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    text(initials, M, ly + LOGO / 2 - 13, { size: 20, font: 'x', color: C.primary, width: LOGO, align: 'center', lineBreak: false });
  }

  // company details
  let ty = ly - 3;
  text(co.name || '', leftX, ty, { size: 17, font: 'x', color: C.white, width: leftW });
  ty += height(co.name || '', leftW, 17, 'x');
  if (co.tagline) {
    text(co.tagline, leftX, ty, { size: 8, font: 'm', color: C.onDark, width: leftW, characterSpacing: 0.6 });
    ty += 13;
  }
  ty += 4;
  for (const l of contactLines) {
    text(l, leftX, ty, { size: 7.8, color: C.white, width: leftW, opacity: 0.92 });
    ty += height(l, leftW, 7.8) + 2;
  }

  // document title (right)
  text(docTitle, rightX, ly - 2, { size: 21, font: 'x', color: C.white, width: rightW, align: 'right', characterSpacing: 0.5 });
  text(isQuote ? 'ESTIMATE FOR YOUR APPROVAL' : 'ORIGINAL FOR RECIPIENT', rightX, ly + 26, {
    size: 6.8, font: 'b', color: C.onDark, width: rightW, align: 'right', characterSpacing: 1,
  });
  // number pill
  const numStr = `# ${inv.number}`;
  const pillW = widthOf(numStr, 9.5, 'b') + 22;
  box(rightX + rightW - pillW, ly + 42, pillW, 22, { fill: C.dark, r: 11 });
  text(numStr, rightX + rightW - pillW, ly + 47.5, { size: 9.5, font: 'b', color: C.white, width: pillW, align: 'center', lineBreak: false });

  y = bandH + 3 + 16;

  /* ================================================================ */
  /* 2. Meta cards                                                     */
  /* ================================================================ */
  const posStr = inv.placeOfSupply?.state ? `${inv.placeOfSupply.state}${inv.placeOfSupply.code ? ` (${inv.placeOfSupply.code})` : ''}` : '-';
  const cards = [
    [isQuote ? 'Quotation Date' : 'Invoice Date', fmtDate(inv.date)],
    [isQuote ? 'Valid Till' : 'Due Date', fmtDate(inv.dueDate)],
    ['Place of Supply', posStr],
    [isQuote ? 'Quoted Amount' : isPaid ? 'Amount Paid' : 'Amount Due', money(isQuote || isPaid ? inv.grandTotal : balance), true],
  ];
  const gap = 8;
  const cw = (W - gap * 3) / 4;
  cards.forEach(([l, v, hi], i) => {
    const cx = M + i * (cw + gap);
    box(cx, y, cw, 42, hi ? { fill: C.dark, r: 8 } : { fill: C.softer, stroke: C.line, r: 8, lw: 0.6 });
    label(l, cx + 11, y + 9, hi ? C.onDark : C.muted);
    text(fit(v, cw - 22, hi ? 11 : 9.5, hi ? 'x' : 'b'), cx + 11, y + 21, { size: hi ? 11 : 9.5, font: hi ? 'x' : 'b', color: hi ? C.white : C.text, lineBreak: false });
  });
  y += 42 + 14;

  /* ================================================================ */
  /* 3. Bill to / Ship to                                              */
  /* ================================================================ */
  const colW = (W - 12) / 2;
  const partyLines = (p = {}) => {
    const lines = [];
    const a = joinAddress(p.address);
    if (a) lines.push(['addr', a]);
    if (p.phone) lines.push(['kv', 'Mobile', p.phone]);
    if (p.gstin) lines.push(['kv', 'GSTIN', p.gstin]);
    return lines;
  };
  const partyHeight = (p = {}) => {
    let h = 24 + height(p.name || '-', colW - 24, 10.5, 'b') + 3;
    for (const l of partyLines(p)) h += l[0] === 'addr' ? height(l[1], colW - 24, 8.2) + 3 : 13;
    return h + 8;
  };
  const shipParty = inv.shipSameAsBill ? inv.billTo : inv.shipTo;
  const pH = Math.max(partyHeight(inv.billTo), partyHeight(shipParty));
  const drawParty = (title, p = {}, x) => {
    box(x, y, colW, pH, { stroke: C.border, r: 8, lw: 0.8 });
    doc.rect(x, y + 10, 3, 14).fill(C.primary);
    label(title, x + 12, y + 13.5, C.primary);
    let py = y + 30;
    text(p.name || '-', x + 12, py, { size: 10.5, font: 'b', width: colW - 24 });
    py += height(p.name || '-', colW - 24, 10.5, 'b') + 3;
    for (const l of partyLines(p)) {
      if (l[0] === 'addr') {
        text(l[1], x + 12, py, { size: 8.2, color: C.muted, width: colW - 24 });
        py += height(l[1], colW - 24, 8.2) + 3;
      } else {
        text(`${l[1]}: `, x + 12, py, { size: 8.2, font: 'm', color: C.muted, lineBreak: false });
        text(l[2], x + 12 + widthOf(`${l[1]}: `, 8.2, 'm'), py, { size: 8.2, font: 'm', lineBreak: false });
        py += 13;
      }
    }
  };
  drawParty('Bill To', inv.billTo, M);
  drawParty('Ship To', shipParty, M + colW + 12);
  if (isPaid) {
    const sw = 112;
    const sh = 42;
    const sx = M + W - sw - 14;
    const sy = y + pH - sh - 10;
    doc.save();
    doc.rotate(-12, { origin: [sx + sw / 2, sy + sh / 2] });
    doc.opacity(0.6);
    doc.roundedRect(sx, sy, sw, sh, 6).lineWidth(2.4).strokeColor(C.success).stroke();
    doc.roundedRect(sx + 4, sy + 4, sw - 8, sh - 8, 4).lineWidth(0.8).strokeColor(C.success).stroke();
    text('PAID', sx, sy + 9, { size: 21, font: 'x', color: C.success, width: sw, align: 'center', characterSpacing: 5, lineBreak: false });
    doc.restore();
  }
  y += pH + 16;

  /* ================================================================ */
  /* 4. Items table                                                    */
  /* ================================================================ */
  const items = inv.items || [];
  const hasDisc = items.some((i) => Number(i.discount) > 0);
  const cols = [
    { key: 'sn', label: '#', w: 28, align: 'center' },
    { key: 'item', label: 'Item & Description', w: 0, align: 'left' },
    { key: 'hsn', label: 'HSN', w: 58, align: 'center' },
    { key: 'qty', label: 'Qty', w: 54, align: 'right' },
    { key: 'rate', label: 'Rate', w: 58, align: 'right' },
    hasDisc && { key: 'disc', label: 'Disc', w: 38, align: 'right' },
    { key: 'tax', label: 'GST', w: 62, align: 'right' },
    { key: 'amt', label: 'Amount', w: 74, align: 'right' },
  ].filter(Boolean);
  cols.find((c) => c.key === 'item').w = W - cols.reduce((s, c) => s + c.w, 0);
  let cx = M;
  for (const c of cols) {
    c.x = cx;
    cx += c.w;
  }
  const PAD = 7;
  const col = (k) => cols.find((c) => c.key === k);
  const cell = (c, str, ry, o = {}) => text(str, c.x + PAD, ry, { width: c.w - PAD * 2, align: c.align, size: 8.5, ...o });

  const tableHeader = () => {
    box(M, y, W, 24, { fill: C.primary, r: 6 });
    for (const c of cols) cell(c, c.label.toUpperCase(), y + 8.5, { font: 'b', color: C.white, size: 7, characterSpacing: 0.7, lineBreak: false });
    y += 24;
  };
  ensureSpace(24 + 40);
  tableHeader();

  const iw = col('item').w - PAD * 2;
  items.forEach((it, idx) => {
    const sub = [it.description, it.itemCode ? `Code: ${it.itemCode}` : ''].filter(Boolean).join('  ·  ');
    const nameH = height(it.name, iw, 8.8, 'b');
    const subH = sub ? height(sub, iw, 7.5) + 1 : 0;
    const rowH = Math.max(nameH + subH, 21) + 11;
    if (y + rowH > PAGE_BOTTOM) {
      newPage();
      tableHeader();
    }
    if (idx % 2 === 1) doc.rect(M, y, W, rowH).fill(C.softer);
    const ry = y + 7;
    cell(col('sn'), String(idx + 1).padStart(2, '0'), ry, { color: C.muted, font: 'm' });
    cell(col('item'), it.name, ry, { size: 8.8, font: 'b' });
    if (sub) cell(col('item'), sub, ry + nameH + 1, { size: 7.5, color: C.muted });
    cell(col('hsn'), it.hsn || '-', ry, { color: C.muted });
    cell(col('qty'), fmtQty(it.qty), ry, { font: 'm' });
    cell(col('qty'), it.unit || '', ry + 12, { size: 7, color: C.muted });
    cell(col('rate'), fmt(it.rate), ry);
    if (hasDisc) cell(col('disc'), it.discount ? `${fmtQty(it.discount)}%` : '-', ry, { color: C.muted });
    cell(col('tax'), fmt(it.taxAmount), ry);
    cell(col('tax'), `@ ${fmtQty(it.gstRate)}%`, ry + 12, { size: 7, color: C.muted });
    cell(col('amt'), fmt(it.amount), ry, { font: 'b' });
    y += rowH;
    hline(M, M + W, y, C.border, 0.6);
  });

  // subtotal row
  ensureSpace(30);
  const units = [...new Set(items.map((i) => i.unit))];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const lineTotal = r2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
  doc.rect(M, y, W, 26).fill(C.soft);
  const sry = y + 8.5;
  cell(col('item'), 'Subtotal', sry, { font: 'b', size: 9, color: C.dark });
  if (units.length === 1) {
    const qc = col('qty');
    const spanX = col('hsn').x;
    text(`${fmtQty(totalQty)} ${units[0] || ''}`.trim(), spanX, sry, { width: qc.x + qc.w - PAD - spanX, align: 'right', size: 8.5, font: 'b', color: C.dark, lineBreak: false });
  }
  cell(col('tax'), money(inv.taxTotal), sry, { font: 'b', color: C.dark });
  cell(col('amt'), money(lineTotal), sry, { font: 'b', color: C.dark });
  y += 26 + 16;

  /* ================================================================ */
  /* 5. Left: words, bank, UPI  |  Right: totals                        */
  /* ================================================================ */
  const LW = W * 0.54;
  const RX = M + W * 0.58;
  const RW = W * 0.42;

  const rates = [...new Set(items.map((i) => Number(i.gstRate)))];
  const single = rates.length === 1 ? rates[0] : null;
  const rows = [];
  if (inv.discountTotal > 0) {
    rows.push(['Gross Amount', money(inv.grossTotal)]);
    rows.push(['Discount', money(-inv.discountTotal)]);
  }
  rows.push(['Taxable Amount', money(inv.taxableTotal)]);
  if (inv.taxType === 'inter') rows.push([`IGST${single !== null ? ` @ ${fmtQty(single)}%` : ''}`, money(inv.igst)]);
  else {
    rows.push([`CGST${single !== null ? ` @ ${fmtQty(single / 2)}%` : ''}`, money(inv.cgst)]);
    rows.push([`SGST${single !== null ? ` @ ${fmtQty(single / 2)}%` : ''}`, money(inv.sgst)]);
  }
  if (inv.roundOff) rows.push(['Round Off', money(inv.roundOff)]);

  const words = amountInWords(inv.grandTotal);
  const wordsH = height(words, LW - 24, 8.5, 'm');
  const bank = co.bank || {};
  const bankRows = [
    ['A/c Name', bank.accountName],
    ['A/c No.', bank.accountNumber],
    ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
  ].filter(([, v]) => v);
  const hasBank = bankRows.length > 0;
  const wordsBoxH = 28 + wordsH;
  const hasUpi = !!co.upiId;
  const payBoxH = hasBank || hasUpi ? Math.max(hasBank ? 30 + bankRows.length * 13 + 8 : 0, hasUpi ? 104 : 0) : 0;
  const leftH = wordsBoxH + (payBoxH ? payBoxH + 10 : 0);
  const rightH = rows.length * 17 + 14 + 36 + (isQuote ? 0 : 40);
  ensureSpace(Math.max(leftH, rightH) + 10);

  const topY = y;
  // ---- left column
  let ly2 = topY;
  box(M, ly2, LW, wordsBoxH, { fill: C.softer, stroke: C.line, r: 8, lw: 0.6 });
  label('Amount in words', M + 12, ly2 + 10, C.primary);
  text(words, M + 12, ly2 + 22, { size: 8.5, font: 'm', width: LW - 24 });
  ly2 += wordsBoxH + 10;

  if (payBoxH) {
    box(M, ly2, LW, payBoxH, { stroke: C.border, r: 8 });
    const QR = 78;
    const infoW = hasUpi ? LW - QR - 34 : LW - 24;
    if (hasUpi) {
      let upi = `upi://pay?pa=${encodeURIComponent(co.upiId)}&pn=${encodeURIComponent(co.name || '')}&cu=INR`;
      if (!isQuote && balance > 0) upi += `&am=${balance.toFixed(2)}&tn=${encodeURIComponent(inv.number)}`;
      const qr = await QRCode.toBuffer(upi, { margin: 1, width: 260, color: { dark: '#0F172A', light: '#FFFFFF' } });
      const qx = M + LW - QR - 12;
      doc.image(qr, qx, ly2 + 8, { width: QR, height: QR });
      text(fit(co.upiId, QR + 20, 7, 'm'), qx - 10, ly2 + QR + 11, { size: 7, font: 'm', color: C.muted, width: QR + 20, align: 'center', lineBreak: false });
    }
    let by = ly2 + 11;
    if (hasBank) {
      label('Bank Details', M + 12, by, C.primary);
      by += 14;
      for (const [l, v] of bankRows) {
        text(l, M + 12, by, { size: 7.8, color: C.muted, lineBreak: false });
        text(fit(v, infoW - 52, 7.8, 'm'), M + 64, by, { size: 7.8, font: 'm', lineBreak: false });
        by += 13;
      }
      by += 4;
    }
    if (hasUpi) {
      if (!hasBank) {
        label('Scan & Pay with UPI', M + 12, by + 6, C.primary);
        text(co.upiId, M + 12, by + 20, { size: 10, font: 'b', width: infoW });
        text('Google Pay · PhonePe · Paytm · BHIM', M + 12, by + 37, { size: 7.5, color: C.muted, width: infoW });
        by += 54;
      }
      if (!isQuote && balance > 0 && by + 18 <= ly2 + payBoxH - 6) {
        const t = `Scan QR to pay ${money(balance)}`;
        box(M + 12, by, widthOf(t, 7.6, 'b') + 16, 17, { fill: C.soft, r: 8.5 });
        text(t, M + 20, by + 4.5, { size: 7.6, font: 'b', color: C.dark, lineBreak: false });
      } else if (hasBank && by + 12 <= ly2 + payBoxH - 4) {
        text('Scan the QR with any UPI app to pay', M + 12, by + 2, { size: 7.3, color: C.muted, width: infoW });
      }
    }
    ly2 += payBoxH + 10;
  }

  // ---- right column (totals)
  let ry2 = topY + 2;
  for (const [l, v] of rows) {
    text(l, RX, ry2, { size: 8.6, color: C.muted, width: RW * 0.6, lineBreak: false });
    text(v, RX, ry2, { size: 8.6, font: 'm', width: RW, align: 'right', lineBreak: false });
    ry2 += 17;
  }
  ry2 += 2;
  box(RX - 6, ry2, RW + 6, 34, { fill: C.primary, r: 8 });
  text(isQuote ? 'Total Amount' : 'Grand Total', RX + 6, ry2 + 11.5, { size: 9.5, font: 'b', color: C.onDark, lineBreak: false });
  text(money(inv.grandTotal), RX, ry2 + 9, { size: 13.5, font: 'x', color: C.white, width: RW - 10, align: 'right', lineBreak: false });
  ry2 += 34 + 10;

  if (!isQuote) {
    text('Received', RX, ry2, { size: 8.6, color: C.muted, lineBreak: false });
    text(money(inv.amountPaid), RX, ry2, { size: 8.6, font: 'm', width: RW, align: 'right', lineBreak: false });
    ry2 += 16;
    const balColor = balance > 0 ? C.danger : C.success;
    text('Balance Due', RX, ry2, { size: 9.5, font: 'b', color: balColor, lineBreak: false });
    text(money(Math.max(balance, 0)), RX, ry2, { size: 9.5, font: 'x', color: balColor, width: RW, align: 'right', lineBreak: false });
    ry2 += 20;
  }

  y = Math.max(ly2, ry2) + 8;

  /* ================================================================ */
  /* 6. HSN summary (optional)                                         */
  /* ================================================================ */
  if (!isQuote && co.showHsnSummary && inv.taxTotal > 0) {
    const summary = hsnSummary(items);
    const intra = inv.taxType !== 'inter';
    const hdr = intra
      ? ['HSN/SAC', 'Taxable Value', 'CGST Rate', 'CGST Amt', 'SGST Rate', 'SGST Amt', 'Total Tax']
      : ['HSN/SAC', 'Taxable Value', 'IGST Rate', 'IGST Amt', 'Total Tax'];
    const weights = intra ? [1.2, 1.3, 0.8, 1.1, 0.8, 1.1, 1.1] : [1.4, 1.5, 1, 1.4, 1.4];
    const tot = weights.reduce((a, b) => a + b, 0);
    let hx = M;
    const hcols = weights.map((w) => {
      const c = { x: hx, w: (w / tot) * W };
      hx += c.w;
      return c;
    });
    const hrow = (vals, ry, o = {}) =>
      vals.forEach((v, i) =>
        text(v, hcols[i].x + 6, ry, { width: hcols[i].w - 12, align: i === 0 ? 'left' : 'right', size: 7.5, lineBreak: false, ...o })
      );
    ensureSpace(20 + (summary.length + 1) * 15 + 14);
    box(M, y, W, 20, { fill: C.soft, r: 5 });
    hrow(hdr, y + 6.5, { font: 'b', color: C.dark, size: 7 });
    y += 20;
    for (const s of summary) {
      const half = r2(s.taxAmount / 2);
      hrow(
        intra
          ? [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate / 2)}%`, fmt(half), `${fmtQty(s.gstRate / 2)}%`, fmt(r2(s.taxAmount - half)), fmt(s.taxAmount)]
          : [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate)}%`, fmt(s.taxAmount), fmt(s.taxAmount)],
        y + 4
      );
      y += 15;
      hline(M, M + W, y);
    }
    hrow(
      intra
        ? ['Total', fmt(inv.taxableTotal), '', fmt(inv.cgst), '', fmt(inv.sgst), fmt(inv.taxTotal)]
        : ['Total', fmt(inv.taxableTotal), '', fmt(inv.igst), fmt(inv.taxTotal)],
      y + 4,
      { font: 'b' }
    );
    y += 15 + 14;
  }

  /* ================================================================ */
  /* 7. Notes, terms & signature                                       */
  /* ================================================================ */
  const TW = W * 0.58;
  const blocks = [];
  if (inv.notes) blocks.push(['Notes', inv.notes]);
  if (inv.terms) blocks.push(['Terms & Conditions', inv.terms]);
  const blocksH = blocks.reduce((s, [, b]) => s + 16 + height(b, TW, 7.8, 'r', { lineGap: 1.5 }) + 10, 0);
  ensureSpace(Math.max(blocksH, 92));

  const startY = y;
  for (const [title, body] of blocks) {
    label(title, M, y, C.primary);
    y += 13;
    text(body, M, y, { size: 7.8, width: TW, color: C.muted, lineGap: 1.5 });
    y += height(body, TW, 7.8, 'r', { lineGap: 1.5 }) + 10;
  }
  const sigW = 180;
  const sx = M + W - sigW;
  box(sx, startY, sigW, 84, { stroke: C.border, r: 8 });
  text(`For ${co.name || ''}`, sx + 10, startY + 10, { size: 8, font: 'b', width: sigW - 20, align: 'center' });
  hline(sx + 20, sx + sigW - 20, startY + 60, C.muted, 0.6);
  text(co.signatoryName || 'Authorised Signatory', sx + 10, startY + 64, { size: 7.8, font: 'm', width: sigW - 20, align: 'center' });
  if (co.signatoryName) text('Authorised Signatory', sx + 10, startY + 74, { size: 6.8, color: C.muted, width: sigW - 20, align: 'center' });
  y = Math.max(y, startY + 92);

  /* ================================================================ */
  /* 8. Footer on every page                                           */
  /* ================================================================ */
  const range = doc.bufferedPageRange();
  const footerContact = [co.phone && `+91 ${co.phone}`, co.email].filter(Boolean).join('   ·   ');
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = doc.page.height - 34;
    doc.rect(M, fy - 8, W, 1.4).fill(C.primary);
    text('Thank you for your business!', M, fy, { size: 8, font: 'b', color: C.primary, lineBreak: false });
    text(footerContact, M, fy, { size: 7.2, color: C.muted, width: W, align: 'center', lineBreak: false });
    text(`Page ${i - range.start + 1} of ${range.count}`, M, fy, { size: 7.2, color: C.muted, width: W, align: 'right', lineBreak: false });
    text('This is a computer generated document.', M, fy + 11, { size: 6.5, color: '#94A3B8', width: W, align: 'center', lineBreak: false });
  }

  doc.end();
  return finished;
}
