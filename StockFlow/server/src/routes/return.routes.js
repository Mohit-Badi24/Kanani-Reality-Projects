import { Router } from 'express';
import * as returnController from '../controllers/return.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createSalesReturnSchema } from '../validators/return.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, requireTenantContext, verifyCsrf);

// Process sales return & generate credit note
router.post(
  '/',
  authorizePermissions(PERMISSIONS.RETURNS_PROCESS),
  validate(createSalesReturnSchema),
  returnController.processSalesReturn
);

// Get paginated credit notes list
router.get('/', authorizePermissions(PERMISSIONS.INVOICE_READ), returnController.getSalesReturns);

// Get single credit note detail
router.get('/:id', authorizePermissions(PERMISSIONS.INVOICE_READ), returnController.getSalesReturnById);

export default router;
