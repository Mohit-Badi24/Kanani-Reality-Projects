import { Router } from 'express';
import {
  getCsrfToken,
  getMe,
  login,
  logout,
  refresh,
  register,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  verifyCsrf,
  verifyCsrfIfSessionCookiePresent,
  verifyTrustedOrigin,
} from '../middleware/csrfMiddleware.js';
import { authLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.get('/csrf', getCsrfToken);
router.post('/register', authLimiter, verifyTrustedOrigin, register);
router.post('/login', authLimiter, verifyTrustedOrigin, login);
router.post('/refresh', verifyCsrf, refresh);
router.post('/logout', verifyCsrfIfSessionCookiePresent, logout);
router.get('/me', authenticate, getMe);

export default router;
