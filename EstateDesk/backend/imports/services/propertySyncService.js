import crypto from 'crypto';
import ImportedProperty from '../../models/ImportedProperty.js';
import PropertyImportLog from '../../models/PropertyImportLog.js';
import PropertySource from '../../models/PropertySource.js';
import { ApiError } from '../../utils/ApiError.js';
import { getRegisteredAdapter } from '../adapters/adapterRegistry.js';
import { detectPropertyChangesAndMerge } from './propertyChangeDetectionService.js';
import {
  deduplicateBatchRecords,
  detectCrossSourceMatches,
  findExistingImportedProperty,
} from './propertyDeduplicationService.js';
import { recordPropertyHistoryEntries } from './propertyHistoryService.js';
import { PROTECTED_DISALLOWED_PERSISTENT_SOURCES } from './propertyImportService.js';
import { collectAdapterObservations } from './propertyObservationService.js';
import {
  markFailedObservationsPending,
  reconcileMissingListings,
  resolveIncomingSourceStatus,
} from './propertyStatusService.js';
import { acquireSyncLock, releaseSyncLock } from './syncLockService.js';

const ensureSourceRecordForSync = async ({ adapter, dryRun }) => {
  if (dryRun) {
    return PropertySource.findOne({ sourceSlug: adapter.sourceSlug }).lean();
  }

  const existing = await PropertySource.findOne({ sourceSlug: adapter.sourceSlug });
  if (existing) {
    return existing;
  }

  const allowPersistent =
    !PROTECTED_DISALLOWED_PERSISTENT_SOURCES.has(adapter.sourceSlug) &&
    Boolean(adapter.allowPersistentImport);

  return PropertySource.create({
    sourceName: adapter.sourceName,
    sourceSlug: adapter.sourceSlug,
    sourceBaseUrl: adapter.sourceBaseUrl,
    enabled: allowPersistent,
    allowPersistentImport: allowPersistent,
    integrationType: adapter.integrationType || 'synthetic',
    authorization: adapter.authorization || undefined,
    scheduleEnabled: false,
  });
};

/**
 * Synchronize a single registered adapter source with atomic DB locking,
 * scan-completeness verification, change detection, availability tracking, and logs.
 */
