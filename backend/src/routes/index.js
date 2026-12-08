import { Router } from 'express';
import { requireAdmin, requireAuth, requirePermission as can, validateId } from '../middleware/index.js';
import { Customer, Product } from '../models/index.js';
import * as auth from '../controllers/authController.js';
import * as company from '../controllers/companyController.js';
import * as inv from '../controllers/invoiceController.js';
import * as users from '../controllers/userController.js';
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

// everyone can read company details (needed to build invoices); only settings managers can change them
router.get('/company', company.getCompany);
router.put('/company', can('settings:manage'), company.updateCompany);

router.get('/dashboard', can('dashboard:view'), getDashboard);

/* ---------- users (admin panel) ---------- */
router.get('/users/meta', requireAdmin, users.meta);
router.get('/users', requireAdmin, users.listUsers);
router.post('/users', requireAdmin, users.createUser);
router.put('/users/:id', requireAdmin, validateId, users.updateUser);
router.put('/users/:id/password', requireAdmin, validateId, users.resetPassword);
router.delete('/users/:id', requireAdmin, validateId, users.deleteUser);

/* ---------- customers & products ----------
   Reading is allowed to anyone who can view the list OR build invoices/quotations (they need the pickers). */
const BILLERS = ['invoices:create', 'invoices:edit', 'quotations:create', 'quotations:edit'];

const customers = crud(Customer, {
  label: 'Customer',
  searchFields: ['name', 'phone', 'gstin', 'email', 'address.city'],
  allowed: ['name', 'contactPerson', 'phone', 'email', 'gstin', 'address', 'notes'],
});
const readCustomers = can('customers:view', 'customers:manage', ...BILLERS);
const manageCustomers = can('customers:manage', ...BILLERS); // billers may add a new customer while billing
router.get('/customers', readCustomers, customers.list);
router.post('/customers', manageCustomers, customers.create);
router.get('/customers/:id', validateId, readCustomers, customers.get);
router.put('/customers/:id', validateId, manageCustomers, customers.update);
router.delete('/customers/:id', validateId, can('customers:manage'), customers.remove);

const products = crud(Product, {
  label: 'Product',
  searchFields: ['name', 'hsn', 'itemCode'],
  allowed: ['name', 'description', 'hsn', 'itemCode', 'unit', 'rate', 'gstRate', 'isActive'],
});
const readProducts = can('products:view', 'products:manage', ...BILLERS);
router.get('/products', readProducts, products.list);
router.post('/products', can('products:manage'), products.create);
router.get('/products/:id', validateId, readProducts, products.get);
router.put('/products/:id', validateId, can('products:manage'), products.update);
router.delete('/products/:id', validateId, can('products:manage'), products.remove);

/* ---------- invoices & quotations (fine-grained checks inside the controller) ---------- */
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
