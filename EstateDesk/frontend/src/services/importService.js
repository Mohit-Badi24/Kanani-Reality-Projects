import api from './api.js';

const cleanQueryParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== '' && value !== undefined && value !== null && value !== 'All'
    )
  );

export const importService = {
  async getSyncStatus(options = {}) {
    const { data } = await api.get('/imports/sync/status', {
      signal: options.signal,
    });
    return data;
  },

  async getImportSources(options = {}) {
    const { data } = await api.get('/imports/sources', {
      signal: options.signal,
    });
    return data;
  },

  async getSourceSyncStatus(slug, options = {}) {
    const { data } = await api.get(`/imports/sources/${encodeURIComponent(slug)}/status`, {
      signal: options.signal,
    });
    return data;
  },

  async updateSourceSchedule(slug, payload) {
    const { data } = await api.patch(`/imports/sources/${encodeURIComponent(slug)}/schedule`, payload);
    return data;
  },

  async triggerSync(payload) {
    const { data } = await api.post('/imports/sync/trigger', payload);
    return data;
  },

  async triggerVitalSpaceDryRun() {
    const { data } = await api.post('/imports/vital-space/dry-run', {});
    return data;
  },

  async getSyncRuns(params = {}, options = {}) {
    const { data } = await api.get('/imports/sync/runs', {
      params: cleanQueryParams(params),
      signal: options.signal,
    });
    return data;
  },

  async getImportedProperties(params = {}, options = {}) {
    const { data } = await api.get('/imports/properties', {
      params: cleanQueryParams(params),
      signal: options.signal,
    });
    return data;
  },

  async getPendingVerificationProperties(params = {}, options = {}) {
    const { data } = await api.get('/imports/properties/pending-verification', {
      params: cleanQueryParams(params),
      signal: options.signal,
    });
    return data;
  },

  async getImportedPropertyById(id, options = {}) {
    const { data } = await api.get(`/imports/properties/${encodeURIComponent(id)}`, {
      signal: options.signal,
    });
    return data;
  },

  async reviewImportedProperty(id, payload) {
    const { data } = await api.patch(`/imports/properties/${encodeURIComponent(id)}/review`, payload);
    return data;
  },

  async confirmImportedPropertyStatus(id, payload) {
    const { data } = await api.patch(`/imports/properties/${encodeURIComponent(id)}/status`, payload);
    return data;
  },

  async linkImportedProperty(id, payload) {
    const { data } = await api.post(`/imports/properties/${encodeURIComponent(id)}/link`, payload);
    return data;
  },

  async getImportHistory(params = {}, options = {}) {
    const { data } = await api.get('/imports/history', {
      params: cleanQueryParams(params),
      signal: options.signal,
    });
    return data;
  },
};
