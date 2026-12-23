# EstateDesk — Module 3: Automated Property Synchronization and Status Monitoring Engine

**Completion Date:** 2026-12-22  
**Status:** Implemented and verified against isolated synthetic sources (Vital Space strictly restricted to dry-run mode)

---

## 1. Synchronization Architecture Overview

Module 3 extends EstateDesk's Module 2 import foundation (`ImportedProperty`, `PropertySource`, `PropertyImportLog`, `PropertyHistory`) with a source-independent synchronization, change-detection, availability-monitoring, atomic locking, and startup-recovery pipeline inside `backend/imports/`:

```text
[syncSchedulerService (disabled by default)] OR [Admin API POST /api/imports/sync/trigger]
                                   │
                                   ▼
                         [adapterRegistry.js] (strict allowlist; blocks arbitrary URLs)
                                   │
                                   ▼
                      [propertySyncService.js]
            ├─ Guardrail check (blocks Vital Space persistent imports / scheduler)
            ├─ Acquire atomic DB lock -> [syncLockService.js] -> [SyncLock]
            ├─ Collect observations   -> [propertyObservationService.js]
            │     ├─ Multi-page listing discovery & summary deduplication
            │     ├─ Isolated detail fetches (timeouts -> pending_verification)
            │     └─ Authoritative scanCompleteness (complete | partial | failed | empty_suspicious)
            ├─ Compare & merge safely -> [propertyChangeDetectionService.js]
            │     ├─ Noise-resistant checks (trim, case, URL UTM/tracking strip)
            │     └─ Protects non-empty stored data from null/empty overwrites
            ├─ Availability tracking  -> [propertyStatusService.js]
            │     └─ Applies not_seen / removed strictly when scanCompleteness.isComplete === true
            ├─ Audit logs & source    -> [PropertyHistory], [PropertyImportLog], [PropertySource]
            └─ Always release lock    -> owner-verified SyncLock release in finally {}
```

---

## 2. Reused Module 2 Components vs. Newly Added Modules

### Reused Directly Without Duplication
- `backend/models/ImportedProperty.js` — stores normalized data, `rawSourceData`, lifecycle status (`available`, `sold`, `rented`, `not_seen`, `removed`, `pending_verification`), `consecutiveMissingScans`, `firstMissingAt`, `lastCheckedAt`, `lastSuccessfulSyncAt`, and deduplication unique indexes.
- `backend/models/PropertyHistory.js` — append-only field-level audit trail (`price_change`, `source_status_change`, `availability_change`, `area_change`, `specification_change`, `media_change`, etc.).
- `backend/imports/services/propertyDeduplicationService.js` — `deduplicateBatchRecords`, `findExistingImportedProperty`, `detectCrossSourceMatches`.
- `backend/imports/services/propertyHistoryService.js` — `computeSafeMergeAndChanges` (extended with `specifications.builtUpArea`, `specifications.carpetArea`, `media.imageCaptions`) and `recordPropertyHistoryEntries`.
- `backend/imports/services/propertyStatusService.js` — `resolveIncomingSourceStatus`, `reconcileMissingListings`, `markFailedObservationsPending`.
- `backend/imports/services/propertyImportService.js` — exported shared `PROTECTED_DISALLOWED_PERSISTENT_SOURCES` guardrail set.
- `backend/imports/validators/importPayloadValidator.js` & `backend/imports/utils/normalizeSourceUrl.js` — payload sanitization, SSRF internal-host blocking, URL tracking parameter stripping, and `sourceRecordKey` generation.
- `backend/imports/adapters/vitalSpaceAdapter.js` — wrapped into `vital_space` dry-run-only adapter in `adapterRegistry.js`.

### Added / Extended in Module 3
- **Model (`backend/models/SyncLock.js`)**: Database-backed distributed-safe single-source mutex collection (`sourceSlug` unique, `lockOwner`, `executionId`, `acquiredAt`, `expiresAt`, `releasedAt`, `jobStatus`).
- **Model Extensions**:
  - `backend/models/PropertySource.js`: added `scheduleEnabled` (`false` default), `syncIntervalMinutes`, `lastScheduledRunAt`, `nextScheduledRunAt`, `lastSuccessfulSyncAt`, `lastSyncError`.
  - `backend/models/PropertyImportLog.js`: added `executionId`, `triggerType`, `unchangedCount`, `priceChangesCount`, `availabilityChangesCount`, `lockAcquired`, `lockMessage`, `scanCompleteness` object (`status`, `isComplete`, `expectedPages`, `processedPages`, `failedPages`, `validationPassed`, `suspiciousEmpty`, `scope`, `reason`), and statuses `'skipped_locked'`, `'recovered_interrupted'`.
