import { Router } from 'express';
import {
  deleteReview,
  getAllReviews,
  updateReview,
} from '../controllers/reviewController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { reviewLimiter } from '../middleware/rateLimitMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateObjectId } from '../middleware/validateMiddleware.js';

const router = Router();

router.get('/', authenticate, authorizeRoles('admin'), getAllReviews);
router.put('/:id', verifyCsrf, authenticate, reviewLimiter, validateObjectId('id'), updateReview);
router.delete('/:id', verifyCsrf, authenticate, validateObjectId('id'), deleteReview);

export default router;
