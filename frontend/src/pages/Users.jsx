import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  UserPlus, Pencil, Trash2, KeyRound, ShieldCheck, Users as UsersIcon, UserCheck, Search, Check, Eye, EyeOff, Lock,
} from 'lucide-react';
import api, { peek } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, ConfirmDialog, EmptyState, Input, Modal, PageHeader, PageLoader, Toggle } from '../components/ui';
import { errorMessage, formatDate } from '../utils/helpers';
import { ALL_PERMISSIONS, PERMISSION_GROUPS, ROLES, ROLE_BADGE, roleOf } from '../utils/permissions';

/** Make every user record safe to render, even if some fields are missing in the database. */
const normalizeUsers = (data) =>
  (Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : [])
    .filter(Boolean)
    .map((u) => ({
      ...u,
      name: String(u.name || u.email || 'Unnamed user'),
      email: String(u.email || ''),
      phone: u.phone || '',
      role: u.role || 'custom',
      permissions: Array.isArray(u.permissions) ? u.permissions : [],
      isActive: u.isActive !== false,
    }));

const sameSet = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x));
const roleForPermissions = (perms) => ROLES.find((r) => r.key !== 'custom' && r.key !== 'admin' && sameSet(r.permissions, perms))?.key || 'custom';

function RoleBadge({ role }) {
  const r = roleOf(role);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ${ROLE_BADGE[r.tone]}`}>
      {role === 'admin' && <ShieldCheck className="h-3 w-3" />}
      {r.label}
    </span>
  );
}

function PasswordInput({ label, value, onChange, hint, required = true }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label">{label} {required && <span className="text-red-500">*</span>}</label>
      <div className="relative">
        <input className="input pr-10" type={show ? 'text' : 'password'} required={required} minLength={6} value={value} onChange={onChange} autoComplete="new-password" />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Create / edit user modal                                            */
/* ------------------------------------------------------------------ */
function UserModal({ open, onClose, user, onSaved, isSelf }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      user
        ? { name: user.name || '', email: user.email || '', phone: user.phone || '', role: user.role || 'custom', permissions: Array.isArray(user.permissions) ? user.permissions : [] }
        : { name: '', email: '', phone: '', password: '', role: 'billing', permissions: roleOf('billing').permissions }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const isAdminRole = form.role === 'admin';
  const perms = isAdminRole ? ALL_PERMISSIONS : form.permissions || [];

  const pickRole = (key) => {
    const r = roleOf(key);
    setForm((f) => ({ ...f, role: key, permissions: key === 'custom' ? f.permissions : r.permissions }));
  };

  const toggle = (group, action) => {
    if (isAdminRole) return;
    const key = `${group.key}:${action}`;
    let next = new Set(perms);
    const viewKey = group.actions.some(([a]) => a === 'view') ? `${group.key}:view` : null;
    if (next.has(key)) {
      next.delete(key);
      // removing "view" removes everything else in the group
      if (key === viewKey) group.actions.forEach(([a]) => next.delete(`${group.key}:${a}`));
    } else {
      next.add(key);
      if (viewKey) next.add(viewKey); // any action implies view
    }
    next = [...next];
    setForm((f) => ({ ...f, permissions: next, role: roleForPermissions(next) }));
  };

  const toggleGroup = (group, on) => {
    if (isAdminRole) return;
    const keys = group.actions.map(([a]) => `${group.key}:${a}`);
    const next = on ? [...new Set([...perms, ...keys])] : perms.filter((p) => !keys.includes(p));
    setForm((f) => ({ ...f, permissions: next, role: roleForPermissions(next) }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { name: form.name, email: form.email, phone: form.phone, role: form.role, permissions: isAdminRole ? [] : form.permissions };
      const { data } = user ? await api.put(`/users/${user._id}`, body) : await api.post('/users', { ...body, password: form.password });
      toast.success(user ? 'User updated' : `User ${data.name} created`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={user ? `Edit ${user.name}` : 'Add new user'}
      subtitle={user ? 'Change details, role and access' : 'Create a login for a team member and choose what they can do'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="user-form" loading={saving}>{user ? 'Save changes' : 'Create user'}</Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-6">
        <section>
          <h4 className="mb-3 text-sm font-medium text-slate-900">Account details</h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Full name" required autoFocus value={form.name || ''} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Priya Shah" />
            <Input label="Mobile" value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
            <Input label="Login email" type="email" required value={form.email || ''} onChange={(e) => set('email', e.target.value)} placeholder="name@example.com" />
            {!user && (
              <PasswordInput label="Password" value={form.password || ''} onChange={(e) => set('password', e.target.value)} hint="At least 6 characters. Share it with the user securely." />
            )}
          </div>
        </section>

        <section>
          <h4 className="mb-3 text-sm font-medium text-slate-900">Role</h4>
          {isSelf && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">You are editing your own account — you can't remove your own administrator role here.</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {ROLES.map((r) => {
              const active = form.role === r.key;
              const disabled = isSelf && r.key !== 'admin';
              return (
                <button
                  key={r.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => pickRole(r.key)}
                  className={`relative rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    active ? 'border-brand-500 bg-brand-50/60 ring-4 ring-brand-500/10' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {active && <span className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white"><Check className="h-3 w-3" /></span>}
                  <p className="text-sm font-semibold text-ink">{r.label}</p>
                  <p className="mt-0.5 pr-5 text-xs leading-snug text-slate-500">{r.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-medium text-slate-900">Access permissions</h4>
            <span className="text-xs font-medium text-slate-500">{perms.length} of {ALL_PERMISSIONS.length} allowed</span>
          </div>
          {isAdminRole && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-xs font-medium text-violet-800">
              <Lock className="h-3.5 w-3.5" /> Administrators always have full access, including managing users.
            </p>
          )}
          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
            {PERMISSION_GROUPS.map((g) => {
              const keys = g.actions.map(([a]) => `${g.key}:${a}`);
              const allOn = keys.every((k) => perms.includes(k));
              return (
                <div key={g.key} className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center ${isAdminRole ? 'bg-slate-50/60' : ''}`}>
                  <div className="min-w-0 sm:w-48">
                    <p className="text-sm font-semibold text-ink">{g.label}</p>
                    <p className="text-xs text-slate-500">{g.description}</p>
                  </div>
                  <div className="flex flex-1 flex-wrap gap-2">
                    {g.actions.map(([a, text]) => {
                      const on = perms.includes(`${g.key}:${a}`);
                      return (
                        <button
                          key={a}
                          type="button"
                          disabled={isAdminRole}
                          onClick={() => toggle(g, a)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-default ${
                            on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'
                          }`}
                        >
                          {on && <Check className="h-3 w-3" />}
                          {text}
                        </button>
                      );
                    })}
                  </div>
                  {!isAdminRole && (
                    <button type="button" onClick={() => toggleGroup(g, !allOn)} className="self-start text-xs font-semibold text-brand-700 hover:underline sm:self-center">
                      {allOn ? 'Clear' : 'All'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Reset password modal                                                */
/* ------------------------------------------------------------------ */
function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => setPassword(''), [user]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put(`/users/${user._id}/password`, { password });
      toast.success(data.message);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      size="sm"
      title="Reset password"
      subtitle={user && `Set a new password for ${user.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="reset-form" loading={saving}>Reset password</Button>
        </>
      }
    >
      <form id="reset-form" onSubmit={submit}>
        <PasswordInput label="New password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 6 characters" />
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function Users() {
  const { user: me } = useApp();
  const [list, setList] = useState(() => (peek('/users') ? normalizeUsers(peek('/users')) : null));
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | user
  const [resetting, setResetting] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/users').then((r) => setList(normalizeUsers(r.data))).catch((e) => toast.error(errorMessage(e)));
  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!list) return [];
    return s ? list.filter((u) => [u.name, u.email, u.phone, roleOf(u.role).label].some((v) => String(v || '').toLowerCase().includes(s))) : list;
  }, [list, q]);

  const toggleActive = async (u, isActive) => {
    try {
      await api.put(`/users/${u._id}`, { isActive });
      toast.success(isActive ? `${u.name} can log in again` : `${u.name} has been disabled`);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/users/${deleting._id}`);
      toast.success('User deleted');
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!list) return <PageLoader />;

  const stats = [
    { label: 'Total users', value: list.length, icon: UsersIcon, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Active', value: list.filter((u) => u.isActive).length, icon: UserCheck, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Administrators', value: list.filter((u) => u.role === 'admin').length, icon: ShieldCheck, tone: 'bg-violet-50 text-violet-700' },
  ];

  return (
    <div>
      <PageHeader
        title="Users & Access"
        subtitle="Create logins for your team and control what each person can see and do"
        actions={<Button icon={UserPlus} onClick={() => setEditing('new')}>Add user</Button>}
      />

      <div className="mb-5 grid grid-cols-3 gap-3 sm:mb-6 sm:gap-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card flex min-w-0 flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${tone}`}><Icon className="h-4 w-4 sm:h-5 sm:w-5" /></span>
            <div className="min-w-0">
              <p className="text-xl font-semibold text-ink sm:text-2xl">{value}</p>
              <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder="Search name, email or role…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {filtered.length ? (
          <>
          <ul className="divide-y divide-slate-100 md:hidden">
            {filtered.map((u) => {
              const isSelf = u._id === me?.id;
              return (
                <li key={u._id} className={`px-4 py-3.5 ${u.isActive ? '' : 'opacity-60'}`}>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                      {u.name.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {u.name} {isSelf && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">YOU</span>}
                      </p>
                      <p className="truncate text-xs text-slate-500">{u.email}</p>
                    </div>
                    <div className="flex shrink-0">
                      <button title="Edit access" onClick={() => setEditing(u)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"><Pencil className="h-4 w-4" /></button>
                      <button title="Reset password" onClick={() => setResetting(u)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"><KeyRound className="h-4 w-4" /></button>
                      {!isSelf && <button title="Delete user" onClick={() => setDeleting(u)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-[52px]">
                    <div className="flex items-center gap-2">
                      <RoleBadge role={u.role} />
                      <span className="text-[11px] text-slate-400">{u.lastLoginAt ? `Last login ${formatDate(u.lastLoginAt)}` : 'Never logged in'}</span>
                    </div>
                    {!isSelf && <Toggle checked={u.isActive} onChange={(v) => toggleActive(u, v)} label={<span className="text-xs">{u.isActive ? 'Active' : 'Disabled'}</span>} />}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="th">User</th>
                  <th className="th">Role</th>
                  <th className="th">Access</th>
                  <th className="th">Last login</th>
                  <th className="th">Status</th>
                  <th className="th w-32" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => {
                  const isSelf = u._id === me?.id;
                  return (
                    <tr key={u._id} className={`hover:bg-slate-50/70 ${u.isActive ? '' : 'opacity-60'}`}>
                      <td className="td">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                            {u.name.charAt(0).toUpperCase() || '?'}
                          </div>
                          <div>
                            <p className="font-semibold text-ink">
                              {u.name} {isSelf && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">YOU</span>}
                            </p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="td"><RoleBadge role={u.role} /></td>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(u.permissions.length / ALL_PERMISSIONS.length) * 100}%` }} />
                          </div>
                          <span className="text-xs font-semibold text-slate-500">{u.role === 'admin' ? 'Full' : `${u.permissions.length}/${ALL_PERMISSIONS.length}`}</span>
                        </div>
                      </td>
                      <td className="td text-xs">{u.lastLoginAt ? formatDate(u.lastLoginAt) : <span className="text-slate-400">Never</span>}</td>
                      <td className="td">
                        {isSelf ? (
                          <span className="text-xs font-semibold text-emerald-700">Active</span>
                        ) : (
                          <Toggle checked={u.isActive} onChange={(v) => toggleActive(u, v)} label={<span className="text-xs">{u.isActive ? 'Active' : 'Disabled'}</span>} />
                        )}
                      </td>
                      <td className="td">
                        <div className="flex justify-end gap-1">
                          <button title="Edit access" onClick={() => setEditing(u)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-700"><Pencil className="h-4 w-4" /></button>
                          <button title="Reset password" onClick={() => setResetting(u)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-700"><KeyRound className="h-4 w-4" /></button>
                          {!isSelf && (
                            <button title="Delete user" onClick={() => setDeleting(u)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <EmptyState icon={UsersIcon} title="No users found" description="Try another search." />
        )}
      </div>

      <UserModal
        open={!!editing}
        user={editing && editing !== 'new' ? editing : null}
        isSelf={editing && editing !== 'new' && editing._id === me?.id}
        onClose={() => setEditing(null)}
        onSaved={load}
      />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete ${deleting?.name}?`}
        message="They will no longer be able to log in. Invoices they created are kept. Tip: you can disable a user instead of deleting."
      />
    </div>
  );
}
