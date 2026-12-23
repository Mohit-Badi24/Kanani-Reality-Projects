import api from './api.js';

export const userService = {
  async getAllUsers(params = {}, options = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    );
    const { data } = await api.get('/users', {
      params: cleanParams,
      signal: options.signal,
    });
    return data;
  },
};
