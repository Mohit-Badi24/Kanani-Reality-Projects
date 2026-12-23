import { Router } from 'express';
import * as invoiceController from '../controllers/invoice.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createInvoiceSchema } from '../validators/invoice.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// All routes require authentication, tenant context, and anti-CSRF check for mutating methods
router.use(authenticate, requireTenantContext, verifyCsrf);

// Create new invoice / POS checkout
router.post(
  '/',
  authorizePermissions(PERMISSIONS.BILLING_CREATE),
  validate(createInvoiceSchema),
  invoiceController.createInvoice
);

// Get paginated invoice history
router.get('/', authorizePermissions(PERMISSIONS.INVOICE_READ), invoiceController.getInvoices);

// Get single invoice details with payments
router.get('/:id', authorizePermissions(PERMISSIONS.INVOICE_READ), invoiceController.getInvoiceById);

export default router;
