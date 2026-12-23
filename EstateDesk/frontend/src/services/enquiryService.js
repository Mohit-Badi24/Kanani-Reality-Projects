import api from './api.js';

const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
  );

export const enquiryService = {
  async createEnquiry(payload) {
    const { data } = await api.post('/enquiries', payload);
    return data;
  },

  async getMyEnquiries(params = {}, options = {}) {
    const { data } = await api.get('/enquiries/mine', {
      params: cleanParams(params),
      signal: options.signal,
    });
    return data;
  },

  async getAllEnquiries(params = {}, options = {}) {
    const { data } = await api.get('/enquiries', {
      params: cleanParams(params),
      signal: options.signal,
    });
    return data;
  },

  async getEnquiryById(id, options = {}) {
    const { data } = await api.get(`/enquiries/${id}`, {
      signal: options.signal,
    });
    return data;
  },

  async updateEnquiryStatus(id, payload) {
    const { data } = await api.patch(`/enquiries/${id}/status`, payload);
    return data;
  },
};
