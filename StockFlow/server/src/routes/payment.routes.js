import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizeRoles, authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { recordPaymentSchema, refundPaymentSchema } from '../validators/payment.validator.js';
import { PERMISSIONS } from '../config/permissions.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.use(authenticate, requireTenantContext, verifyCsrf);

// Record payment towards an invoice
router.post(
  '/',
  authorizePermissions(PERMISSIONS.BILLING_CREATE),
  validate(recordPaymentSchema),
  paymentController.recordPayment
);

// Record outward monetary refund (Authorized to Manager, Admin, Owner)
router.post(
  '/refund',
  authorizeRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.MANAGER),
  validate(refundPaymentSchema),
  paymentController.recordRefund
);

// Get payment transactions ledger
router.get('/', authorizePermissions(PERMISSIONS.INVOICE_READ), paymentController.getPayments);

export default router;
