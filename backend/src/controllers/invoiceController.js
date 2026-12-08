import { Company, Customer, Invoice } from '../models/index.js';
import { HttpError, assertPermission } from '../middleware/index.js';
import { computeTotals, r2 } from '../utils/calc.js';
import { peekNextNumber, reserveNextNumber } from '../utils/numbering.js';
import { buildInvoicePdf } from '../pdf/invoicePdf.js';

const TYPES = ['invoice', 'quotation'];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function paymentStatus(doc) {
  if (doc.type === 'quotation') return doc.convertedTo ? 'converted' : 'open';
  const balance = r2(doc.grandTotal - doc.amountPaid);
  if (doc.grandTotal > 0 && balance <= 0) return 'paid';
  if (doc.amountPaid > 0) return 'partial';
  return 'unpaid';
}

const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + Number(days || 0));
  return d;
};

/** Validates input and builds the fields shared by create & update. */
async function buildDocument(body, company, type) {
  if (!body.customer) throw new HttpError(400, 'Please select a customer');
  const customer = await Customer.findById(body.customer);
  if (!customer) throw new HttpError(400, 'Selected customer no longer exists');

  const rawItems = (body.items || []).filter((i) => i && String(i.name || '').trim());
  if (!rawItems.length) throw new HttpError(400, 'Add at least one item');
  for (const [idx, it] of rawItems.entries()) {
    if (!(Number(it.qty) > 0)) throw new HttpError(400, `Item ${idx + 1}: quantity must be greater than 0`);
    if (Number(it.rate) < 0) throw new HttpError(400, `Item ${idx + 1}: rate cannot be negative`);
  }

  const date = body.date ? new Date(body.date) : new Date();
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Invalid date');

  const companyCode = company?.address?.stateCode || '';
  const pos = {
    state: body.placeOfSupply?.state || customer.address?.state || company?.address?.state || '',
    code: body.placeOfSupply?.code || customer.address?.stateCode || companyCode,
  };
  const intra = !pos.code || !companyCode || pos.code === companyCode;
  const applyRoundOff = body.applyRoundOff ?? company?.roundOff ?? true;

  const items = rawItems.map((it) => ({
    product: it.product || undefined,
    name: String(it.name).trim(),
    description: it.description || '',
    hsn: it.hsn || '',
    itemCode: it.itemCode || '',
    qty: it.qty,
    unit: it.unit || 'NOS',
    rate: it.rate,
    discount: it.discount || 0,
    gstRate: it.gstRate ?? 0,
  }));
  const totals = computeTotals(items, { intra, roundOff: applyRoundOff });

  const billTo = {
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    gstin: customer.gstin,
    address: customer.address?.toObject?.() || customer.address || {},
  };
  const shipSameAsBill = body.shipSameAsBill !== false;
  const shipTo = shipSameAsBill
    ? billTo
    : {
        name: body.shipTo?.name || customer.name,
        phone: body.shipTo?.phone || '',
        email: '',
        gstin: body.shipTo?.gstin || '',
        address: body.shipTo?.address || {},
      };

  let dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (!dueDate || Number.isNaN(dueDate.getTime())) {
    dueDate = addDays(date, type === 'quotation' ? company?.quotationValidityDays ?? 15 : company?.defaultDueDays ?? 15);
  }

  return {
    date,
    dueDate,
    customer: customer._id,
    billTo,
    shipTo,
    shipSameAsBill,
    placeOfSupply: pos,
    taxType: intra ? 'intra' : 'inter',
    applyRoundOff,
    notes: body.notes || '',
    terms: body.terms ?? (type === 'quotation' ? company?.quotationTerms : company?.terms) ?? '',
    ...totals,
  };
}

/* ---------------------------------------------------------------- */

