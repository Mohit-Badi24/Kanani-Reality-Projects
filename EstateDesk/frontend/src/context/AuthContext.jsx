import { useCallback, useEffect, useMemo, useState } from 'react';
import { clearCsrfToken, ensureCsrfToken, isCanceledError } from '../services/api';
import { authService } from '../services/authService';
import { AuthContext } from './authContextValue';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setUser(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const restoreSession = async () => {
      try {
        await ensureCsrfToken();
        const res = await authService.getMe({ signal: controller.signal });
        if (!active) return;
        setUser(res?.user || null);
      } catch (err) {
        if (!active || isCanceledError(err)) return;
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    restoreSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      clearSession();
    };
    window.addEventListener('estatedesk:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('estatedesk:auth-expired', handleAuthExpired);
  }, [clearSession]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setUser(data?.user || null);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setUser(data?.user || null);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local auth state even if the network/session already expired
    } finally {
      clearCsrfToken();
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
    }),
    [user, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
