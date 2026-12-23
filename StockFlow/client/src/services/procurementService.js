import { api } from './api';

export const procurementService = {
  // Purchase Orders
  getPurchaseOrders: async (params = {}) => {
    return await api.get('/purchases', { params });
  },

  getPurchaseOrderById: async (id) => {
    return await api.get(`/purchases/${id}`);
  },

  createPurchaseOrder: async (poData) => {
    return await api.post('/purchases', poData);
  },

  // Goods Receipts (GRN)
  getGoodsReceipts: async (params = {}) => {
    return await api.get('/goods-receipts', { params });
  },

  getGoodsReceiptById: async (id) => {
    return await api.get(`/goods-receipts/${id}`);
  },

  processGoodsReceipt: async (grnData) => {
    return await api.post('/goods-receipts', grnData);
  },

  // Supplier Payments
  getSupplierPayments: async (params = {}) => {
    return await api.get('/supplier-payments', { params });
  },

  recordSupplierPayment: async (paymentData) => {
    return await api.post('/supplier-payments', paymentData);
  },
};
