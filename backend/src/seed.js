/**
 * Optional: adds a sample customer and resets company profile/products to defaults.
 *   npm run seed                      -> add default company/admin/products if missing
 *   npm run seed -- --sample          -> also add a sample customer
 *   npm run seed -- --reset           -> wipe ALL data and start fresh (careful!)
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { ensureDefaults } from './bootstrap.js';
import { Company, Counter, Customer, Invoice, Product, User } from './models/index.js';

const reset = process.argv.includes('--reset');

await connectDB();
if (reset) {
  await Promise.all([Company, Counter, Customer, Invoice, Product, User].map((M) => M.deleteMany({})));
  console.log('All data cleared');
}
await ensureDefaults();

if (process.argv.includes('--sample') && !(await Customer.exists({}))) {
  await Customer.create({
    name: 'Sample Customer',
    contactPerson: 'Mr. Patel',
    phone: '9999999999',
    address: { line1: 'Alkapuri', city: 'Vadodara', state: 'Gujarat', stateCode: '24', pincode: '390007' },
  });
  console.log('Added a sample customer');
}

await mongoose.disconnect();
console.log('Seed complete');
