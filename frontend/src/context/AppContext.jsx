import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { TOKEN_KEY, clearCache } from '../api/client';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return;
    }
    try {
      const [me, co] = await Promise.all([api.get('/auth/me'), api.get('/company')]);
      setUser(me.data.user);
      setCompany(co.data);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email, password) => {
    clearCache();
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
    const co = await api.get('/company');
    setCompany(co.data);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    clearCache();
    setUser(null);
    setCompany(null);
  };

  /** can('invoices:create') or can('invoices:create', 'invoices:edit') -> true if ANY is allowed */
  const can = useCallback(
    (...perms) => user?.role === 'admin' || perms.some((p) => (user?.permissions || []).includes(p)),
    [user]
  );
  const isAdmin = user?.role === 'admin';

  return (
    <AppContext.Provider value={{ user, setUser, company, setCompany, loading, login, logout, can, isAdmin }}>
      {children}
    </AppContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useApp = () => useContext(AppContext);