- **Services**:
  - `backend/imports/services/syncLockService.js` — atomic lock claim with automatic expired-lock transition and owner-verified release.
  - `backend/imports/services/syncRecoveryService.js` — crash/restart cleanup for expired/abandoned active locks and interrupted `running` logs without modifying valid `ImportedProperty` records.
  - `backend/imports/services/propertyChangeDetectionService.js` — noise-resistant comparison (whitespace, casing, canonicalized tracking-free URLs, amenity sets) + structured INR/availability change tracking.
  - `backend/imports/services/propertyObservationService.js` — page-by-page discovery, detail isolation, and `evaluateScanCompleteness`.
  - `backend/imports/services/propertySyncService.js` — core orchestrator (`syncSource`) supporting dry-run and persistent modes.
  - `backend/imports/services/syncSchedulerService.js` — disabled-by-default interval scheduler with graceful shutdown drain.
- **Adapters**:
  - `backend/imports/adapters/baseAdapter.js` — runtime contract validation (`sourceName`, `sourceSlug`, `sourceBaseUrl`, `getScanScope`, `fetchListingPage`, `fetchPropertyDetails`, `normalizeObservation`, `mapSourceStatus`).
  - `backend/imports/adapters/syntheticSourceAdapter.js` — deterministic synthetic feed adapter supporting `complete`, `partial`, `failed`, `empty_suspicious`, and `detail_timeout` test scenarios.
  - `backend/imports/adapters/adapterRegistry.js` — strict allowlist (`synthetic_test`, `vital_space` dry-run only).
- **Server & CLI**:
  - `backend/config/env.js`, `backend/.env.example`, `backend/server.js` — startup stale lock recovery, opt-in scheduler flag (`SYNC_SCHEDULER_ENABLED=false`), and graceful `syncSchedulerService.stop()` before `closeDB()`.
  - `backend/imports/scripts/testPropertySync.js` — CLI runner for synthetic/dry-run verification.

---

## 3. Change Detection & Availability Lifecycle Rules

1. **False-Positive Resistance**: Before invoking `computeSafeMergeAndChanges`, `propertyChangeDetectionService.js` canonicalizes whitespace, case-insensitive text comparisons (`title`, `description`, `location.*`, `propertyType`, `listingType`, `furnishingStatus`, `possessionOrAvailability`, `amenities`), and tracking query parameters (`utm_*`, `fbclid`, `gclid`, `ref`, `source`) on media URLs/captions.
2. **Non-Destructive Merge**: Existing valid values are never overwritten by `null`, `undefined`, empty strings, or empty arrays (`isEmptyValue`).
3. **Explicit Statuses**: Incoming explicit `sold` / `rented` signals transition `sourceStatus` directly with `PropertyHistory` tracking (`source_status_change`).
4. **Missing & Removal Lifecycle**:
   - Missing listings on a **verified complete** scan (`scanCompleteness.isComplete === true`) transition to `not_seen`, incrementing `consecutiveMissingScans` and setting `firstMissingAt`.
   - Reappearing listings reset `sourceStatus: 'available'`, `consecutiveMissingScans: 0`, and `firstMissingAt: null`.
   - Transition to `removed` occurs ONLY after both `consecutiveMissingScans >= source.removalThresholdScans` AND elapsed time since `firstMissingAt` meets `source.removalVerificationWindowHours`.
   - Detail-page timeouts/failures mark ONLY that individual record `pending_verification` while retaining its previously valid fields and completing sibling listings.
   - `failed`, `partial`, or `empty_suspicious` scans (`scanCompleteness.isComplete === false`) **never** mark unseen records as `not_seen` or `removed`.

---

## 4. Scheduler, Locking & Multi-Instance Considerations

- **Default Safe State**: `SYNC_SCHEDULER_ENABLED` defaults to `false`. `app.js` never starts background intervals on import, keeping test suites and standard web processes free of runaway background jobs.
- **Database Mutex (`SyncLock`)**: `acquireSyncLock` atomically expires past-TTL active locks and uses a unique index on `{ sourceSlug: 1 }` with `findOneAndUpdate` to ensure at most one active holder per source across processes. `releaseSyncLock` filters on `{ sourceSlug, lockOwner, jobStatus: 'active' }`, ensuring a delayed or failed worker cannot release another execution's lock.
- **Multi-Instance Limitation**: Synchronization execution itself is protected at the MongoDB layer via `SyncLock`, so overlapping runs across multiple instances skip cleanly (`skipped_locked`). However, each instance running `SYNC_SCHEDULER_ENABLED=true` still runs an independent local timer tick (`setInterval`) without distributed leader election (Redis/BullMQ is intentionally omitted per scope). In a multi-replica production deployment, enable `SYNC_SCHEDULER_ENABLED=true` on a single designated worker instance or trigger runs from an external single cron trigger.

