import api from './api.js';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
  );

export const reviewService = {
  async getPropertyReviews(propertyId, params = {}, options = {}) {
    const { data } = await api.get(`/properties/${propertyId}/reviews`, {
      params: cleanParams(params),
      signal: options.signal,
    });
    return data;
  },

  async createPropertyReview(propertyId, payload) {
    const { data } = await api.post(`/properties/${propertyId}/reviews`, payload);
    return data;
  },

  async updateReview(reviewId, payload) {
    const { data } = await api.put(`/reviews/${reviewId}`, payload);
    return data;
  },

  async deleteReview(reviewId) {
    const { data } = await api.delete(`/reviews/${reviewId}`);
    return data;
  },

  async getAllReviews(params = {}, options = {}) {
    const { data } = await api.get('/reviews', {
      params: cleanParams(params),
      signal: options.signal,
    });
    return data;
  },
};
