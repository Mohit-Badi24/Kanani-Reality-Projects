import api from './api.js';

export const favoriteService = {
  async getFavorites(options = {}) {
    const { data } = await api.get('/favorites', { signal: options.signal });
    return data;
  },

  async addFavorite(propertyId) {
    const { data } = await api.post(`/favorites/${propertyId}`);
    return data;
  },

  async removeFavorite(propertyId) {
    const { data } = await api.delete(`/favorites/${propertyId}`);
    return data;
  },

  async syncFavorites(propertyIds = []) {
    const { data } = await api.post('/favorites/sync', { propertyIds });
    return data;
  },
};