export async function listInvoices(req, res) {
  const { type = 'invoice', status, q = '', from, to, customer } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  if (!TYPES.includes(type)) throw new HttpError(400, 'Invalid type');
  assertPermission(req.user, `${type}s:view`);

  const filter = { type };
  if (customer) filter.customer = customer;
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(new Date(to).setHours(23, 59, 59, 999));
  }
  if (q.trim()) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ number: rx }, { 'billTo.name': rx }, { 'billTo.phone': rx }];
  }

  // Summary for the filtered set (before status filter, so tabs show counts)
  const [summary] = await Invoice.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        total: { $sum: '$grandTotal' },
        paid: { $sum: '$amountPaid' },
        unpaid: { $sum: { $cond: [{ $eq: ['$status', 'unpaid'] }, 1, 0] } },
        partial: { $sum: { $cond: [{ $eq: ['$status', 'partial'] }, 1, 0] } },
        paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
        open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
        converted: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } },
        overdue: {
          $sum: {
            $cond: [
              { $and: [{ $in: ['$status', ['unpaid', 'partial']] }, { $lt: ['$dueDate', new Date()] }] },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  if (status === 'overdue') {
    filter.status = { $in: ['unpaid', 'partial'] };
    filter.dueDate = { $lt: new Date() };
  } else if (status) {
    filter.status = status;
  }

  const [rows, total] = await Promise.all([
    Invoice.find(filter)
      .select('-items -payments -terms -notes')
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Invoice.countDocuments(filter),
  ]);

  res.json({
    data: rows,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    summary: summary
      ? { ...summary, _id: undefined, outstanding: r2(summary.total - summary.paid) }
      : { count: 0, total: 0, paid: 0, outstanding: 0 },
  });
}

export async function nextNumber(req, res) {
  const type = TYPES.includes(req.query.type) ? req.query.type : 'invoice';
  assertPermission(req.user, `${type}s:create`);
  const company = await Company.findOne();
  res.json({ number: await peekNextNumber(type, req.query.date || new Date(), company) });
}

export async function getInvoice(req, res) {
  const doc = await Invoice.findById(req.params.id)
    .populate('convertedTo', 'number type')
    .populate('convertedFrom', 'number type');
  if (!doc) throw new HttpError(404, 'Document not found');
  assertPermission(req.user, `${doc.type}s:view`);
  res.json(doc);
}

export async function createInvoice(req, res) {
  const type = TYPES.includes(req.body?.type) ? req.body.type : 'invoice';
  assertPermission(req.user, `${type}s:create`);
  const company = await Company.findOne();
  const data = await buildDocument(req.body || {}, company, type);
  const number = await reserveNextNumber(type, data.date, company);

  const doc = new Invoice({ ...data, type, number, amountPaid: 0, createdBy: req.user._id, createdByName: req.user.name });
  doc.status = paymentStatus(doc);
  await doc.save();
  res.status(201).json(doc);
}

export async function updateInvoice(req, res) {
  const doc = await Invoice.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Document not found');
  assertPermission(req.user, `${doc.type}s:edit`);
  const company = await Company.findOne();
  const data = await buildDocument(req.body || {}, company, doc.type);
  doc.set(data);
  doc.status = paymentStatus(doc);
  await doc.save();
  res.json(doc);
}

export async function deleteInvoice(req, res) {
  const doc = await Invoice.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Document not found');
  assertPermission(req.user, `${doc.type}s:delete`);
  // unlink conversions
  if (doc.convertedFrom) {
    await Invoice.updateOne({ _id: doc.convertedFrom }, { $unset: { convertedTo: 1 }, $set: { status: 'open' } });
  }
  if (doc.convertedTo) await Invoice.updateOne({ _id: doc.convertedTo }, { $unset: { convertedFrom: 1 } });
  await doc.deleteOne();
  res.json({ message: `${doc.type === 'quotation' ? 'Quotation' : 'Invoice'} deleted` });
}

export async function addPayment(req, res) {
  const doc = await Invoice.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Invoice not found');
  assertPermission(req.user, 'payments:record');
  if (doc.type !== 'invoice') throw new HttpError(400, 'Payments can only be recorded on invoices');

  const amount = r2(req.body?.amount);
  if (!(amount > 0)) throw new HttpError(400, 'Enter a valid amount');
  const balance = r2(doc.grandTotal - doc.amountPaid);
  if (amount > balance + 0.009) throw new HttpError(400, `Amount is more than the balance due (${balance})`);

  doc.payments.push({
    amount,
    date: req.body.date ? new Date(req.body.date) : new Date(),
    mode: req.body.mode || 'Cash',
    reference: req.body.reference || '',
    note: req.body.note || '',
  });
  doc.amountPaid = r2(doc.payments.reduce((s, p) => s + p.amount, 0));
  doc.status = paymentStatus(doc);
  await doc.save();
  res.json(doc);
}

export async function deletePayment(req, res) {
  const doc = await Invoice.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Invoice not found');
  assertPermission(req.user, 'payments:delete');
  const payment = doc.payments.id(req.params.paymentId);
  if (!payment) throw new HttpError(404, 'Payment not found');
  payment.deleteOne();
  doc.amountPaid = r2(doc.payments.reduce((s, p) => s + p.amount, 0));
  doc.status = paymentStatus(doc);
  await doc.save();
  res.json(doc);
}

export async function convertToInvoice(req, res) {
  const quote = await Invoice.findById(req.params.id);
  if (!quote) throw new HttpError(404, 'Quotation not found');
  assertPermission(req.user, 'invoices:create');
  if (quote.type !== 'quotation') throw new HttpError(400, 'Only quotations can be converted');
  if (quote.convertedTo) throw new HttpError(400, 'This quotation is already converted to an invoice');

  const company = await Company.findOne();
  const date = new Date();
  const number = await reserveNextNumber('invoice', date, company);
  const src = quote.toObject({ virtuals: false });

  const invoice = new Invoice({
    ...src,
    _id: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    payments: [],
    amountPaid: 0,
    type: 'invoice',
    number,
    date,
    dueDate: addDays(date, company?.defaultDueDays ?? 15),
    terms: company?.terms || src.terms,
    convertedFrom: quote._id,
    convertedTo: undefined,
    createdBy: req.user._id,
    createdByName: req.user.name,
  });
  invoice.status = paymentStatus(invoice);
  await invoice.save();

  quote.convertedTo = invoice._id;
  quote.status = 'converted';
  await quote.save();
  res.status(201).json(invoice);
}

export async function duplicateInvoice(req, res) {
  const src = await Invoice.findById(req.params.id);
  if (!src) throw new HttpError(404, 'Document not found');
  assertPermission(req.user, `${src.type}s:create`);
  const company = await Company.findOne();
  const date = new Date();
  const number = await reserveNextNumber(src.type, date, company);
  const obj = src.toObject({ virtuals: false });
  const dueDays = src.type === 'quotation' ? company?.quotationValidityDays ?? 15 : company?.defaultDueDays ?? 15;

  const copy = new Invoice({
    ...obj,
    _id: undefined,
    createdAt: undefined,
    updatedAt: undefined,
    number,
    date,
    dueDate: addDays(date, dueDays),
    payments: [],
    amountPaid: 0,
    convertedFrom: undefined,
    convertedTo: undefined,
    createdBy: req.user._id,
    createdByName: req.user.name,
  });
  copy.status = paymentStatus(copy);
  await copy.save();
  res.status(201).json(copy);
}

export async function invoicePdf(req, res) {
  const doc = await Invoice.findById(req.params.id);
  if (!doc) throw new HttpError(404, 'Document not found');
  assertPermission(req.user, `${doc.type}s:view`);
  const company = await Company.findOne();
  const buffer = await buildInvoicePdf(doc, company);

  const filename = `${doc.type === 'quotation' ? 'Quotation' : 'Invoice'}_${doc.number.replace(/[^\w-]+/g, '-')}_${(doc.billTo?.name || '').replace(/[^\w]+/g, '_')}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${req.query.download ? 'attachment' : 'inline'}; filename="${filename}"`
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  res.send(buffer);
}
