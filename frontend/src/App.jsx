import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './context/AppContext';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Documents from './pages/Documents';
import DocumentForm from './pages/DocumentForm';
import DocumentView from './pages/DocumentView';
import Customers from './pages/Customers';
import Products from './pages/Products';
import Settings from './pages/Settings';

function Protected({ children }) {
  const { user, loading } = useApp();
  if (loading) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user, loading } = useApp();

  return (
    <Routes>
      <Route path="/login" element={!loading && user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        {['invoice', 'quotation'].map((type) => (
          <Route key={type} path={`/${type}s`}>
            <Route index element={<Documents key={type} type={type} />} />
            <Route path="new" element={<DocumentForm key={`${type}-new`} type={type} />} />
            <Route path=":id" element={<DocumentView key={`${type}-view`} type={type} />} />
            <Route path=":id/edit" element={<DocumentForm key={`${type}-edit`} type={type} />} />
          </Route>
        ))}
        <Route path="/customers" element={<Customers />} />
        <Route path="/products" element={<Products />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
