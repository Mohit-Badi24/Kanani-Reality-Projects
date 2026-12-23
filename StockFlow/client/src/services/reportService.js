import { api } from './api';

export const reportService = {
  getSalesSummary: async (params = {}) => {
    return await api.get('/reports/summary', { params });
  },

  getSalesTrend: async (params = {}) => {
    return await api.get('/reports/sales-trend', { params });
  },

  getTopSelling: async (params = {}) => {
    return await api.get('/reports/top-selling', { params });
  },

  getProfitReport: async (params = {}) => {
    return await api.get('/reports/profit', { params });
  },

  getStockValuation: async () => {
    return await api.get('/reports/valuation');
  },

  getLowStock: async () => {
    return await api.get('/reports/low-stock');
  },

  getSalesCSVDownloadUrl: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    return `${base}/reports/export/sales-csv?${query}`;
  },
};
