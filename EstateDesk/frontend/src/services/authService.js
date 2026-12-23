import api, { setCsrfToken } from './api.js';

export const authService = {
  async fetchCsrfToken(options = {}) {
    const { data } = await api.get('/auth/csrf', { signal: options.signal });
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    return data;
  },

  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    return data;
  },

  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    return data;
  },

  async refresh() {
    const { data } = await api.post('/auth/refresh');
    if (data?.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    return data;
  },

  async logout() {
    const { data } = await api.post('/auth/logout');
    return data;
  },

  async getMe(options = {}) {
    const { data } = await api.get('/auth/me', { signal: options.signal });
    return data;
  },
};
