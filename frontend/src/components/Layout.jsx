import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ReceiptText, FileText, Users, Package, Settings, LogOut, Menu, X, Plus, ShieldCheck,
  ChevronDown, UserRound, ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { roleOf } from '../utils/permissions';

const SECTIONS = [
  { title: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: 'dashboard:view' }] },
  {
    title: 'Sales',
    items: [
      { to: '/invoices', label: 'Invoices', icon: ReceiptText, perm: 'invoices:view' },
      { to: '/quotations', label: 'Quotations', icon: FileText, perm: 'quotations:view' },
    ],
  },
  {
    title: 'Manage',
    items: [
      { to: '/customers', label: 'Customers', icon: Users, perm: 'customers:view' },
      { to: '/products', label: 'Products', icon: Package, perm: 'products:view' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'Users & Access', icon: ShieldCheck, admin: true },
      { to: '/settings', label: 'Settings', icon: Settings, perm: 'settings:manage' },
    ],
  },
];

export function BrandMark({ company, size = 'h-10 w-10', dark = false }) {
  if (company?.logo) {
    return <img src={company.logo} alt="logo" className={`${size} rounded-xl bg-white object-contain p-0.5`} />;
  }
  return (
    <div
      className={`${size} flex shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${
        dark ? 'bg-white text-brand-800' : 'bg-gradient-to-br from-brand-600 to-brand-800 text-white'
      }`}
    >
      KS
    </div>
  );
}

function useOutsideClose(open, setOpen) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open, setOpen]);
  return ref;
}

const PAGE_TITLES = [
  [/^\/$/, 'Dashboard'],
  [/^\/invoices\/new/, 'Invoices', 'New invoice'],
  [/^\/invoices\/.+\/edit/, 'Invoices', 'Edit'],
  [/^\/invoices\/.+/, 'Invoices', 'Details'],
  [/^\/invoices/, 'Invoices'],
  [/^\/quotations\/new/, 'Quotations', 'New quotation'],
  [/^\/quotations\/.+\/edit/, 'Quotations', 'Edit'],
  [/^\/quotations\/.+/, 'Quotations', 'Details'],
  [/^\/quotations/, 'Quotations'],
  [/^\/customers/, 'Customers'],
  [/^\/products/, 'Products'],
  [/^\/users/, 'Users & Access'],
  [/^\/settings/, 'Settings'],
];

export default function Layout() {
  const { user, company, logout, can, isAdmin } = useApp();
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const createRef = useOutsideClose(createOpen, setCreateOpen);
  const userRef = useOutsideClose(userOpen, setUserOpen);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpen(false);
    setCreateOpen(false);
    setUserOpen(false);
  }, [location.pathname]);

  const allowed = (item) => (item.admin ? isAdmin : can(item.perm));
  const sections = SECTIONS.map((s) => ({ ...s, items: s.items.filter(allowed) })).filter((s) => s.items.length);
  const [, crumb, sub] = PAGE_TITLES.find(([rx]) => rx.test(location.pathname)) || [];
  const role = roleOf(user?.role);
  const createItems = [
    can('invoices:create') && { to: '/invoices/new', label: 'Tax invoice', hint: 'Bill a customer', icon: ReceiptText },
    can('quotations:create') && { to: '/quotations/new', label: 'Quotation', hint: 'Send an estimate', icon: FileText },
  ].filter(Boolean);

  const sidebar = (
    <div className="relative flex h-full flex-col overflow-hidden bg-brand-950 text-white">
      {/* decorative glow */}
      <div className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-brand-500/25 blur-3xl" />
      <div className="pointer-events-none absolute bottom-10 -right-24 h-56 w-56 rounded-full bg-accent-400/10 blur-3xl" />

      <Link to="/" className="relative flex items-center gap-3 px-5 pt-6 pb-5">
        <BrandMark company={company} dark />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-extrabold tracking-wide">{company?.name || 'KUALISH'}</p>
          <p className="truncate text-[11px] font-medium text-brand-300">{company?.tagline || 'Billing'}</p>
        </div>
      </Link>

      <nav className="relative flex-1 space-y-6 overflow-y-auto px-3 py-2">
        {sections.map((s) => (
          <div key={s.title}>
            <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.14em] text-white/35 uppercase">{s.title}</p>
            <div className="space-y-0.5">
              {s.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition ${
                      isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-accent-400" />}
                      <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-accent-300' : 'text-white/45 group-hover:text-white/80'}`} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative m-3 rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-accent-300 to-brand-400 text-sm font-extrabold text-brand-950">
            {user?.name?.[0]?.toUpperCase() || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold">{user?.name}</p>
            <p className="truncate text-[11px] text-white/50">{role.label}</p>
          </div>
          <button onClick={logout} title="Log out" className="rounded-lg p-2 text-white/50 transition hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-2xl">
            <button onClick={() => setOpen(false)} className="absolute top-6 right-3 z-10 rounded-lg p-1.5 text-white/60 hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* top bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-white lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden font-medium text-slate-400 sm:inline">{company?.name ? 'Kualish' : 'Home'}</span>
              <ChevronRight className="hidden h-4 w-4 text-slate-300 sm:inline" />
              <span className="truncate font-bold text-ink">{crumb || 'Dashboard'}</span>
              {sub && (
                <>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                  <span className="truncate font-medium text-slate-500">{sub}</span>
                </>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              {createItems.length > 0 && (
                <div ref={createRef} className="relative">
                  <button
                    onClick={() => setCreateOpen((o) => !o)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white shadow-sm shadow-brand-900/20 transition hover:bg-brand-800"
                  >
                    <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Create</span>
                    <ChevronDown className={`hidden h-4 w-4 transition sm:block ${createOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {createOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-pop">
                      {createItems.map(({ to, label, hint, icon: Icon }) => (
                        <button key={to} onClick={() => navigate(to)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-brand-50">
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon className="h-[18px] w-[18px]" /></span>
                          <span>
                            <span className="block text-sm font-bold text-ink">{label}</span>
                            <span className="block text-xs text-slate-500">{hint}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={userRef} className="relative">
                <button onClick={() => setUserOpen((o) => !o)} className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-white">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800">
                    {user?.name?.[0]?.toUpperCase()}
                  </span>
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </button>
                {userOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-pop">
                    <div className="px-3 py-2.5">
                      <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
                      <p className="truncate text-xs text-slate-500">{user?.email}</p>
                      <span className="mt-2 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">{role.label}</span>
                    </div>
                    <div className="my-1 h-px bg-slate-100" />
                    <button onClick={() => navigate('/account')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <UserRound className="h-4 w-4 text-slate-400" /> My account
                    </button>
                    {can('settings:manage') && (
                      <button onClick={() => navigate('/settings')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        <Settings className="h-4 w-4 text-slate-400" /> Company settings
                      </button>
                    )}
                    <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
