import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { adminApi } from '../services/api';

const AuthContext = createContext(null);
const ADMIN_PROFILE_KEY = 'torii_admin_profile';

function readCachedProfile() {
  try {
    const token = localStorage.getItem('torii_admin_token');
    if (!token) return null;
    const raw = localStorage.getItem(ADMIN_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => readCachedProfile());
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('torii_admin_token') && !readCachedProfile()));

  const checkSession = useCallback(async () => {
    const token = localStorage.getItem('torii_admin_token');
    if (!token) {
      localStorage.removeItem(ADMIN_PROFILE_KEY);
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const data = await adminApi.me();
      setAdmin(data.admin);
      localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(data.admin));
    } catch {
      localStorage.removeItem('torii_admin_token');
      localStorage.removeItem(ADMIN_PROFILE_KEY);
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
    localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(data.admin));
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
    localStorage.removeItem(ADMIN_PROFILE_KEY);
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
