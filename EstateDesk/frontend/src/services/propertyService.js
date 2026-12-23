import api from './api.js';

const cleanQueryParams = (params = {}, options = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
  );
  if (options.fresh) {
    cleanParams._t = Date.now();
  }
  return cleanParams;
};

export const propertyService = {
  async getProperties(params = {}, options = {}) {
    const cleanParams = cleanQueryParams(params, options);
    const { data } = await api.get('/properties', {
      params: cleanParams,
      signal: options.signal,
    });
    return data;
  },

  async getAdminProperties(params = {}, options = {}) {
    const cleanParams = cleanQueryParams({ ...params, scope: 'admin' }, options);
    const { data } = await api.get('/properties', {
      params: cleanParams,
      signal: options.signal,
    });
    return data;
  },

  async getMyProperties(params = {}, options = {}) {
    const cleanParams = cleanQueryParams(params, options);
    const { data } = await api.get('/properties/mine', {
      params: cleanParams,
      signal: options.signal,
    });
    return data;
  },

  async getPropertyStats(options = {}) {
    const { data } = await api.get('/properties/stats', {
      params: options.fresh ? { _t: Date.now() } : undefined,
      signal: options.signal,
    });
    return data;
  },

  async getPropertyById(id, options = {}) {
    const { data } = await api.get(`/properties/${id}`, {
      params: options.fresh ? { _t: Date.now() } : undefined,
      signal: options.signal,
    });
    return data;
  },

  async createProperty(payload) {
    const { data } = await api.post('/properties', payload);
    return data;
  },

  async updateProperty(id, payload) {
    const { data } = await api.put(`/properties/${id}`, payload);
    return data;
  },

  async updatePropertyApproval(id, payload) {
    const { data } = await api.patch(`/properties/${id}/approval`, payload);
    return data;
  },

  async deleteProperty(id) {
    const { data } = await api.delete(`/properties/${id}`);
    return data;
  },
};
