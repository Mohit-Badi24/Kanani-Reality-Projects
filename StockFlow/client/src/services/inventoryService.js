import { api } from './api';

export const inventoryService = {
  getInventorySummary: async () => {
    return await api.get('/inventory/summary');
  },

  getStockMovements: async (params = {}) => {
    return await api.get('/inventory/movements', { params });
  },

  adjustStock: async (adjustmentData) => {
    return await api.post('/inventory/adjust', adjustmentData);
  },
};
