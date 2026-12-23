import { Router } from 'express';
import * as inventoryController from '../controllers/inventory.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { adjustStockSchema, getStockMovementsQuerySchema } from '../validators/inventory.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// Authentication, tenant isolation, and CSRF protection
router.use(authenticate, requireTenantContext, verifyCsrf);

router.get('/summary', authorizePermissions(PERMISSIONS.INVENTORY_READ), inventoryController.getInventorySummary);
router.get('/movements', authorizePermissions(PERMISSIONS.INVENTORY_READ), validate(getStockMovementsQuerySchema), inventoryController.getStockMovements);

router.post(
  '/adjust',
  authorizePermissions(PERMISSIONS.INVENTORY_ADJUST),
  validate(adjustStockSchema),
  inventoryController.adjustStock
);

export default router;
