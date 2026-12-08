/**
 * Access control. Admins can do everything; other users get a list of
 * permission keys ("module:action"). Kept in sync with frontend/src/utils/permissions.js
 */
export const PERMISSIONS = [
  'dashboard:view',
  'invoices:view', 'invoices:create', 'invoices:edit', 'invoices:delete',
  'quotations:view', 'quotations:create', 'quotations:edit', 'quotations:delete',
  'payments:record', 'payments:delete',
  'customers:view', 'customers:manage',
  'products:view', 'products:manage',
  'settings:manage',
];

export const ROLES = ['admin', 'manager', 'billing', 'accountant', 'viewer', 'custom'];

const ALL_VIEW = ['dashboard:view', 'invoices:view', 'quotations:view', 'customers:view', 'products:view'];

export const ROLE_PRESETS = {
  admin: PERMISSIONS,
  manager: PERMISSIONS.filter((p) => p !== 'settings:manage'),
  billing: [
    ...ALL_VIEW,
    'invoices:create', 'invoices:edit', 'quotations:create', 'quotations:edit',
    'payments:record', 'customers:manage',
  ],
  accountant: [...ALL_VIEW, 'payments:record', 'payments:delete'],
  viewer: ALL_VIEW,
};

export const cleanPermissions = (list = []) => [...new Set(list)].filter((p) => PERMISSIONS.includes(p));

export function effectivePermissions(user) {
  if (!user) return [];
  if (user.role === 'admin') return PERMISSIONS;
  return cleanPermissions(user.permissions);
}

export const hasPermission = (user, perm) => user?.role === 'admin' || (user?.permissions || []).includes(perm);
