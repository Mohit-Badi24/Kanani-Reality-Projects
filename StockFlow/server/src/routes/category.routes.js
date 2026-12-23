import { Router } from 'express';
import * as categoryController from '../controllers/category.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createCategorySchema, updateCategorySchema, getCategoriesQuerySchema } from '../validators/category.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// All routes require authentication, tenant context, and anti-CSRF check for mutating methods
router.use(authenticate, requireTenantContext, verifyCsrf);

// Read categories
router.get('/', authorizePermissions(PERMISSIONS.PRODUCTS_READ), validate(getCategoriesQuerySchema), categoryController.getCategories);
router.get('/:id', authorizePermissions(PERMISSIONS.PRODUCTS_READ), categoryController.getCategoryById);

// Create category
router.post(
  '/',
  authorizePermissions(PERMISSIONS.PRODUCTS_WRITE),
  validate(createCategorySchema),
  categoryController.createCategory
);

// Update category
router.put(
  '/:id',
  authorizePermissions(PERMISSIONS.PRODUCTS_WRITE),
  validate(updateCategorySchema),
  categoryController.updateCategory
);

// Delete / Deactivate category
router.delete(
  '/:id',
  authorizePermissions(PERMISSIONS.PRODUCTS_DELETE),
  categoryController.deleteCategory
);

export default router;
