import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ReceiptText, FileText, Users, Package, Settings, LogOut, Menu, X, Plus, ShieldCheck,
  ChevronDown, UserRound, ChevronRight, MoreHorizontal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { roleOf } from '../utils/permissions';
import { PageLoader } from './ui';
import ErrorBoundary from './ErrorBoundary';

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

export function BrandMark({ company, size = 'h-9 w-9' }) {
  if (company?.logo) {
    return <img src={company.logo} alt="logo" className={`${size} rounded-lg border border-slate-200 bg-white object-contain p-0.5`} />;
  }
  return (
    <div className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-brand-700 text-[13px] font-semibold text-white`}>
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

  // Start every new page at the top, instantly (no long smooth-scroll animation on navigation).
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);

  // Lock background scroll while the mobile drawer is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const allowed = (item) => (item.admin ? isAdmin : can(item.perm));
  const sections = SECTIONS.map((s) => ({ ...s, items: s.items.filter(allowed) })).filter((s) => s.items.length);
  const [, crumb, sub] = PAGE_TITLES.find(([rx]) => rx.test(location.pathname)) || [];
  const role = roleOf(user?.role);
  const createItems = [
    can('invoices:create') && { to: '/invoices/new', label: 'Tax invoice', hint: 'Bill a customer', icon: ReceiptText },
    can('quotations:create') && { to: '/quotations/new', label: 'Quotation', hint: 'Send an estimate', icon: FileText },
  ].filter(Boolean);

  // bottom tab bar on phones (hidden on create/edit screens, which have their own action bar)
  const tabs = [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true, perm: 'dashboard:view' },
    { to: '/invoices', label: 'Invoices', icon: ReceiptText, perm: 'invoices:view' },
    { to: '/quotations', label: 'Quotes', icon: FileText, perm: 'quotations:view' },
    { to: '/customers', label: 'Customers', icon: Users, perm: 'customers:view' },
  ].filter((t) => can(t.perm));
  const showTabs = !/\/(new|edit)$/.test(location.pathname);

  const sidebar = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <Link to="/" className="flex h-16 items-center gap-3 border-b border-slate-100 pr-12 pl-5 lg:pr-5">
        <BrandMark company={company} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink">{company?.name || 'KUALISH'}</p>
          <p className="truncate text-xs text-slate-500">{company?.tagline || 'Billing'}</p>
        </div>
      </Link>

      <nav className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 py-5">
        {sections.map((s) => (
          <div key={s.title}>
            <p className="mb-1 px-3 text-[11px] font-medium text-slate-400">{s.title}</p>
            <div className="space-y-0.5">
              {s.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${
                      isActive ? 'bg-brand-50 font-medium text-brand-800' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-brand-700' : 'text-slate-400 group-hover:text-slate-600'}`} strokeWidth={1.75} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[13px] font-semibold text-slate-700">
            {user?.name?.[0]?.toUpperCase() || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{role.label}</p>
          </div>
          <button onClick={logout} title="Log out" className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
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
          <div className="animate-fade-in absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <aside className="animate-slide-in-left absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl will-change-transform">
            <button onClick={() => setOpen(false)} className="absolute top-4 right-3 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* top bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 [transform:translateZ(0)]">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden font-medium text-slate-400 sm:inline">{company?.name ? 'Kualish' : 'Home'}</span>
              <ChevronRight className="hidden h-4 w-4 text-slate-300 sm:inline" />
              <span className="truncate font-medium text-ink">{crumb || 'Dashboard'}</span>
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
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-700 px-3.5 text-sm font-medium text-white transition hover:bg-brand-800"
                  >
                    <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Create</span>
                    <ChevronDown className={`hidden h-4 w-4 transition sm:block ${createOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {createOpen && (
                    <div className="animate-pop-in absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop">
                      {createItems.map(({ to, label, hint, icon: Icon }) => (
                        <button key={to} onClick={() => navigate(to)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-brand-50">
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon className="h-[18px] w-[18px]" /></span>
                          <span>
                            <span className="block text-sm font-medium text-ink">{label}</span>
                            <span className="block text-xs text-slate-500">{hint}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={userRef} className="relative">
                <button onClick={() => setUserOpen((o) => !o)} className="flex items-center gap-2 rounded-lg p-1 pr-2 transition hover:bg-slate-100">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                    {user?.name?.[0]?.toUpperCase()}
                  </span>
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </button>
                {userOpen && (
                  <div className="animate-pop-in absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop">
                    <div className="px-3 py-2.5">
                      <p className="truncate text-sm font-medium text-ink">{user?.name}</p>
                      <p className="truncate text-xs text-slate-500">{user?.email}</p>
                      <span className="mt-2 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">{role.label}</span>
                    </div>
                    <div className="my-1 h-px bg-slate-100" />
                    <button onClick={() => navigate('/account')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <UserRound className="h-4 w-4 text-slate-400" /> My account
                    </button>
                    {can('settings:manage') && (
                      <button onClick={() => navigate('/settings')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        <Settings className="h-4 w-4 text-slate-400" /> Company settings
                      </button>
                    )}
                    <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className={`mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 ${showTabs ? 'pb-24 lg:pb-8' : ''}`}>
          {/* keyed by path so each page fades in; Suspense keeps the shell visible while a page chunk loads */}
          <div key={location.pathname} className="animate-page-in">
            <ErrorBoundary key={location.pathname}>
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* mobile bottom navigation */}
      {showTabs && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-md">
            {tabs.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors ${isActive ? 'text-brand-700' : 'text-slate-500'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-brand-50' : ''}`}>
                      <Icon className="h-5 w-5" strokeWidth={isActive ? 2 : 1.75} />
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            ))}
            <button onClick={() => setOpen(true)} className="flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium text-slate-500">
              <span className="flex h-7 w-12 items-center justify-center"><MoreHorizontal className="h-5 w-5" strokeWidth={1.75} /></span>
              More
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
