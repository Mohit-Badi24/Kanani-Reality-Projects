import { api } from './api';

export const customerService = {
  getCustomers: async (params = {}) => {
    return await api.get('/customers', { params });
  },

  getCustomerById: async (id) => {
    return await api.get(`/customers/${id}`);
  },

  createCustomer: async (customerData) => {
    return await api.post('/customers', customerData);
  },

  updateCustomer: async (id, customerData) => {
    return await api.put(`/customers/${id}`, customerData);
  },

  getCustomerStatement: async (id) => {
    return await api.get(`/customers/${id}/statement`);
  },
};
