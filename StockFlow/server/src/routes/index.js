import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import rbacTestRoutes from './rbacTest.routes.js';
import invoiceRoutes from './invoice.routes.js';
import paymentRoutes from './payment.routes.js';
import returnRoutes from './return.routes.js';
import customerRoutes from './customer.routes.js';
import reportRoutes from './report.routes.js';
import categoryRoutes from './category.routes.js';
import productRoutes from './product.routes.js';
import supplierRoutes from './supplier.routes.js';
import purchaseRoutes from './purchase.routes.js';
import goodsReceiptRoutes from './goodsReceipt.routes.js';
import supplierPaymentRoutes from './supplierPayment.routes.js';
import inventoryRoutes from './inventory.routes.js';
import { env } from '../config/env.js';

const router = Router();

// Mount Health Check endpoint (/api/health)
router.use('/health', healthRoutes);

// Mount Authentication endpoints (/api/auth)
router.use('/auth', authRoutes);

// Mount Product Catalog & Categories endpoints (/api/categories, /api/products)
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);

// Mount Inventory & Stock Management endpoints (/api/inventory)
router.use('/inventory', inventoryRoutes);

// Mount Supplier & Procurement endpoints (/api/suppliers, /api/purchases, /api/goods-receipts, /api/supplier-payments)
router.use('/suppliers', supplierRoutes);
router.use('/purchases', purchaseRoutes);
router.use('/goods-receipts', goodsReceiptRoutes);
router.use('/supplier-payments', supplierPaymentRoutes);

// Mount Invoices & Billing endpoints (/api/invoices)
router.use('/invoices', invoiceRoutes);

// Mount Payments & Refunds endpoints (/api/payments)
router.use('/payments', paymentRoutes);

// Mount Sales Returns & Credit Notes endpoints (/api/returns)
router.use('/returns', returnRoutes);

// Mount Customers endpoints (/api/customers)
router.use('/customers', customerRoutes);

// Mount Reports & Analytics endpoints (/api/reports)
router.use('/reports', reportRoutes);

// Mount RBAC Test endpoints (/api/test) exclusively in non-production environments
if (env.NODE_ENV !== 'production') {
  router.use('/test', rbacTestRoutes);
}

export default router;
