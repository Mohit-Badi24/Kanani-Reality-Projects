import { Router } from 'express';
import * as supplierPaymentController from '../controllers/supplierPayment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { recordSupplierPaymentSchema, getSupplierPaymentsQuerySchema } from '../validators/supplierPayment.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// Tenant isolation, authentication, and CSRF protection
router.use(authenticate, requireTenantContext, verifyCsrf);

router.get('/', authorizePermissions(PERMISSIONS.PURCHASES_READ), validate(getSupplierPaymentsQuerySchema), supplierPaymentController.getSupplierPayments);

router.post(
  '/',
  authorizePermissions(PERMISSIONS.SUPPLIER_PAYMENTS_WRITE),
  validate(recordSupplierPaymentSchema),
  supplierPaymentController.recordSupplierPayment
);

export default router;
