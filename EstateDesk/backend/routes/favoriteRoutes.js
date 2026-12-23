import { Router } from 'express';
import {
  addFavorite,
  getFavorites,
  removeFavorite,
  syncFavorites,
} from '../controllers/favoriteController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { validateObjectId } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getFavorites);
router.post('/sync', verifyCsrf, syncFavorites);
router.post('/:propertyId', verifyCsrf, validateObjectId('propertyId'), addFavorite);
router.delete('/:propertyId', verifyCsrf, validateObjectId('propertyId'), removeFavorite);

export default router;
