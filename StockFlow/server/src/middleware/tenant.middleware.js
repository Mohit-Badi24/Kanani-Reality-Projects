import { Membership } from '../models/Membership.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Tenant Context & Membership Verification Middleware
 *
 * 1. Checks that the user is authenticated.
 * 2. Extracts active businessId from JWT token (or x-business-id override header).
 * 3. Verifies that an active, non-revoked Membership exists for (userId, businessId).
 * 4. Injects req.businessId and verified req.membership.
 */
export const requireTenantContext = async (req, res, next) => {
  if (!req.user || !req.user.id) {
    return next(new ApiError(401, 'Authentication required before tenant resolution'));
  }

  // Determine active business ID from token or request header
  const businessId = req.headers['x-business-id'] || req.user.businessId;

  if (!businessId) {
    return next(new ApiError(400, 'Tenant context missing. Please select an active business.'));
  }

  try {
    const membership = await Membership.findOne({
      userId: req.user.id,
      businessId: businessId,
      isActive: true,
    }).populate('businessId', 'legalName tradeName gstin registrationType isActive');

    if (!membership || !membership.businessId || !membership.businessId.isActive) {
      return next(
        new ApiError(403, 'Forbidden: You do not have an active membership with this business')
      );
    }

    // Attach verified tenant context to request
    req.businessId = membership.businessId._id.toString();
    req.membership = membership;
    req.user.role = membership.role; // Ensure role is synced with active membership

    next();
  } catch (error) {
    next(error);
  }
};
