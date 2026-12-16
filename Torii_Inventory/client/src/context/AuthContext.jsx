import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { adminApi } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkSession = useCallback(async () => {
    const token = localStorage.getItem('torii_admin_token');
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const data = await adminApi.me();
      setAdmin(data.admin);
    } catch {
      localStorage.removeItem('torii_admin_token');
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = async (email, password) => {
    const data = await adminApi.login({ email, password });
    localStorage.setItem('torii_admin_token', data.token);
    setAdmin(data.admin);
    return data.admin;
  };

  const logout = async () => {
    try {
      await adminApi.logout();
    } catch {
      // ignore
    }
    localStorage.removeItem('torii_admin_token');
    setAdmin(null);
  };

  const isLoggedIn = Boolean(admin);
  const isAdmin = Boolean(admin && ['admin', 'superadmin'].includes(admin.role));

  return (
    <AuthContext.Provider
      value={{
        admin,
        isLoggedIn,
        isAdmin,
        isAuthenticated: isAdmin,
        loading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
