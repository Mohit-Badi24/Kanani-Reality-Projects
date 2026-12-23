import { Router } from 'express';
import * as reportController from '../controllers/report.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, requireTenantContext);

// High-level dashboard summary
router.get('/summary', authorizePermissions(PERMISSIONS.REPORTS_VIEW), reportController.getSalesSummary);

// Sales trend time-series (Daily/Monthly)
router.get('/sales-trend', authorizePermissions(PERMISSIONS.REPORTS_VIEW), reportController.getSalesTrend);

// Top selling SKUs
router.get('/top-selling', authorizePermissions(PERMISSIONS.REPORTS_VIEW), reportController.getTopSelling);

// Profit margins & COGS analysis (Financial permission required)
router.get('/profit', authorizePermissions(PERMISSIONS.FINANCIALS_VIEW), reportController.getProfitReport);

// Inventory asset stock valuation (Financial permission required)
router.get('/valuation', authorizePermissions(PERMISSIONS.FINANCIALS_VIEW), reportController.getStockValuation);

// Low-stock products list
router.get('/low-stock', authorizePermissions(PERMISSIONS.INVENTORY_READ), reportController.getLowStockReport);

// Export sales invoices to CSV
router.get('/export/sales-csv', authorizePermissions(PERMISSIONS.REPORTS_VIEW), reportController.exportSalesCSV);

export default router;
