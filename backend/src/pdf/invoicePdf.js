import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { amountInWords } from '../utils/numberToWords.js';
import { hsnSummary, r2 } from '../utils/calc.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(__dirname, '../assets/fonts');
const FONT_FILES = {
  R: path.join(FONT_DIR, 'NotoSans-Regular.ttf'),
  M: path.join(FONT_DIR, 'NotoSans-SemiBold.ttf'),
  B: path.join(FONT_DIR, 'NotoSans-Bold.ttf'),
};
const HAS_FONTS = Object.values(FONT_FILES).every((f) => fs.existsSync(f));
const FONT = HAS_FONTS
  ? { r: 'R', m: 'M', b: 'B' }
  : { r: 'Helvetica', m: 'Helvetica-Bold', b: 'Helvetica-Bold' };
const RS = HAS_FONTS ? '₹' : 'Rs.';

const C = {
  primary: '#1E6B34',
  dark: '#123D20',
  band: '#EEF5EF',
  zebra: '#F8FBF8',
  text: '#1F2937',
  muted: '#6B7280',
  border: '#E3E8E4',
  danger: '#B42318',
  white: '#FFFFFF',
};

const fmt = (n) =>
  Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => `${RS} ${fmt(n)}`;
const fmtQty = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '-';

const joinAddress = (a = {}) =>
  [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.pincode].filter(Boolean).join(', ');

