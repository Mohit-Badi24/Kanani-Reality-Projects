import { Router } from 'express';
import {
  confirmImportedPropertyStatus,
  getImportHistory,
  getImportLogs,
  getImportSources,
  getImportedProperties,
  getImportedPropertyById,
  getPendingVerificationProperties,
  getSourceSyncStatus,
  getSyncRuns,
  getSyncSystemStatus,
  linkOrPublishImportedProperty,
  reviewImportedProperty,
  submitImportBatch,
  triggerSourceSync,
  triggerVitalSpaceDryRun,
  updateSourceScheduleConfig,
} from '../controllers/importController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { verifyCsrf } from '../middleware/csrfMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateObjectId } from '../middleware/validateMiddleware.js';

const router = Router();

// All import and synchronization operations are strictly restricted to authenticated administrators
router.use(authenticate, authorizeRoles('admin'));

router.get('/sources', getImportSources);
router.get('/sources/:slug/status', getSourceSyncStatus);
router.patch('/sources/:slug/schedule', verifyCsrf, updateSourceScheduleConfig);
router.get('/logs', getImportLogs);
router.get('/sync/status', getSyncSystemStatus);
router.get('/sync/runs', getSyncRuns);
router.post('/sync/trigger', verifyCsrf, triggerSourceSync);
router.get('/history', getImportHistory);
router.get('/properties', getImportedProperties);
router.get('/properties/pending-verification', getPendingVerificationProperties);
router.get('/properties/:id', validateObjectId('id'), getImportedPropertyById);

router.post('/batch', verifyCsrf, submitImportBatch);
router.post('/vital-space/dry-run', verifyCsrf, triggerVitalSpaceDryRun);
router.patch(
  '/properties/:id/review',
  verifyCsrf,
  validateObjectId('id'),
  reviewImportedProperty
);
router.patch(
  '/properties/:id/status',
  verifyCsrf,
  validateObjectId('id'),
  confirmImportedPropertyStatus
);
router.post(
  '/properties/:id/link',
  verifyCsrf,
  validateObjectId('id'),
  linkOrPublishImportedProperty
);

export default router;