---

## 5. Security, SSRF & Vital Space Compliance

- **Admin-Only & CSRF-Protected APIs**:
  - `GET /api/imports/sync/status`
  - `GET /api/imports/sync/runs`
  - `GET /api/imports/sources/:slug/status`
  - `POST /api/imports/sync/trigger` *(CSRF verified)*
  - `PATCH /api/imports/sources/:slug/schedule` *(CSRF verified)*
  - `GET /api/imports/history`
  - `GET /api/imports/properties/pending-verification`
- **No Arbitrary URL Sync / SSRF Blocking**: `/sync/trigger` accepts only allowlisted adapter slugs from `adapterRegistry.js` (`400` otherwise) and runs `normalizeSourceUrl` internal-host blocking on all candidate URLs.
- **Vital Space Restriction**: `vital_space` remains permanently blocked (`403`) from persistent `syncSource` runs and from enabling `scheduleEnabled: true`; only `dryRun: true` inspection is permitted, producing zero persistent `ImportedProperty` writes.

---

## 6. Verification & Automated Test Results

### Full Backend Automated Test Suite (`npm test`)
Executed `cd d:\practice\estatedesk\backend && npm test` (`node --test --test-concurrency=1 tests/*.test.mjs`):
- **Result:** **43 / 43 tests passed across 22 suites, 0 failures, 0 skipped.**
- Included suites passing cleanly with zero regressions:
  - `tests/module3Sync.test.mjs` (**all 30 Module 3 test cases across 4 grouped test blocks passed**):
    - Cases 1–9: Initial sync insertion, unchanged idempotency, noise-resistant checks (whitespace, casing, UTM/fbclid tracking query params), price/status/spec/area/media history diffs, non-overwrite of valid stored data by empty/null inputs, and duplicate-free reruns.
    - Cases 10–19: Explicit `sold` / `rented` transitions, `not_seen` + `consecutiveMissingScans` + `firstMissingAt`, reappearing listing reset to `available`, threshold+verification window `removed` transition, isolated `detail_timeout` -> `pending_verification`, and protection against `failed`, `partial`, and `empty_suspicious` scans.
    - Cases 20–23: Atomic `SyncLock` exclusion (`skipped_locked`), stale-lock expiration & recovery, owner-verified `releaseSyncLock` protection, failure-safe lock release in `finally`, and interrupted job/log crash recovery (`recoverInterruptedSyncJobs`).
    - Cases 24–30: Scheduler disabled-by-default verification, opt-in `runDueSources` & graceful `stop()`, Vital Space persistent import/schedule block (`403`) + dry-run mode (`0` persistent writes), unknown adapter SSRF rejection (`400`), non-admin RBAC enforcement (`403`), CSRF enforcement (`403` without `x-csrf-token`), and full admin reporting (`PropertyImportLog`, `/sync/status`, `/sync/runs`, `/sources/:slug/status`, `/history`, `/properties/pending-verification`).
  - `tests/module2Import.test.mjs` (8/8 passed)
  - `tests/vitalSpaceScraper.test.mjs` (5/5 passed)
  - Phase 3, Phase 4A, Phase 4E, and Phase 6 suites (all passed)

### CLI Synchronization Dry-Run Checks
- `node imports/scripts/testPropertySync.js` (`synthetic_test`, `dryRun=true`): discovered `3`, complete across `2` pages, exit code `0`.
- `node imports/scripts/testPropertySync.js --vital-space-dry-run` (`vital_space`, `dryRun=true`): discovered `23` PoC records, `0` persistent `ImportedProperty` writes, exit code `0`.

---

## 7. Remaining Limitations & Next Recommended Step

1. **Multi-Instance Scheduler Coordination**: `SyncLock` prevents duplicate execution at the MongoDB layer, but running `SYNC_SCHEDULER_ENABLED=true` simultaneously across multiple horizontally scaled app processes would cause redundant timer ticks (even though `skipped_locked` prevents double processing). In multi-instance deployments, enable `SYNC_SCHEDULER_ENABLED=true` on a single dedicated worker process or use an external cron caller.
2. **External Sources Pending Legal Authorization**: Vital Space remains strictly locked in dry-run PoC mode until explicit written permission is granted; 99acres and other portals remain out of scope for Module 3.
3. **Frontend Admin Sync Panel**: Module 3 intentionally exposed backend APIs only; building a dedicated Admin Sync & History management UI should wait until explicitly approved as the next phase.

