import { Router } from 'express';
import * as supplierController from '../controllers/supplier.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createSupplierSchema, updateSupplierSchema, getSuppliersQuerySchema } from '../validators/supplier.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// Tenant isolation, authentication, and CSRF protection on mutating endpoints
router.use(authenticate, requireTenantContext, verifyCsrf);

router.get('/', authorizePermissions(PERMISSIONS.SUPPLIERS_READ), validate(getSuppliersQuerySchema), supplierController.getSuppliers);
router.get('/:id', authorizePermissions(PERMISSIONS.SUPPLIERS_READ), supplierController.getSupplierById);

router.post(
  '/',
  authorizePermissions(PERMISSIONS.SUPPLIERS_WRITE),
  validate(createSupplierSchema),
  supplierController.createSupplier
);

router.put(
  '/:id',
  authorizePermissions(PERMISSIONS.SUPPLIERS_WRITE),
  validate(updateSupplierSchema),
  supplierController.updateSupplier
);

router.delete(
  '/:id',
  authorizePermissions(PERMISSIONS.SUPPLIERS_WRITE),
  supplierController.deleteSupplier
);

export default router;
