/** Mirrors backend/src/utils/permissions.js */

export const PERMISSION_GROUPS = [
  { key: 'dashboard', label: 'Dashboard', description: 'Sales overview and reports', actions: [['view', 'View']] },
  { key: 'invoices', label: 'Invoices', description: 'GST tax invoices', actions: [['view', 'View'], ['create', 'Create'], ['edit', 'Edit'], ['delete', 'Delete']] },
  { key: 'quotations', label: 'Quotations', description: 'Estimates for customers', actions: [['view', 'View'], ['create', 'Create'], ['edit', 'Edit'], ['delete', 'Delete']] },
  { key: 'payments', label: 'Payments', description: 'Money received against invoices', actions: [['record', 'Record'], ['delete', 'Delete']] },
  { key: 'customers', label: 'Customers', description: 'Customer list and details', actions: [['view', 'View'], ['manage', 'Add / Edit / Delete']] },
  { key: 'products', label: 'Products', description: 'Products, rates and GST', actions: [['view', 'View'], ['manage', 'Add / Edit / Delete']] },
  { key: 'settings', label: 'Settings', description: 'Company profile, bank, PDF design', actions: [['manage', 'Manage']] },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.actions.map(([a]) => `${g.key}:${a}`));

const ALL_VIEW = ['dashboard:view', 'invoices:view', 'quotations:view', 'customers:view', 'products:view'];

export const ROLES = [
  { key: 'admin', label: 'Administrator', description: 'Full access, including users and settings', tone: 'violet', permissions: ALL_PERMISSIONS },
  { key: 'manager', label: 'Manager', description: 'Everything except company settings and users', tone: 'sky', permissions: ALL_PERMISSIONS.filter((p) => p !== 'settings:manage') },
  {
    key: 'billing', label: 'Billing Staff', description: 'Create invoices & quotations, record payments', tone: 'emerald',
    permissions: [...ALL_VIEW, 'invoices:create', 'invoices:edit', 'quotations:create', 'quotations:edit', 'payments:record', 'customers:manage'],
  },
  { key: 'accountant', label: 'Accountant', description: 'View everything, manage payments', tone: 'amber', permissions: [...ALL_VIEW, 'payments:record', 'payments:delete'] },
  { key: 'viewer', label: 'Viewer', description: 'Read-only access', tone: 'slate', permissions: ALL_VIEW },
  { key: 'custom', label: 'Custom', description: 'Pick exactly what this user can do', tone: 'rose', permissions: [] },
];

export const roleOf = (key) => ROLES.find((r) => r.key === key) || ROLES[ROLES.length - 1];

export const ROLE_BADGE = {
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  sky: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};
