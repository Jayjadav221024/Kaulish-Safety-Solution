import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { TOKEN_KEY, clearCache, peek, prefetch } from '../api/client';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  // If we were logged in before, start with the remembered user/company so the app opens instantly.
  const [user, setUser] = useState(() => peek('/auth/me')?.user || null);
  const [company, setCompany] = useState(() => peek('/company') || null);
  const [loading, setLoading] = useState(() => !!localStorage.getItem(TOKEN_KEY) && !peek('/auth/me'));

  const loadSession = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return;
    }
    // Ask for the dashboard at the same time as the session check instead of after it.
    prefetch('/dashboard');
    try {
      const [me, co] = await Promise.all([api.get('/auth/me'), api.get('/company')]);
      setUser(me.data.user);
      setCompany(co.data);
    } catch (err) {
      // Only a real "not logged in" ends the session; a slow/sleeping server must not log you out.
      if (err?.response?.status === 401) {
        setUser(null);
        setCompany(null);
      }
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
