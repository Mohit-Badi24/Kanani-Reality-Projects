import { Router } from 'express';
import * as goodsReceiptController from '../controllers/goodsReceipt.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { processGoodsReceiptSchema, getGoodsReceiptsQuerySchema } from '../validators/goodsReceipt.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// Tenant isolation, authentication, and CSRF protection
router.use(authenticate, requireTenantContext, verifyCsrf);

router.get('/', authorizePermissions(PERMISSIONS.PURCHASES_READ), validate(getGoodsReceiptsQuerySchema), goodsReceiptController.getGoodsReceipts);
router.get('/:id', authorizePermissions(PERMISSIONS.PURCHASES_READ), goodsReceiptController.getGoodsReceiptById);

router.post(
  '/',
  authorizePermissions(PERMISSIONS.GOODS_RECEIVE),
  validate(processGoodsReceiptSchema),
  goodsReceiptController.processGoodsReceipt
);

export default router;
