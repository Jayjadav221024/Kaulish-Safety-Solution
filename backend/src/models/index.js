import mongoose from 'mongoose';
import { ROLES } from '../utils/permissions.js';

const { Schema, model } = mongoose;

/* ------------------------------------------------------------------ */
/* User                                                                */
/* ------------------------------------------------------------------ */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    phone: { type: String, default: '', trim: true },
    role: { type: String, enum: ROLES, default: 'billing' },
    permissions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
export const User = model('User', userSchema);

/* ------------------------------------------------------------------ */
/* Shared address shape                                                */
/* ------------------------------------------------------------------ */
const addressSchema = new Schema(
  {
    line1: { type: String, default: '', trim: true },
    line2: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    stateCode: { type: String, default: '', trim: true },
    pincode: { type: String, default: '', trim: true },
  },
  { _id: false }
);

/* ------------------------------------------------------------------ */
/* Company (single document holding business profile & settings)       */
/* ------------------------------------------------------------------ */
const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    address: { type: addressSchema, default: () => ({}) },
    gstin: { type: String, default: '', uppercase: true, trim: true },
    pan: { type: String, default: '', uppercase: true, trim: true },
    phone: { type: String, default: '' },
    altPhone: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    logo: { type: String, default: '' }, // data URL (png/jpeg)
    bank: {
      accountName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifsc: { type: String, default: '', uppercase: true },
      bankName: { type: String, default: '' },
      branch: { type: String, default: '' },
    },
    upiId: { type: String, default: '' },
    invoicePrefix: { type: String, default: 'KSS' },
    quotationPrefix: { type: String, default: 'QT' },
    defaultDueDays: { type: Number, default: 15 },
    quotationValidityDays: { type: Number, default: 15 },
    defaultGstRate: { type: Number, default: 5 },
    roundOff: { type: Boolean, default: true },
    showHsnSummary: { type: Boolean, default: false },
    pdfTheme: { type: String, default: '#166534' },
    terms: { type: String, default: '' },
    quotationTerms: { type: String, default: '' },
    signatoryName: { type: String, default: '' },
  },
  { timestamps: true }
);
export const Company = model('Company', companySchema);

/* ------------------------------------------------------------------ */
/* Customer                                                            */
/* ------------------------------------------------------------------ */
const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    gstin: { type: String, default: '', trim: true, uppercase: true },
    address: { type: addressSchema, default: () => ({}) },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);
customerSchema.index({ name: 'text', phone: 'text', gstin: 'text' });
export const Customer = model('Customer', customerSchema);

/* ------------------------------------------------------------------ */
/* Product                                                             */
/* ------------------------------------------------------------------ */
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    hsn: { type: String, default: '', trim: true },
    itemCode: { type: String, default: '', trim: true },
    unit: { type: String, default: 'NOS', trim: true },
    rate: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 5, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const Product = model('Product', productSchema);

/* ------------------------------------------------------------------ */
/* Invoice / Quotation                                                 */
/* ------------------------------------------------------------------ */
const lineItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    hsn: { type: String, default: '' },
    itemCode: { type: String, default: '' },
    qty: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'NOS' },
    rate: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0, max: 100 }, // percent
    gstRate: { type: Number, default: 0, min: 0 },
    grossAmount: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    taxableValue: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
  },
  { _id: false }
);

const paymentSchema = new Schema(
  {
    date: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: 0.01 },
    mode: { type: String, default: 'Cash' },
    reference: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

const partySnapshotSchema = new Schema(
  {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    gstin: { type: String, default: '' },
    address: { type: addressSchema, default: () => ({}) },
  },
  { _id: false }
);

const invoiceSchema = new Schema(
  {
    type: { type: String, enum: ['invoice', 'quotation'], required: true },
    number: { type: String, required: true },
    date: { type: Date, required: true },
    dueDate: { type: Date },
    customer: { type: Schema.Types.ObjectId, ref: 'Customer' },
    billTo: { type: partySnapshotSchema, default: () => ({}) },
    shipTo: { type: partySnapshotSchema, default: () => ({}) },
    shipSameAsBill: { type: Boolean, default: true },
    placeOfSupply: {
      state: { type: String, default: '' },
      code: { type: String, default: '' },
    },
    taxType: { type: String, enum: ['intra', 'inter'], default: 'intra' },
    items: { type: [lineItemSchema], default: [] },
    grossTotal: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    taxableTotal: { type: Number, default: 0 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    igst: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    applyRoundOff: { type: Boolean, default: true },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 },
    payments: { type: [paymentSchema], default: [] },
    status: {
      type: String,
      enum: ['unpaid', 'partial', 'paid', 'open', 'converted'],
      default: 'unpaid',
    },
    notes: { type: String, default: '' },
    terms: { type: String, default: '' },
    convertedFrom: { type: Schema.Types.ObjectId, ref: 'Invoice' },
    convertedTo: { type: Schema.Types.ObjectId, ref: 'Invoice' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);
invoiceSchema.index({ type: 1, number: 1 }, { unique: true });
invoiceSchema.index({ type: 1, date: -1 });
invoiceSchema.virtual('balance').get(function () {
  return Math.round(((this.grandTotal || 0) - (this.amountPaid || 0)) * 100) / 100;
});
export const Invoice = model('Invoice', invoiceSchema);

/* ------------------------------------------------------------------ */
/* Counter (for sequential document numbers)                           */
/* ------------------------------------------------------------------ */
const counterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});
export const Counter = model('Counter', counterSchema);
