import { api } from './api';

export const authService = {
  login: async (email, password) => {
    return await api.post('/auth/login', { email, password });
  },

  register: async (payload) => {
    return await api.post('/auth/register', payload);
  },

  getMe: async () => {
    return await api.get('/auth/me');
  },

  selectTenant: async (businessId) => {
    return await api.post('/auth/select-tenant', { businessId });
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('stockflow_access_token');
      localStorage.removeItem('stockflow_active_business_id');
    }
  },
};
