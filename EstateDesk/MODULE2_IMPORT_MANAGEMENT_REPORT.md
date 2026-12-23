# EstateDesk — Module 2: Property Import Database & Data Management System

## 1. Summary

Module 2 adds a source-independent external property import, deduplication, status-lifecycle, change-history, and admin moderation layer on top of EstateDesk without modifying the existing `Property` model, frontend UI, or public property endpoints.

Key safeguards verified:
- **Vital Space Restriction Enforced**: `vital_space` is locked with `allowPersistentImport: false` and operates strictly in dry-run mode until explicit licensing/authorization is obtained.
- **Zero Production DB Side Effects**: All persistent import tests ran solely with isolated synthetic data and cleaned up after execution; Vital Space PoC integration performed zero database writes.

---

## 2. Database Models & Indexes Created

- [ImportedProperty.js](file:///d:/practice/estatedesk/backend/models/ImportedProperty.js):
  - Unique compound/single identity indexes:
    - `{ sourceRecordKey: 1 }` (`unique: true`)
    - `{ sourceSlug: 1, sourceUrl: 1 }` (`unique: true`)
    - `{ sourceSlug: 1, sourceListingId: 1 }` (`unique: true`, `partialFilterExpression: { sourceListingId: { $type: 'string' } }`)
  - Query & moderation indexes:
    - `{ adminReviewStatus: 1, sourceStatus: 1, lastImportedAt: -1 }`
    - `{ sourceSlug: 1, sourceStatus: 1, lastSeenAt: -1 }`
    - `{ 'normalized.location.city': 1, 'normalized.location.locality': 1, 'normalized.specifications.bhk': 1 }`
    - `{ linkedPropertyId: 1 }`
- [PropertySource.js](file:///d:/practice/estatedesk/backend/models/PropertySource.js): Source configuration, `allowPersistentImport` policy lock, configurable `removalThresholdScans` (default `3`), `removalVerificationWindowHours` (default `72`), and cumulative import metrics (`{ sourceSlug: 1 }` unique).
- [PropertyImportLog.js](file:///d:/practice/estatedesk/backend/models/PropertyImportLog.js): Batch execution tracking (`{ importBatchId: 1 }` unique, `{ sourceSlug: 1, startedAt: -1 }`).
- [PropertyHistory.js](file:///d:/practice/estatedesk/backend/models/PropertyHistory.js): Granular field-level audit log tracking `previousValue`, `newValue`, `origin` (`importer | source_observation | admin`), `importBatchId`, `changedBy`, and `changedAt` (`{ importedProperty: 1, changedAt: -1 }`, `{ sourceRecordKey: 1, changedAt: -1 }`, `{ changeType: 1, changedAt: -1 }`).

---

## 3. Architecture & Data Lifecycle

- **Source URL & Identity Utilities**:
  - [normalizeSourceUrl.js](file:///d:/practice/estatedesk/backend/imports/utils/normalizeSourceUrl.js): Canonicalizes URLs (scheme/host lowercase, tracking parameter removal, sorted query params, hash/trailing-slash stripping) and rejects internal/private hosts (`127.0.0.1`, `169.254.*`, `10.*`, `192.168.*`, `172.16-31.*`, `localhost`, embedded URL credentials) against SSRF.
  - [sourceRecordKey.js](file:///d:/practice/estatedesk/backend/imports/utils/sourceRecordKey.js): Generates deterministic `${sourceSlug}:id:${id}` or SHA-256 fallback `${sourceSlug}:url:${hash}`.
- **Services**:
  - [propertyValidationService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyValidationService.js) & [importPayloadValidator.js](file:///d:/practice/estatedesk/backend/imports/validators/importPayloadValidator.js): Enforces batch limits (`<= 100`), sanitizes text, scrubs phone/email PII, rejects malformed/SSRF URLs and invalid records.
  - [propertyDeduplicationService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyDeduplicationService.js): Eliminates in-batch duplicates, resolves existing source records by key/URL/ID, and flags `possibleCrossSourceMatches` across distinct sources without auto-merging.
  - [propertyHistoryService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyHistoryService.js): Plain-object safe merge ensuring valid stored values are never overwritten by empty/null incoming values and unchanged imports emit `0` history rows.
  - [propertyStatusService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyStatusService.js): Manages `available`, `sold`, `rented`, `not_seen`, `removed`, and `pending_verification`. Failed scans/timeouts never mark listings sold/rented/removed; missing listings require both `consecutiveMissingScans >= removalThresholdScans` and elapsed verification hours before transitioning `not_seen -> removed`.
  - [propertyImportService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyImportService.js): Handles `dryRun` (0 DB writes), concurrent `E11000` race recovery, history recording, `PropertyImportLog`, and `PropertySource` metrics.
- **Adapter & Admin Review APIs**:
  - [vitalSpaceAdapter.js](file:///d:/practice/estatedesk/backend/imports/adapters/vitalSpaceAdapter.js): Dry-run adapter over Module 1's output.
  - [importController.js](file:///d:/practice/estatedesk/backend/controllers/importController.js) & [importRoutes.js](file:///d:/practice/estatedesk/backend/routes/importRoutes.js) mounted at `/api/imports` inside [app.js](file:///d:/practice/estatedesk/backend/app.js) (`noStoreCache`, `authenticate`, `authorizeRoles('admin')`, `verifyCsrf` on mutations).

---

## 4. Test & Dry-Run Results

- **`cd backend && npm test`**: **39/39 tests passed across 21 sub-suites (`0` failures)**:
  - `module2Import.test.mjs` (`8/8` tests covering all 22 checklist behaviors: synthetic single/batch, idempotency, source ID & canonical URL dedup, cross-source matching, 3-way concurrent import race, price change history, empty-overwrite prevention, SSRF/malformed rejections, sold/rented/failed-scan/timeout/`not_seen`/`removed` lifecycle, Vital Space dry-run 0-write enforcement & 403 persistent block, admin RBAC & review/promotion).
  - Existing `phase3Fixes.test.mjs`, `phase4a.test.mjs`, `phase4eAuth.test.mjs`, `phase6.test.mjs`, and `vitalSpaceScraper.test.mjs` all passed without regression.
- **`node imports/scripts/testPropertyImport.js`**:
  - Synchronized all 4 new collections' indexes cleanly and executed the Vital Space dry-run integration over the 23 extracted Ahmedabad PoC records (`discoveredCount: 23`, `insertedCount: 23` predicted, `0` DB writes).
