import { Router } from 'express';
import * as purchaseController from '../controllers/purchase.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createPurchaseOrderSchema, getPurchaseOrdersQuerySchema } from '../validators/purchase.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// Tenant isolation, authentication, and CSRF protection
router.use(authenticate, requireTenantContext, verifyCsrf);

router.get('/', authorizePermissions(PERMISSIONS.PURCHASES_READ), validate(getPurchaseOrdersQuerySchema), purchaseController.getPurchaseOrders);
router.get('/:id', authorizePermissions(PERMISSIONS.PURCHASES_READ), purchaseController.getPurchaseOrderById);

router.post(
  '/',
  authorizePermissions(PERMISSIONS.PURCHASES_WRITE),
  validate(createPurchaseOrderSchema),
  purchaseController.createPurchaseOrder
);

export default router;
