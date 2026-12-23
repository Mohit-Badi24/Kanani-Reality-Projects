import { Router } from 'express';
import {
  createProperty,
  deleteProperty,
  getMyProperties,
  getProperties,
  getPropertyById,
  getPropertyStats,
  updateProperty,
  updatePropertyApproval,
} from '../controllers/propertyController.js';
import {
  createPropertyReview,
  getPropertyReviews,
} from '../controllers/reviewController.js';
import { authenticate, authenticateOptional } from '../middleware/authMiddleware.js';
import { noStoreCache } from '../middleware/cacheControlMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { reviewLimiter } from '../middleware/rateLimitMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateObjectId } from '../middleware/validateMiddleware.js';

const router = Router();

router.get('/', authenticateOptional, getProperties);
router.get('/stats', getPropertyStats);
router.get('/mine', noStoreCache, authenticate, getMyProperties);
router.get('/:id', authenticateOptional, validateObjectId('id'), getPropertyById);

router.post('/', noStoreCache, verifyCsrf, authenticate, createProperty);
router.put('/:id', noStoreCache, verifyCsrf, authenticate, validateObjectId('id'), updateProperty);
router.patch(
  '/:id/approval',
  noStoreCache,
  verifyCsrf,
  authenticate,
  authorizeRoles('admin'),
  validateObjectId('id'),
  updatePropertyApproval
);
router.delete(
  '/:id',
  noStoreCache,
  verifyCsrf,
  authenticate,
  validateObjectId('id'),
  deleteProperty
);

// Property-scoped reviews
router.get(
  '/:id/reviews',
  authenticateOptional,
  validateObjectId('id'),
  getPropertyReviews
);
router.post(
  '/:id/reviews',
  noStoreCache,
  verifyCsrf,
  authenticate,
  reviewLimiter,
  validateObjectId('id'),
  createPropertyReview
);

export default router;
