import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createProductSchema, updateProductSchema, getProductsQuerySchema } from '../validators/product.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// All routes require authentication, tenant context, and anti-CSRF check for mutating methods
router.use(authenticate, requireTenantContext, verifyCsrf);

// Read products
router.get('/', authorizePermissions(PERMISSIONS.PRODUCTS_READ), validate(getProductsQuerySchema), productController.getProducts);
router.get('/:id', authorizePermissions(PERMISSIONS.PRODUCTS_READ), productController.getProductById);

// Create product
router.post(
  '/',
  authorizePermissions(PERMISSIONS.PRODUCTS_WRITE),
  validate(createProductSchema),
  productController.createProduct
);

// Update product
router.put(
  '/:id',
  authorizePermissions(PERMISSIONS.PRODUCTS_WRITE),
  validate(updateProductSchema),
  productController.updateProduct
);

// Delete / Deactivate product
router.delete(
  '/:id',
  authorizePermissions(PERMISSIONS.PRODUCTS_DELETE),
  productController.deleteProduct
);

export default router;
