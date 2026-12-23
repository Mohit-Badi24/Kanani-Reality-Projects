import { api } from './api';

export const supplierService = {
  getSuppliers: async (params = {}) => {
    return await api.get('/suppliers', { params });
  },

  getSupplierById: async (id) => {
    return await api.get(`/suppliers/${id}`);
  },

  createSupplier: async (supplierData) => {
    return await api.post('/suppliers', supplierData);
  },

  updateSupplier: async (id, supplierData) => {
    return await api.put(`/suppliers/${id}`, supplierData);
  },

  deleteSupplier: async (id) => {
    return await api.delete(`/suppliers/${id}`);
  },
};