export async function buildInvoicePdf(inv, company) {
  const co = company?.toObject ? company.toObject() : company || {};
  const isQuote = inv.type === 'quotation';
  const docTitle = isQuote ? 'QUOTATION' : 'TAX INVOICE';
  const balance = r2((inv.grandTotal || 0) - (inv.amountPaid || 0));

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 30, bottom: 0, left: 36, right: 36 },
    bufferPages: true,
    info: { Title: `${docTitle} ${inv.number}`, Author: co.name || '', Creator: 'Kualish Billing' },
  });
  if (HAS_FONTS) Object.entries(FONT_FILES).forEach(([k, f]) => doc.registerFont(k, f));

  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const finished = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const M = 36;
  const W = doc.page.width - M * 2;
  const PAGE_BOTTOM = doc.page.height - 46; // keep space for footer

  /* ---------------- helpers ---------------- */
  const text = (str, x, y, o = {}) => {
    const { size = 9, font = 'r', color = C.text, ...rest } = o;
    doc.font(FONT[font]).fontSize(size).fillColor(color).text(String(str ?? ''), x, y, rest);
  };
  const height = (str, width, size = 9, font = 'r', extra = {}) =>
    doc.font(FONT[font]).fontSize(size).heightOfString(String(str ?? ''), { width, ...extra });
  const widthOf = (str, size = 9, font = 'r') => doc.font(FONT[font]).fontSize(size).widthOfString(String(str ?? ''));
  const hline = (x1, x2, y, color = C.border, w = 0.7) =>
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(w).strokeColor(color).stroke();

  /** "Label: value" pair, positioned within a cell by alignment */
  const pair = (label, value, x, y, cellW, align = 'left', size = 9) => {
    const lw = widthOf(label, size, 'b');
    const vw = widthOf(value, size, 'r');
    let sx = x;
    if (align === 'center') sx = x + (cellW - lw - vw) / 2;
    if (align === 'right') sx = x + cellW - lw - vw;
    text(label, sx, y, { size, font: 'b', lineBreak: false });
    text(value, sx + lw, y, { size, lineBreak: false });
  };

  let y = 0;
  const newPage = () => {
    doc.addPage();
    y = 30;
    text(`${docTitle}  ${inv.number}  (continued)`, M, y, { size: 8, font: 'm', color: C.muted });
    y += 18;
  };
  const ensureSpace = (h) => {
    if (y + h > PAGE_BOTTOM) newPage();
  };

  /* ---------------- top strip ---------------- */
  text(docTitle, M, 26, { size: 9, font: 'b', color: C.primary, characterSpacing: 1.2, lineBreak: false });
  text(isQuote ? '' : 'ORIGINAL FOR RECIPIENT', M, 27, { width: W, align: 'right', size: 7.5, color: C.muted });

  /* ---------------- company header ---------------- */
  y = 46;
  const LOGO = 66;
  let logoDrawn = false;
  if (co.logo) {
    try {
      doc.image(Buffer.from(co.logo.split(',')[1], 'base64'), M, y, { fit: [LOGO, LOGO], align: 'center', valign: 'center' });
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    const cx = M + LOGO / 2;
    const cy = y + LOGO / 2;
    doc.circle(cx, cy, LOGO / 2).fill(C.primary);
    doc.circle(cx, cy, LOGO / 2 - 4).lineWidth(1.2).strokeColor('#FFFFFF').stroke();
    const initials = (co.name || 'K')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
    const s = 22;
    text(initials, M, cy - s * 0.68, { size: s, font: 'b', color: C.white, width: LOGO, align: 'center', lineBreak: false });
  }

  const tx = M + LOGO + 16;
  const tw = W - LOGO - 16;
  let ty = y - 4;
  text(co.name || '', tx, ty, { size: 19, font: 'b', color: C.dark, width: tw });
  ty += height(co.name || '', tw, 19, 'b') - 2;
  if (co.tagline) {
    text(co.tagline, tx, ty, { size: 8, font: 'm', color: C.primary, width: tw, characterSpacing: 0.4 });
    ty += 13;
  }
  const addr = joinAddress(co.address);
  if (addr) {
    text(addr, tx, ty, { size: 8.5, color: C.text, width: tw });
    ty += height(addr, tw, 8.5) + 1;
  }
  // contact line with bold labels
  const contactSegs = [];
  const phones = [co.phone, co.altPhone].filter(Boolean).join(', ');
  if (phones) contactSegs.push(['Mobile: ', phones]);
  if (co.gstin) contactSegs.push(['GSTIN: ', co.gstin]);
  if (co.pan) contactSegs.push(['PAN: ', co.pan]);
  const contact2 = [];
  if (co.email) contact2.push(['Email: ', co.email]);
  if (co.website) contact2.push(['Web: ', co.website]);
  for (const segs of [contactSegs, contact2]) {
    if (!segs.length) continue;
    let sx = tx;
    for (const [label, value] of segs) {
      const segW = widthOf(label, 8.5, 'b') + widthOf(value, 8.5) + 14;
      if (sx + segW > tx + tw + 14) {
        sx = tx;
        ty += 12;
      }
      text(label, sx, ty, { size: 8.5, font: 'b', lineBreak: false });
      text(value, sx + widthOf(label, 8.5, 'b'), ty, { size: 8.5, lineBreak: false });
      sx += segW;
    }
    ty += 12.5;
  }
  y = Math.max(y + LOGO, ty) + 10;

  /* ---------------- number / dates band ---------------- */
  doc.rect(M, y, W, 3.5).fill(C.primary);
  y += 3.5;
  doc.rect(M, y, W, 30).fill(C.band);
  const third = (W - 24) / 3;
  pair(`${isQuote ? 'Quotation' : 'Invoice'} No.: `, inv.number, M + 12, y + 9, third, 'left');
  pair(`${isQuote ? 'Quotation' : 'Invoice'} Date: `, fmtDate(inv.date), M + 12 + third, y + 9, third, 'center');
  if (inv.dueDate) pair(isQuote ? 'Valid Till: ' : 'Due Date: ', fmtDate(inv.dueDate), M + 12 + third * 2, y + 9, third, 'right');
  y += 30 + 14;

  /* ---------------- bill to / ship to ---------------- */
  const colW = (W - 24) / 2;
  const party = (label, p = {}, x, extraLines = []) => {
    let py = y;
    text(label, x, py, { size: 8, font: 'b', color: C.muted, characterSpacing: 0.8 });
    py += 13;
    text(p.name || '-', x, py, { size: 10.5, font: 'b', width: colW });
    py += height(p.name || '-', colW, 10.5, 'b') + 1;
    const a = joinAddress(p.address);
    if (a) {
      text(a, x, py, { size: 8.5, width: colW });
      py += height(a, colW, 8.5) + 1;
    }
    const lines = [];
    if (p.phone) lines.push(['Mobile: ', p.phone]);
    if (p.gstin) lines.push(['GSTIN: ', p.gstin]);
    lines.push(...extraLines);
    for (const [l, v] of lines) {
      pair(l, v, x, py, colW, 'left', 8.5);
      py += 12;
    }
    return py;
  };
  const pos = inv.placeOfSupply?.state
    ? [['Place of Supply: ', `${inv.placeOfSupply.state}${inv.placeOfSupply.code ? ` (${inv.placeOfSupply.code})` : ''}`]]
    : [];
  const by = party('BILL TO', inv.billTo, M, pos);
  const sy = party('SHIP TO', inv.shipSameAsBill ? inv.billTo : inv.shipTo, M + colW + 24);
  y = Math.max(by, sy) + 10;

  /* ---------------- items table ---------------- */
  const items = inv.items || [];
  const hasDisc = items.some((i) => Number(i.discount) > 0);
  const cols = [
    { key: 'sn', label: '#', w: 20, align: 'left' },
    { key: 'item', label: 'ITEMS', w: 0, align: 'left' },
    { key: 'hsn', label: 'HSN', w: 54, align: 'center' },
    { key: 'qty', label: 'QTY.', w: 58, align: 'right' },
    { key: 'rate', label: 'RATE', w: 56, align: 'right' },
    hasDisc && { key: 'disc', label: 'DISC.', w: 38, align: 'right' },
    { key: 'tax', label: 'TAX', w: 62, align: 'right' },
    { key: 'amt', label: 'AMOUNT', w: 72, align: 'right' },
  ].filter(Boolean);
  const fixedW = cols.reduce((s, c) => s + c.w, 0);
  cols.find((c) => c.key === 'item').w = W - fixedW;
  let cx = M;
  for (const c of cols) {
    c.x = cx;
    cx += c.w;
  }
  const PAD = 6;
  const cell = (c, str, ry, o = {}) =>
    text(str, c.x + PAD, ry, { width: c.w - PAD * 2, align: c.align, size: 8.5, ...o });

  const tableHeader = () => {
    doc.rect(M, y, W, 22).fill(C.primary);
    for (const c of cols) cell(c, c.label, y + 6.5, { font: 'b', color: C.white, size: 8, lineBreak: false });
    y += 22;
  };
  ensureSpace(22 + 40);
  tableHeader();

  const itemCol = cols.find((c) => c.key === 'item');
  const iw = itemCol.w - PAD * 2;
  items.forEach((it, idx) => {
    const sub = [it.description, it.itemCode ? `Code: ${it.itemCode}` : ''].filter(Boolean).join('  •  ');
    const nameH = height(it.name, iw, 9, 'm');
    const subH = sub ? height(sub, iw, 7.5) : 0;
    const rowH = Math.max(nameH + subH, 22) + 10;

    if (y + rowH > PAGE_BOTTOM) {
      newPage();
      tableHeader();
    }
    if (idx % 2 === 1) doc.rect(M, y, W, rowH).fill(C.zebra);
    const ry = y + 6;
    for (const c of cols) {
      switch (c.key) {
        case 'sn':
          cell(c, idx + 1, ry, { color: C.muted });
          break;
        case 'item':
          cell(c, it.name, ry, { size: 9, font: 'm' });
          if (sub) cell(c, sub, ry + nameH, { size: 7.5, color: C.muted });
          break;
        case 'hsn':
          cell(c, it.hsn || '-', ry);
          break;
        case 'qty':
          cell(c, `${fmtQty(it.qty)} ${it.unit || ''}`.trim(), ry);
          break;
        case 'rate':
          cell(c, fmt(it.rate), ry);
          break;
        case 'disc':
          cell(c, it.discount ? `${fmtQty(it.discount)}%` : '-', ry);
          break;
        case 'tax':
          cell(c, fmt(it.taxAmount), ry);
          cell(c, `(${fmtQty(it.gstRate)}%)`, ry + 12, { size: 7, color: C.muted });
          break;
        case 'amt':
          cell(c, fmt(it.amount), ry, { font: 'm' });
          break;
        default:
      }
    }
    y += rowH;
    hline(M, M + W, y);
  });

  // subtotal row
  ensureSpace(30);
  const units = [...new Set(items.map((i) => i.unit))];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const lineTotal = r2(items.reduce((s, i) => s + Number(i.amount || 0), 0));
  hline(M, M + W, y, C.dark, 1.4);
  const sry = y + 8;
  cell(itemCol, 'SUBTOTAL', sry, { font: 'b', size: 9 });
  if (units.length === 1) cell(cols.find((c) => c.key === 'qty'), `${fmtQty(totalQty)} ${units[0] || ''}`.trim(), sry, { font: 'b' });
  cell(cols.find((c) => c.key === 'tax'), money(inv.taxTotal), sry, { font: 'b' });
  cell(cols.find((c) => c.key === 'amt'), money(lineTotal), sry, { font: 'b' });
  y += 28;
  hline(M, M + W, y, C.dark, 1.4);
  y += 14;

  /* ---------------- bank / QR (left) + totals (right) ---------------- */
  const leftW = W * 0.5;
  const rx = M + W * 0.54;
  const rw = W * 0.46;

  // pre-compute right block rows to know its height
  const rates = [...new Set(items.map((i) => Number(i.gstRate)))];
  const single = rates.length === 1 ? rates[0] : null;
  const rows = [];
  if (inv.discountTotal > 0) {
    rows.push(['Gross Amount', money(inv.grossTotal)]);
    rows.push(['Discount', `- ${money(inv.discountTotal)}`]);
  }
  rows.push(['Taxable Amount', money(inv.taxableTotal)]);
  if (inv.taxType === 'inter') {
    rows.push([`IGST${single !== null ? ` @${fmtQty(single)}%` : ''}`, money(inv.igst)]);
  } else {
    rows.push([`CGST${single !== null ? ` @${fmtQty(single / 2)}%` : ''}`, money(inv.cgst)]);
    rows.push([`SGST${single !== null ? ` @${fmtQty(single / 2)}%` : ''}`, money(inv.sgst)]);
  }
  if (inv.roundOff) rows.push(['Round Off', `${inv.roundOff > 0 ? '+' : '-'} ${money(Math.abs(inv.roundOff))}`]);
  const words = amountInWords(inv.grandTotal);
  const wordsH = height(words, rw, 8.5);
  const rightH = rows.length * 15 + 28 + (isQuote ? 0 : 32) + 22 + wordsH;

  const bank = co.bank || {};
  const hasBank = bank.accountNumber || bank.bankName;
  const leftH = (hasBank ? 80 : 0) + (co.upiId ? 104 : 0);
  ensureSpace(Math.max(leftH, rightH) + 10);

  const topY = y;
  // ---- left
  let ly = topY;
  if (hasBank) {
    text('BANK DETAILS', M, ly, { size: 8.5, font: 'b', characterSpacing: 0.6 });
    ly += 15;
    const bankRows = [
      ['Name', bank.accountName],
      ['IFSC Code', bank.ifsc],
      ['Account No', bank.accountNumber],
      ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
    ].filter(([, v]) => v);
    for (const [l, v] of bankRows) {
      text(l, M, ly, { size: 8.5, color: C.muted, lineBreak: false });
      text(v, M + 70, ly, { size: 8.5, width: leftW - 70, lineBreak: false });
      ly += 13;
    }
    ly += 10;
  }
  if (co.upiId) {
    text('PAYMENT QR CODE', M, ly, { size: 8.5, font: 'b', characterSpacing: 0.6 });
    ly += 14;
    let upi = `upi://pay?pa=${encodeURIComponent(co.upiId)}&pn=${encodeURIComponent(co.name || '')}&cu=INR`;
    if (!isQuote && balance > 0) upi += `&am=${balance.toFixed(2)}&tn=${encodeURIComponent(inv.number)}`;
    const qr = await QRCode.toBuffer(upi, { margin: 1, width: 240, color: { dark: '#111111', light: '#FFFFFF' } });
    doc.image(qr, M, ly, { width: 80, height: 80 });
    text('UPI ID:', M + 92, ly + 14, { size: 8.5, color: C.muted });
    text(co.upiId, M + 92, ly + 27, { size: 9, font: 'm', width: leftW - 92 });
    text('Scan with any UPI app', M + 92, ly + 44, { size: 7.5, color: C.muted });
    if (!isQuote && balance > 0) text(`to pay ${money(balance)}`, M + 92, ly + 55, { size: 7.5, color: C.muted });
    ly += 88;
  }

  // ---- right
  let ry2 = topY;
  for (const [l, v] of rows) {
    text(l, rx, ry2, { size: 8.5, width: rw * 0.55, color: C.text });
    text(v, rx, ry2, { size: 8.5, width: rw, align: 'right' });
    ry2 += 15;
  }
  ry2 += 2;
  hline(rx, rx + rw, ry2, C.dark, 0.9);
  ry2 += 6;
  doc.rect(rx, ry2 - 2, rw, 20).fill(C.band);
  text('Total Amount', rx + 6, ry2 + 2, { size: 10, font: 'b', color: C.dark });
  text(money(inv.grandTotal), rx, ry2 + 2, { size: 10, font: 'b', width: rw - 6, align: 'right', color: C.dark });
  ry2 += 24;
  if (!isQuote) {
    text('Received Amount', rx, ry2, { size: 8.5 });
    text(money(inv.amountPaid), rx, ry2, { size: 8.5, width: rw, align: 'right' });
    ry2 += 14;
    text('Balance Due', rx, ry2, { size: 9, font: 'b', color: balance > 0 ? C.danger : C.primary });
    text(money(Math.max(balance, 0)), rx, ry2, { size: 9, font: 'b', width: rw, align: 'right', color: balance > 0 ? C.danger : C.primary });
    ry2 += 18;
  }
  ry2 += 6;
  text('Total Amount (in words)', rx, ry2, { size: 8.5, font: 'b', width: rw, align: 'right' });
  ry2 += 13;
  text(words, rx, ry2, { size: 8.5, width: rw, align: 'right' });
  ry2 += wordsH;

  y = Math.max(ly, ry2) + 16;

  /* ---------------- HSN summary (tax invoices) ---------------- */
  if (!isQuote && co.showHsnSummary && inv.taxTotal > 0) {
    const summary = hsnSummary(items);
    const intra = inv.taxType !== 'inter';
    const hdr = intra
      ? ['HSN/SAC', 'Taxable Value', 'CGST Rate', 'CGST Amount', 'SGST Rate', 'SGST Amount', 'Total Tax']
      : ['HSN/SAC', 'Taxable Value', 'IGST Rate', 'IGST Amount', 'Total Tax'];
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
        text(v, hcols[i].x + 5, ry, { width: hcols[i].w - 10, align: i === 0 ? 'left' : 'right', size: 7.5, lineBreak: false, ...o })
      );

    ensureSpace(18 + (summary.length + 1) * 15 + 10);
    doc.rect(M, y, W, 18).fill(C.band);
    hrow(hdr, y + 5, { font: 'b', color: C.dark });
    y += 18;
    const rowVals = (s) => {
      const half = r2(s.taxAmount / 2);
      return intra
        ? [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate / 2)}%`, fmt(half), `${fmtQty(s.gstRate / 2)}%`, fmt(r2(s.taxAmount - half)), fmt(s.taxAmount)]
        : [s.hsn, fmt(s.taxableValue), `${fmtQty(s.gstRate)}%`, fmt(s.taxAmount), fmt(s.taxAmount)];
    };
    for (const s of summary) {
      hrow(rowVals(s), y + 4);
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
    y += 15;
    hline(M, M + W, y, C.dark, 0.9);
    y += 16;
  }

  /* ---------------- notes, terms, signature ---------------- */
  const tw2 = W * 0.6;
  const blocks = [];
  if (inv.notes) blocks.push(['NOTES', inv.notes]);
  if (inv.terms) blocks.push(['TERMS AND CONDITIONS', inv.terms]);
  const blocksH = blocks.reduce((s, [, body]) => s + 15 + height(body, tw2, 8) + 10, 0);
  ensureSpace(Math.max(blocksH, 90));

  const startY = y;
  for (const [title, body] of blocks) {
    text(title, M, y, { size: 8.5, font: 'b', characterSpacing: 0.6 });
    y += 14;
    text(body, M, y, { size: 8, width: tw2, color: C.text, lineGap: 1 });
    y += height(body, tw2, 8, 'r', { lineGap: 1 }) + 10;
  }
  const sigW = 190;
  const sx = M + W - sigW;
  text(`For ${co.name || ''}`, sx, startY, { size: 8.5, font: 'b', width: sigW, align: 'right' });
  hline(sx + 40, M + W, startY + 62, C.muted, 0.6);
  text(co.signatoryName || 'Authorised Signatory', sx, startY + 66, { size: 8, color: C.muted, width: sigW, align: 'right' });
  if (co.signatoryName) text('Authorised Signatory', sx, startY + 77, { size: 7.5, color: C.muted, width: sigW, align: 'right' });
  y = Math.max(y, startY + 90);

  /* ---------------- footer on every page ---------------- */
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = doc.page.height - 32;
    hline(M, M + W, fy - 6, C.border, 0.6);
    text('This is a computer generated document.', M, fy, { size: 7, color: C.muted, lineBreak: false });
    text('Thank you for your business!', M, fy, { size: 7.5, font: 'm', color: C.primary, width: W, align: 'center', lineBreak: false });
    text(`Page ${i - range.start + 1} of ${range.count}`, M, fy, { size: 7, color: C.muted, width: W, align: 'right', lineBreak: false });
  }

  doc.end();
  return finished;
}
