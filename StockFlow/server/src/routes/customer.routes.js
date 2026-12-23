import { Router } from 'express';
import * as customerController from '../controllers/customer.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizePermissions } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { verifyCsrf } from '../middleware/csrf.middleware.js';
import { createCustomerSchema, updateCustomerSchema } from '../validators/customer.validator.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

router.use(authenticate, requireTenantContext, verifyCsrf);

// Create new customer
router.post(
  '/',
  authorizePermissions(PERMISSIONS.CUSTOMERS_WRITE),
  validate(createCustomerSchema),
  customerController.createCustomer
);

// Get paginated customers list
router.get('/', authorizePermissions(PERMISSIONS.CUSTOMERS_READ), customerController.getCustomers);

// Get customer profile by ID
router.get('/:id', authorizePermissions(PERMISSIONS.CUSTOMERS_READ), customerController.getCustomerById);

// Update customer profile
router.put(
  '/:id',
  authorizePermissions(PERMISSIONS.CUSTOMERS_WRITE),
  validate(updateCustomerSchema),
  customerController.updateCustomer
);

// Get customer statement / purchase & payment ledger
router.get(
  '/:id/statement',
  authorizePermissions(PERMISSIONS.CUSTOMERS_READ),
  customerController.getCustomerStatement
);

export default router;
