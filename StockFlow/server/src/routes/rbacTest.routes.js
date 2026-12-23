import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireTenantContext } from '../middleware/tenant.middleware.js';
import { authorizeRoles, authorizePermissions } from '../middleware/role.middleware.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ROLES } from '../constants/roles.js';
import { PERMISSIONS } from '../config/permissions.js';

const router = Router();

// 1. Admin/Owner Only Route
router.get(
  '/admin-only',
  authenticate,
  requireTenantContext,
  authorizeRoles(ROLES.OWNER, ROLES.ADMIN),
  (req, res) => {
    return ApiResponse.success(res, { role: req.user.role }, 'Access granted to Admin/Owner zone');
  }
);

// 2. Manager or Above Route
router.get(
  '/manager-or-above',
  authenticate,
  requireTenantContext,
  authorizeRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.MANAGER),
  (req, res) => {
    return ApiResponse.success(res, { role: req.user.role }, 'Access granted to Manager/Admin zone');
  }
);

// 3. Cashier Accessible Route
router.get(
  '/cashier-allowed',
  authenticate,
  requireTenantContext,
  authorizeRoles(ROLES.OWNER, ROLES.ADMIN, ROLES.MANAGER, ROLES.CASHIER),
  (req, res) => {
    return ApiResponse.success(res, { role: req.user.role }, 'Access granted to POS/Cashier zone');
  }
);

// 4. Granular Permission Guard Route
router.get(
  '/permission-financials',
  authenticate,
  requireTenantContext,
  authorizePermissions(PERMISSIONS.FINANCIALS_VIEW),
  (req, res) => {
    return ApiResponse.success(res, { role: req.user.role }, 'Access granted to Financial Analytics');
  }
);

export default router;
