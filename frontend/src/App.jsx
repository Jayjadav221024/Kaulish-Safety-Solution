import { Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useApp } from './context/AppContext';
import Layout from './components/Layout';
import { EmptyState, PageLoader } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Documents from './pages/Documents';
import DocumentForm from './pages/DocumentForm';
import DocumentView from './pages/DocumentView';
import Customers from './pages/Customers';
import Products from './pages/Products';
import Settings from './pages/Settings';
import Users from './pages/Users';
import Account from './pages/Account';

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

  return (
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
  );
}
