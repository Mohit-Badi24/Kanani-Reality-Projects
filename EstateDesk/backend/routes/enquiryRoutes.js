import { Router } from 'express';
import {
  createEnquiry,
  getAllEnquiries,
  getEnquiryById,
  getMyEnquiries,
  updateEnquiryStatus,
} from '../controllers/enquiryController.js';
import { authenticate, authenticateOptional } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { enquiryLimiter } from '../middleware/rateLimitMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateObjectId } from '../middleware/validateMiddleware.js';

const router = Router();

router.post('/', verifyCsrf, enquiryLimiter, authenticateOptional, createEnquiry);
router.get('/mine', authenticate, getMyEnquiries);
router.get('/', authenticate, authorizeRoles('admin'), getAllEnquiries);
router.get('/:id', authenticate, validateObjectId('id'), getEnquiryById);
router.patch(
  '/:id/status',
  verifyCsrf,
  authenticate,
  authorizeRoles('admin'),
  validateObjectId('id'),
  updateEnquiryStatus
);

export default router;
