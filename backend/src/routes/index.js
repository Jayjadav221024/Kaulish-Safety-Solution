import { Router } from 'express';
import { requireAuth, validateId } from '../middleware/index.js';
import { Customer, Product } from '../models/index.js';
import * as auth from '../controllers/authController.js';
import * as company from '../controllers/companyController.js';
import * as inv from '../controllers/invoiceController.js';
import { getDashboard } from '../controllers/dashboardController.js';
import { crud } from '../controllers/crudFactory.js';

const router = Router();

/* ---------- public ---------- */
router.get('/health', (req, res) => res.json({ ok: true }));
router.post('/auth/login', auth.login);

/* ---------- protected ---------- */
router.use(requireAuth);

router.get('/auth/me', auth.me);
router.put('/auth/profile', auth.updateProfile);
router.put('/auth/password', auth.changePassword);

router.get('/company', company.getCompany);
router.put('/company', company.updateCompany);

router.get('/dashboard', getDashboard);

const customers = crud(Customer, {
  label: 'Customer',
  searchFields: ['name', 'phone', 'gstin', 'email', 'address.city'],
  allowed: ['name', 'contactPerson', 'phone', 'email', 'gstin', 'address', 'notes'],
});
router.get('/customers', customers.list);
router.post('/customers', customers.create);
router.get('/customers/:id', validateId, customers.get);
router.put('/customers/:id', validateId, customers.update);
router.delete('/customers/:id', validateId, customers.remove);

const products = crud(Product, {
  label: 'Product',
  searchFields: ['name', 'hsn', 'itemCode'],
  allowed: ['name', 'description', 'hsn', 'itemCode', 'unit', 'rate', 'gstRate', 'isActive'],
});
router.get('/products', products.list);
router.post('/products', products.create);
router.get('/products/:id', validateId, products.get);
router.put('/products/:id', validateId, products.update);
router.delete('/products/:id', validateId, products.remove);

router.get('/invoices', inv.listInvoices);
router.get('/invoices/next-number', inv.nextNumber);
router.post('/invoices', inv.createInvoice);
router.get('/invoices/:id', validateId, inv.getInvoice);
router.put('/invoices/:id', validateId, inv.updateInvoice);
router.delete('/invoices/:id', validateId, inv.deleteInvoice);
router.get('/invoices/:id/pdf', validateId, inv.invoicePdf);
router.post('/invoices/:id/payments', validateId, inv.addPayment);
router.delete('/invoices/:id/payments/:paymentId', validateId, inv.deletePayment);
router.post('/invoices/:id/convert', validateId, inv.convertToInvoice);
router.post('/invoices/:id/duplicate', validateId, inv.duplicateInvoice);

export default router;
