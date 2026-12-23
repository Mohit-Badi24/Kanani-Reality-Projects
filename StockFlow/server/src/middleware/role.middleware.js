import { ApiError } from '../utils/ApiError.js';
import { roleHasPermission } from '../config/permissions.js';

/**
 * Role-Based Access Control (RBAC) Guard Middleware
 * Restricts access to users holding one of the explicitly allowed roles.
 *
 * @param {...string} allowedRoles - e.g. 'OWNER', 'ADMIN', 'MANAGER'
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return next(new ApiError(401, 'Authentication and role verification required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Forbidden: Role '${req.user.role}' lacks permission for this operation`
        )
      );
    }

    next();
  };
};

/**
 * Granular Permission-Based Guard Middleware
 * Evaluates the user's role against the centralized permission table.
 *
 * @param {...string} requiredPermissions - e.g. 'products:write', 'invoice:void'
 */
export const authorizePermissions = (...requiredPermissions) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return next(new ApiError(401, 'Authentication and role verification required'));
    }

    const hasAll = requiredPermissions.every((perm) => roleHasPermission(req.user.role, perm));

    if (!hasAll) {
      return next(
        new ApiError(
          403,
          `Forbidden: Role '${req.user.role}' does not hold required permissions: [${requiredPermissions.join(', ')}]`
        )
      );
    }

    next();
  };
};