export const syncSource = async ({
  sourceSlug,
  adapter: adapterOverride = null,
  triggeredBy = null,
  triggerType = 'manual_sync',
  dryRun = false,
  options = {},
  lockTtlMs,
} = {}) => {
  const adapter = adapterOverride || getRegisteredAdapter(sourceSlug);
  const slug = adapter.sourceSlug;

  // Enforce Vital Space / disallowed-persistent guardrail before acquiring lock or mutating DB
  const isProtectedSource =
    PROTECTED_DISALLOWED_PERSISTENT_SOURCES.has(slug) || adapter.allowPersistentImport === false;

  if (!dryRun && isProtectedSource) {
    throw new ApiError(
      403,
      `Persistent synchronization is disabled for source "${adapter.sourceName}" (${slug}) until authorized. Use dry-run mode only.`
    );
  }

  const sourceDoc = await ensureSourceRecordForSync({ adapter, dryRun });
  if (!dryRun && sourceDoc && sourceDoc.allowPersistentImport === false) {
    throw new ApiError(
      403,
      `Persistent synchronization is disabled on PropertySource "${adapter.sourceName}" (${slug}).`
    );
  }

  const executionId = crypto.randomUUID();
  const importBatchId = `sync-${slug}-${Date.now()}-${executionId.slice(0, 6)}`;
  const startedAt = new Date();

  // Dry-run path: inspects changes & completeness without modifying ImportedProperty or PropertyHistory
  if (dryRun) {
    const existingActiveCount = await ImportedProperty.countDocuments({
      sourceSlug: slug,
      sourceStatus: { $in: ['available', 'not_seen', 'pending_verification'] },
    });

    const observationResult = await collectAdapterObservations({
      adapter,
      options,
      existingActiveCount,
    });

    const { uniqueBatch: uniqueRecords, duplicatesInBatch } = deduplicateBatchRecords(
      observationResult.validObservations.map((o) => o.prepared)
    );
    const duplicateCount = duplicatesInBatch.length;

    let wouldInsert = 0;
    let wouldUpdate = 0;
    let unchangedCount = 0;
    let priceChangesCount = 0;
    let availabilityChangesCount = 0;

    for (const candidate of uniqueRecords) {
      const existing = await findExistingImportedProperty(candidate);
      if (!existing) {
        wouldInsert += 1;
      } else {
        const diff = detectPropertyChangesAndMerge({
          existingDoc: existing,
          incomingNormalized: candidate.normalized,
          incomingSourceStatus: candidate.sourceStatus,
        });
        if (diff.hasMeaningfulChanges) {
          wouldUpdate += 1;
          if (diff.hasPriceChange) priceChangesCount += 1;
          if (diff.hasAvailabilityChange) availabilityChangesCount += 1;
        } else {
          unchangedCount += 1;
        }
      }
    }

    const dryLog = await PropertyImportLog.create({
      sourceName: adapter.sourceName,
      sourceSlug: slug,
      importBatchId,
      executionId,
      triggerType: triggerType || 'dry_run_poc',
      mode: 'dry_run',
      triggeredBy,
      startedAt,
      completedAt: new Date(),
      discoveredCount: observationResult.discoveredCount,
      insertedCount: wouldInsert,
      updatedCount: wouldUpdate,
      unchangedCount,
      skippedCount: unchangedCount + duplicateCount,
      failedCount: observationResult.failedObservations.length + observationResult.pageErrors.length,
      duplicateCount,
      priceChangesCount,
      availabilityChangesCount,
      lockAcquired: true,
      scanCompleteness: observationResult.scanCompleteness,
      errorSummaries: [
        ...observationResult.pageErrors,
        ...observationResult.failedObservations.slice(0, 15).map((f) => ({
          sourceRecordKey: f.sourceRecordKey || null,
          sourceUrl: f.sourceUrl || null,
          message: String(f.error || 'Observation failed').slice(0, 400),
        })),
      ],
      executionStatus: 'dry_run',
    });

    return {
      executed: true,
      dryRun: true,
      sourceSlug: slug,
      executionId,
      importBatchId,
      executionStatus: 'dry_run',
      scanCompleteness: observationResult.scanCompleteness,
      summary: {
        discoveredCount: observationResult.discoveredCount,
        insertedCount: wouldInsert,
        updatedCount: wouldUpdate,
        unchangedCount,
        duplicateCount,
        failedCount: observationResult.failedObservations.length,
        priceChangesCount,
        availabilityChangesCount,
        notSeenCount: 0,
        removedCount: 0,
        pendingVerificationCount: observationResult.failedObservations.length,
      },
      importLog: dryLog.toJSON(),
    };
  }

  // Acquire DB-backed mutual exclusion lock before running persistent sync
  const lockAttempt = await acquireSyncLock({
    sourceSlug: slug,
    executionId,
    ttlMs: lockTtlMs,
    triggeredBy: triggeredBy ? String(triggeredBy) : triggerType,
  });

  if (!lockAttempt.acquired) {
    const skippedLog = await PropertyImportLog.create({
      sourceName: adapter.sourceName,
      sourceSlug: slug,
      importBatchId,
      executionId,
      triggerType,
      mode: 'persistent',
      triggeredBy,
      startedAt,
      completedAt: new Date(),
      lockAcquired: false,
      lockMessage: 'Skipped run: another synchronization execution already holds the active lock.',
      executionStatus: 'skipped_locked',
    });

    return {
      executed: false,
      skipped: true,
      reason: 'lock_held',
      sourceSlug: slug,
      executionId,
      importBatchId,
      executionStatus: 'skipped_locked',
      existingLock: lockAttempt.existingLock,
      importLog: skippedLog.toJSON(),
    };
  }

  const runningLog = await PropertyImportLog.create({
    sourceName: adapter.sourceName,
    sourceSlug: slug,
    importBatchId,
    executionId,
    triggerType,
    mode: 'persistent',
    triggeredBy,
    startedAt,
    lockAcquired: true,
    lockMessage: lockAttempt.staleRecovered ? 'Recovered expired lock from stale execution.' : '',
    executionStatus: 'running',
  });

  await PropertySource.updateOne(
    { _id: sourceDoc._id },
    {
      $set: {
        lastSyncStartedAt: startedAt,
        lastSyncStatus: 'running',
        lastSyncError: '',
      },
    }
  );

  let insertedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let duplicateCount = 0;
  let notSeenCount = 0;
  let removedCount = 0;
  let pendingVerificationCount = 0;
  let priceChangesCount = 0;
  let availabilityChangesCount = 0;
  const errorSummaries = [];
  let scanCompleteness = {
    status: 'failed',
    isComplete: false,
    reason: 'Synchronization aborted unexpectedly.',
  };
  let discoveredCount = 0;
  let executionStatus = 'failed';

  try {
    const existingActiveCount = await ImportedProperty.countDocuments({
      sourceSlug: slug,
      sourceStatus: { $in: ['available', 'not_seen', 'pending_verification'] },
    });

    const observationResult = await collectAdapterObservations({
      adapter,
      options,
      existingActiveCount,
    });

    discoveredCount = observationResult.discoveredCount;
    scanCompleteness = observationResult.scanCompleteness;

    for (const pageErr of observationResult.pageErrors) {
      errorSummaries.push(pageErr);
    }

    const { uniqueBatch: uniqueRecords, duplicatesInBatch } = deduplicateBatchRecords(
      observationResult.validObservations.map((o) => o.prepared)
    );
    const batchDuplicates = duplicatesInBatch.length;
    duplicateCount = batchDuplicates;
    skippedCount += batchDuplicates;

    const now = new Date();
    const processedRecordKeys = new Set(observationResult.discoveredRecordKeys);

    for (const prepared of uniqueRecords) {
      processedRecordKeys.add(prepared.sourceRecordKey);

      try {
        const [existing, crossMatches] = await Promise.all([
          findExistingImportedProperty(prepared),
          detectCrossSourceMatches(prepared),
        ]);

        if (!existing) {
          try {
            const created = await ImportedProperty.create({
              sourceName: prepared.sourceName,
              sourceSlug: prepared.sourceSlug,
              sourceListingId: prepared.sourceListingId,
              sourceUrl: prepared.sourceUrl,
              sourceRecordKey: prepared.sourceRecordKey,
              firstImportedAt: now,
              lastImportedAt: now,
              lastSeenAt: now,
              lastCheckedAt: now,
              lastSuccessfulSyncAt: now,
              importStatus: 'imported',
              sourceStatus: prepared.sourceStatus,
              consecutiveMissingScans: 0,
              firstMissingAt: null,
              lastImportError: null,
              adminReviewStatus: 'pending_review',
              normalized: prepared.normalized,
              validationWarnings: prepared.validationWarnings,
              completenessScore: prepared.completenessScore,
              dataQuality: prepared.dataQuality,
              normalizationDetails: prepared.normalizationDetails,
              fieldProvenance: prepared.fieldProvenance,
              extractionTimestamp: prepared.extractionTimestamp,
              sourcePublicationDate: prepared.sourcePublicationDate,
              possibleCrossSourceMatches: crossMatches,
              rawSourceData: prepared.rawSourceData || {},
            });

            await recordPropertyHistoryEntries({
              importedProperty: created,
              changes: [
                {
                  changeType: 'source_status_change',
                  fieldPath: 'sourceStatus',
                  previousValue: null,
                  newValue: created.sourceStatus,
                },
              ],
              origin: 'source_observation',
              importBatchId,
              changedBy: triggeredBy,
              note: 'Discovered new property during synchronization.',
              changedAt: now,
            });

            insertedCount += 1;
          } catch (createErr) {
            if (createErr?.code === 11000) {
              duplicateCount += 1;
              skippedCount += 1;
              continue;
            }
            throw createErr;
          }
        } else {
          const resolvedStatus = resolveIncomingSourceStatus({
            preparedStatus: prepared.sourceStatus,
            previousStatus: existing.sourceStatus,
          });
          const mergeResult = detectPropertyChangesAndMerge({
            existingDoc: existing,
            incomingNormalized: prepared.normalized,
            incomingSourceStatus: resolvedStatus,
          });

          const existingMatchKeys = new Set(
            (existing.possibleCrossSourceMatches || []).map((m) => m.matchedSourceRecordKey)
          );
          const mergedMatches = [...(existing.possibleCrossSourceMatches || [])];
          for (const cm of crossMatches) {
            if (!existingMatchKeys.has(cm.matchedSourceRecordKey)) {
              mergedMatches.push(cm);
            }
          }

          existing.lastImportedAt = now;
          existing.lastSeenAt = now;
          existing.lastCheckedAt = now;
          existing.lastSuccessfulSyncAt = now;
          existing.consecutiveMissingScans = 0;
          existing.firstMissingAt = null;
          existing.lastImportError = null;
          existing.validationWarnings = prepared.validationWarnings;
          existing.completenessScore = prepared.completenessScore;
          existing.dataQuality = prepared.dataQuality;
          existing.normalizationDetails = prepared.normalizationDetails;
          existing.fieldProvenance = prepared.fieldProvenance;
          existing.extractionTimestamp = prepared.extractionTimestamp;
          existing.sourcePublicationDate = prepared.sourcePublicationDate ?? existing.sourcePublicationDate;
          existing.possibleCrossSourceMatches = mergedMatches;
          existing.rawSourceData = prepared.rawSourceData || existing.rawSourceData;
          existing.normalized = mergeResult.mergedNormalized;
          existing.sourceStatus = mergeResult.nextSourceStatus;

          if (!existing.sourceListingId && prepared.sourceListingId) {
            existing.sourceListingId = prepared.sourceListingId;
          }

          if (mergeResult.hasMeaningfulChanges) {
            existing.importStatus = 'updated';
            await existing.save();

            await recordPropertyHistoryEntries({
              importedProperty: existing,
              changes: mergeResult.changes,
              origin: 'source_observation',
              importBatchId,
              changedBy: triggeredBy,
              note: 'Updated existing imported property from source observation.',
              changedAt: now,
            });

            updatedCount += 1;
            if (mergeResult.hasPriceChange) priceChangesCount += 1;
            if (mergeResult.hasAvailabilityChange) availabilityChangesCount += 1;
          } else {
            existing.importStatus = 'skipped';
            await existing.save();
            unchangedCount += 1;
            skippedCount += 1;
          }
        }
      } catch (itemError) {
        failedCount += 1;
        errorSummaries.push({
          sourceRecordKey: prepared.sourceRecordKey,
          sourceUrl: prepared.sourceUrl,
          message: (itemError?.message || 'Unexpected error applying observation').slice(0, 400),
        });
      }
    }

    // Isolate individual listing detail failures into pending_verification without destroying existing fields
    if (observationResult.failedObservations.length > 0) {
      failedCount += observationResult.failedObservations.length;
      for (const failObs of observationResult.failedObservations) {
        errorSummaries.push({
          sourceRecordKey: failObs.sourceRecordKey || null,
          sourceUrl: failObs.sourceUrl || null,
          message: (failObs.error || 'Detail fetch failed').slice(0, 400),
        });
      }

      const pendingResult = await markFailedObservationsPending({
        sourceSlug: slug,
        failedObservations: observationResult.failedObservations,
        now,
        importBatchId,
        dryRun: false,
      });
      pendingVerificationCount = pendingResult.pendingVerificationCount;
      availabilityChangesCount += pendingResult.records.filter(
        (r) => r.previousStatus !== r.newStatus
      ).length;
    }

    // Only transition unseen listings to not_seen / removed on verified COMPLETE FULL SNAPSHOT scans!
    if (scanCompleteness.isComplete && !scanCompleteness.incrementalOnly) {
      const missingResult = await reconcileMissingListings({
        sourceSlug: slug,
        seenRecordKeys: [...processedRecordKeys],
        scanSucceeded: true,
        removalThresholdScans: sourceDoc.removalThresholdScans,
        removalVerificationWindowHours: sourceDoc.removalVerificationWindowHours,
        now,
        importBatchId,
        dryRun: false,
      });
      notSeenCount = missingResult.notSeenCount;
      removedCount = missingResult.removedCount;
      availabilityChangesCount += missingResult.transitions.filter(
        (t) => t.previousStatus !== t.newStatus
      ).length;
    }

    if (scanCompleteness.status === 'failed') {
      executionStatus = 'failed';
    } else if (!scanCompleteness.isComplete || failedCount > 0) {
      executionStatus = 'partial';
    } else {
      executionStatus = 'completed';
    }

    const completedAt = new Date();
    const safeErrors = errorSummaries.slice(0, 25);

    const updatedLog = await PropertyImportLog.findByIdAndUpdate(
      runningLog._id,
      {
        $set: {
          completedAt,
          discoveredCount,
          insertedCount,
          updatedCount,
          unchangedCount,
          skippedCount,
          failedCount,
          duplicateCount,
          notSeenCount,
          removedCount,
          pendingVerificationCount,
          priceChangesCount,
          availabilityChangesCount,
          scanCompleteness,
          errorSummaries: safeErrors,
          executionStatus,
        },
      },
      { returnDocument: 'after' }
    ).lean();

    const sourceSetUpdate = {
      lastSyncCompletedAt: completedAt,
      lastSyncStatus: executionStatus,
      lastSyncError: safeErrors[0]?.message || '',
      lastSyncSummary: `Discovered ${discoveredCount}, inserted ${insertedCount}, updated ${updatedCount}, unchanged ${unchangedCount}, failed ${failedCount}.`,
    };
    if (executionStatus === 'completed') {
      sourceSetUpdate.lastSuccessfulSyncAt = completedAt;
    }

    await PropertySource.updateOne(
      { _id: sourceDoc._id },
      {
        $set: sourceSetUpdate,
        $inc: {
          totalImported: insertedCount,
          totalUpdated: updatedCount,
          totalSkipped: skippedCount,
          totalFailed: failedCount,
        },
      }
    );

    return {
      executed: true,
      dryRun: false,
      sourceSlug: slug,
      executionId,
      importBatchId,
      executionStatus,
      staleLockRecovered: lockAttempt.staleRecovered,
      scanCompleteness,
      summary: {
        discoveredCount,
        insertedCount,
        updatedCount,
        unchangedCount,
        skippedCount,
        failedCount,
        duplicateCount,
        notSeenCount,
        removedCount,
        pendingVerificationCount,
        priceChangesCount,
        availabilityChangesCount,
      },
      importLog: updatedLog,
    };
  } catch (fatalError) {
    const completedAt = new Date();
    await PropertyImportLog.updateOne(
      { _id: runningLog._id },
      {
        $set: {
          completedAt,
          executionStatus: 'failed',
          scanCompleteness,
          errorSummaries: [
            ...errorSummaries.slice(0, 20),
            { message: (fatalError?.message || 'Fatal synchronization failure').slice(0, 400) },
          ],
        },
      }
    );
    await PropertySource.updateOne(
      { _id: sourceDoc._id },
      {
        $set: {
          lastSyncCompletedAt: completedAt,
          lastSyncStatus: 'failed',
          lastSyncError: (fatalError?.message || 'Fatal synchronization failure').slice(0, 300),
        },
      }
    );
    throw fatalError;
  } finally {
    await releaseSyncLock({
      sourceSlug: slug,
      lockOwner: lockAttempt.lockOwner,
    });
  }
};
