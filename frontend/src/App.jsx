import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useApp } from './context/AppContext';
import Layout from './components/Layout';
import { EmptyState, PageLoader } from './components/ui';

// Pages are split into separate chunks so the first load is fast; each is fetched on demand.
const pages = {
  Login: () => import('./pages/Login'),
  Dashboard: () => import('./pages/Dashboard'),
  Documents: () => import('./pages/Documents'),
  DocumentForm: () => import('./pages/DocumentForm'),
  DocumentView: () => import('./pages/DocumentView'),
  Customers: () => import('./pages/Customers'),
  Products: () => import('./pages/Products'),
  Settings: () => import('./pages/Settings'),
  Users: () => import('./pages/Users'),
  Account: () => import('./pages/Account'),
};
const Login = lazy(pages.Login);
const Dashboard = lazy(pages.Dashboard);
const Documents = lazy(pages.Documents);
const DocumentForm = lazy(pages.DocumentForm);
const DocumentView = lazy(pages.DocumentView);
const Customers = lazy(pages.Customers);
const Products = lazy(pages.Products);
const Settings = lazy(pages.Settings);
const Users = lazy(pages.Users);
const Account = lazy(pages.Account);

/** Warm up the remaining page chunks while the browser is idle, so navigation feels instant. */
function prefetchPages() {
  const run = () => Object.values(pages).forEach((load) => load().catch(() => {}));
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}

function Protected({ children }) {
  const { user, loading } = useApp();
  if (loading) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

function NoAccess() {
  return (
    <div className="card">
      <EmptyState icon={ShieldAlert} title="You don't have access to this page" description="Ask your administrator to give you permission." />
    </div>
  );
}

/** Renders children only if the user has one of the permissions (or is admin when admin=true). */
function Guard({ perm, admin, children }) {
  const { can, isAdmin } = useApp();
  const ok = admin ? isAdmin : can(...[].concat(perm));
  return ok ? children : <NoAccess />;
}

/** Landing page: dashboard if allowed, otherwise the first section the user can open. */
function Home() {
  const { can } = useApp();
  if (can('dashboard:view')) return <Dashboard />;
  const first = [
    ['invoices:view', '/invoices'],
    ['quotations:view', '/quotations'],
    ['customers:view', '/customers'],
    ['products:view', '/products'],
  ].find(([p]) => can(p));
  return first ? <Navigate to={first[1]} replace /> : <Navigate to="/account" replace />;
}

export default function App() {
  const { user, loading } = useApp();

  useEffect(() => {
    if (user) prefetchPages();
  }, [user]);

  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><PageLoader /></div>}>
    <Routes>
      <Route path="/login" element={!loading && user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Home />} />
        {['invoice', 'quotation'].map((type) => (
          <Route key={type} path={`/${type}s`}>
            <Route index element={<Guard perm={`${type}s:view`}><Documents key={type} type={type} /></Guard>} />
            <Route path="new" element={<Guard perm={`${type}s:create`}><DocumentForm key={`${type}-new`} type={type} /></Guard>} />
            <Route path=":id" element={<Guard perm={`${type}s:view`}><DocumentView key={`${type}-view`} type={type} /></Guard>} />
            <Route path=":id/edit" element={<Guard perm={`${type}s:edit`}><DocumentForm key={`${type}-edit`} type={type} /></Guard>} />
          </Route>
        ))}
        <Route path="/customers" element={<Guard perm="customers:view"><Customers /></Guard>} />
        <Route path="/products" element={<Guard perm="products:view"><Products /></Guard>} />
        <Route path="/settings" element={<Guard perm="settings:manage"><Settings /></Guard>} />
        <Route path="/users" element={<Guard admin><Users /></Guard>} />
        <Route path="/account" element={<Account />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
