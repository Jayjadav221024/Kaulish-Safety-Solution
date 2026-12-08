import bcrypt from 'bcryptjs';
import { Company, Product, User } from './models/index.js';

export const DEFAULT_COMPANY = {
  name: 'KUALISH SAFETY SOLUTION',
  tagline: 'Safety • Strength • Style',
  address: {
    line1: 'SBF 25, VIP View Complex, VIP Road',
    line2: 'Nr. B S Amit Nagar Bridge, Karelibaug',
    city: 'Vadodara',
    state: 'Gujarat',
    stateCode: '24',
    pincode: '390018',
  },
  gstin: '24ABFFK9083R1ZH',
  pan: 'ABFFK9083R',
  phone: '7600577191',
  altPhone: '9104237595',
  email: 'kaulishsafetysolution@gmail.com',
  invoicePrefix: 'KSS',
  quotationPrefix: 'KSS-QT',
  defaultDueDays: 15,
  quotationValidityDays: 15,
  defaultGstRate: 5,
  roundOff: true,
  terms: [
    '1. Goods once sold will not be taken back or exchanged.',
    '2. Interest @18% p.a. will be charged if payment is not made within the due date.',
    '3. All disputes are subject to Vadodara jurisdiction only.',
  ].join('\n'),
  quotationTerms: [
    '1. Prices are valid for 15 days from the quotation date.',
    '2. 50% advance along with the confirmed order, balance on completion.',
    '3. GST as applicable. Installation charges extra unless mentioned.',
  ].join('\n'),
};

export const DEFAULT_PRODUCTS = [
  { name: '40 MM GARWARE NET BLACK 10*30 MTR', hsn: '56081900', itemCode: 'BN-130', unit: 'KGS', rate: 590, gstRate: 5, description: 'Garware safety net, 40 mm mesh, black' },
  { name: '40 MM GARWARE NET WHITE 10*30 MTR', hsn: '56081900', itemCode: 'BN-129', unit: 'KGS', rate: 590, gstRate: 5, description: 'Garware safety net, 40 mm mesh, white' },
  { name: '25 MM GARWARE NET BLACK 10*30 MTR', hsn: '56081900', itemCode: 'BN-128', unit: 'KGS', rate: 590, gstRate: 5, description: 'Garware safety net, 25 mm mesh, black' },
];

/** Creates the company profile, first admin and starter products if the DB is empty. */
export async function ensureDefaults() {
  if (!(await Company.exists({}))) {
    await Company.create(DEFAULT_COMPANY);
    console.log('Created default company profile');
  }
  if (!(await User.exists({}))) {
    const email = process.env.ADMIN_EMAIL || 'admin@kualish.com';
    await User.create({
      name: process.env.ADMIN_NAME || 'Admin',
      email,
      password: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', 10),
      role: 'admin',
    });
    console.log(`Created admin user: ${email}`);
  }
  // Recovery: set ADMIN_RESET=true (with ADMIN_EMAIL + ADMIN_PASSWORD) and restart to force that
  // admin login to exist with that password. Remove ADMIN_RESET afterwards.
  if (process.env.ADMIN_RESET === 'true') {
    const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD || '';
    if (!email || password.length < 6) {
      console.warn('ADMIN_RESET ignored: set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 6 characters.');
    } else {
      const hash = await bcrypt.hash(password, 10);
      const existing = await User.findOne({ email });
      if (existing) {
        await User.updateOne({ _id: existing._id }, { $set: { password: hash, role: 'admin', isActive: true } });
      } else {
        await User.create({ name: process.env.ADMIN_NAME || 'Admin', email, password: hash, role: 'admin' });
      }
      console.warn(`ADMIN_RESET: admin login for ${email} has been set. Remove ADMIN_RESET from the environment now.`);
    }
  }

  if (!(await Product.exists({}))) {
    await Product.insertMany(DEFAULT_PRODUCTS);
    console.log('Added starter products');
  }
}
