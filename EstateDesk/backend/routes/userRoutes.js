import { Router } from 'express';
import { getAllUsers } from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.get('/', authenticate, authorizeRoles('admin'), getAllUsers);

export default router;
