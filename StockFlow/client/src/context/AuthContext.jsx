import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';
import { getApiErrorMessage } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [activeBusiness, setActiveBusiness] = useState(null);
  const [role, setRole] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [allMemberships, setAllMemberships] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Check existing session on application boot
  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem('stockflow_access_token');
    if (!token) {
      setIsLoading(false);
      return;
    }

    try {
      const response = await authService.getMe();
      const data = response.data;
      setUser(data.user);
      setActiveBusiness(data.activeMembership?.businessId || null);
      setRole(data.activeMembership?.role || null);
      setPermissions(data.permissions || []);
      setAllMemberships(data.allMemberships || []);
    } catch {
      localStorage.removeItem('stockflow_access_token');
      localStorage.removeItem('stockflow_active_business_id');
      setUser(null);
      setActiveBusiness(null);
      setRole(null);
      setPermissions([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Login handler
  const login = async (email, password) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const response = await authService.login(email, password);
      const data = response.data;

      localStorage.setItem('stockflow_access_token', data.accessToken);
      if (data.activeMembership?.businessId?._id) {
        localStorage.setItem(
          'stockflow_active_business_id',
          data.activeMembership.businessId._id
        );
      }

      setUser(data.user);
      setActiveBusiness(data.activeMembership?.businessId || null);
      setRole(data.activeMembership?.role || null);
      setAllMemberships(data.memberships || []);

      return data;
    } catch (err) {
      const message = getApiErrorMessage(err);
      setAuthError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Register handler
  const register = async (payload) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const response = await authService.register(payload);
      const data = response.data;

      localStorage.setItem('stockflow_access_token', data.accessToken);
      if (data.business?._id) {
        localStorage.setItem('stockflow_active_business_id', data.business._id);
      }

      setUser(data.user);
      setActiveBusiness(data.business);
      setRole(data.membership?.role || 'OWNER');

      return data;
    } catch (err) {
      const message = getApiErrorMessage(err);
      setAuthError(message);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Logout handler
  const logout = async () => {
    setIsLoading(true);
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setActiveBusiness(null);
      setRole(null);
      setPermissions([]);
      setAllMemberships([]);
      setIsLoading(false);
    }
  };

  // Switch Active Business Context
  const switchBusiness = async (businessId) => {
    setIsLoading(true);
    try {
      const response = await authService.selectTenant(businessId);
      const data = response.data;
      localStorage.setItem('stockflow_access_token', data.accessToken);
      localStorage.setItem('stockflow_active_business_id', businessId);
      await checkAuth();
    } catch (err) {
      const message = getApiErrorMessage(err);
      throw new Error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const hasPermission = useCallback(
    (perm) => {
      if (!role && !user) return false;
      if (role === 'OWNER' || role === 'ADMIN') return true;
      return Array.isArray(permissions) && permissions.includes(perm);
    },
    [role, user, permissions]
  );

  const value = {
    user,
    activeBusiness,
    role,
    permissions,
    allMemberships,
    isAuthenticated: !!user,
    isLoading,
    authError,
    login,
    register,
    logout,
    switchBusiness,
    hasPermission,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
