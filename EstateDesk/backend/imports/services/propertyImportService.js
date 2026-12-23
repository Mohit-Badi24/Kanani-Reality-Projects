import crypto from 'node:crypto';
import ImportedProperty from '../../models/ImportedProperty.js';
import PropertyImportLog from '../../models/PropertyImportLog.js';
import PropertySource from '../../models/PropertySource.js';
import { ApiError } from '../../utils/ApiError.js';
import { normalizeSourceUrl } from '../utils/normalizeSourceUrl.js';
import { normalizeSourceName } from '../utils/sourceRecordKey.js';
import {
  deduplicateBatchRecords,
  detectCrossSourceMatches,
  findExistingImportedProperty,
} from './propertyDeduplicationService.js';
import {
  computeSafeMergeAndChanges,
  recordPropertyHistoryEntries,
} from './propertyHistoryService.js';
import {
  markFailedObservationsPending,
  reconcileMissingListings,
  resolveIncomingSourceStatus,
} from './propertyStatusService.js';
import { validateImportBatch } from './propertyValidationService.js';

export const PROTECTED_DISALLOWED_PERSISTENT_SOURCES = new Set(['vital_space']);

const upsertSourceConfig = async ({
  sourceName,
  sourceSlug,
  sourceBaseUrl,
  removalThresholdScans = 3,
  removalVerificationWindowHours = 72,
  dryRun = false,
}) => {
  const existing = await PropertySource.findOne({ sourceSlug });
  if (existing || dryRun) {
    return (
      existing || {
        sourceName,
        sourceSlug,
        sourceBaseUrl,
        enabled: true,
        allowPersistentImport: !PROTECTED_DISALLOWED_PERSISTENT_SOURCES.has(sourceSlug),
        removalThresholdScans,
        removalVerificationWindowHours,
      }
    );
  }

  return PropertySource.findOneAndUpdate(
    { sourceSlug },
    {
      $setOnInsert: {
        sourceName,
        sourceSlug,
        sourceBaseUrl,
        enabled: true,
        allowPersistentImport: !PROTECTED_DISALLOWED_PERSISTENT_SOURCES.has(sourceSlug),
        removalThresholdScans,
        removalVerificationWindowHours,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );
};

export const importPropertyBatch = async ({
  sourceName,
  sourceBaseUrl,
  records = [],
  dryRun = false,
  triggeredBy = null,
  scanSucceeded = false,
  seenRecordKeys = null,
  failedObservations = [],
  now = new Date(),
  removalThresholdScans = 3,
  removalVerificationWindowHours = 72,
} = {}) => {
  const startedAt = now instanceof Date ? now : new Date(now);
  const importBatchId = `batch_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  // 1. Validate envelope & individual records
  const validation = validateImportBatch({ sourceName, sourceBaseUrl, records });
  if (!validation.envelopeValid) {
    throw new ApiError(400, validation.envelopeErrors.join(' '));
  }

  const sourceSlug = validation.sourceSlug || normalizeSourceName(sourceName);
  const baseUrlCheck = sourceBaseUrl
    ? normalizeSourceUrl(sourceBaseUrl)
    : { valid: true, canonicalUrl: `https://source.invalid/${sourceSlug}` };
  const resolvedBaseUrl = baseUrlCheck.canonicalUrl;

  // 2. Enforce PropertySource access & licensing policy (Vital Space stays dry-run only unless explicitly cleared)
  const sourceDoc = await upsertSourceConfig({
    sourceName,
    sourceSlug,
    sourceBaseUrl: resolvedBaseUrl,
    removalThresholdScans,
    removalVerificationWindowHours,
    dryRun,
  });

  if (!sourceDoc.enabled) {
    throw new ApiError(403, `Import source '${sourceName}' is currently disabled.`);
  }

  if (!dryRun && !sourceDoc.allowPersistentImport) {
    throw new ApiError(
      403,
      `Persistent database import is disabled for source '${sourceName}' pending content authorization. Run with dryRun=true instead.`
    );
  }

  // 3. Deduplicate inside incoming batch
  const { uniqueBatch, duplicatesInBatch } = deduplicateBatchRecords(validation.validRecords);

  const counters = {
    discoveredCount: records.length,
    insertedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    failedCount: validation.invalidRecords.length,
    duplicateCount: duplicatesInBatch.length,
    notSeenCount: 0,
    removedCount: 0,
    pendingVerificationCount: 0,
  };

  const errorSummaries = validation.invalidRecords.map((errItem) => ({
    sourceRecordKey: null,
    sourceUrl: errItem.sourceUrl,
    message: errItem.errors.join('; ').slice(0, 400),
  }));

  const outcomes = [];

  let importLog = null;
  if (!dryRun) {
    await PropertySource.updateOne(
      { _id: sourceDoc._id },
      { $set: { lastSyncStartedAt: startedAt, lastSyncStatus: 'running' } }
    );
    importLog = await PropertyImportLog.create({
      sourceName,
      sourceSlug,
      importBatchId,
      mode: 'persistent',
      triggeredBy,
      startedAt,
      discoveredCount: records.length,
      executionStatus: 'running',
    });
  }

  const processUpdate = async (existingDoc, prepared, crossMatches) => {
    const resolvedStatus = resolveIncomingSourceStatus({
      preparedStatus: prepared.sourceStatus,
      previousStatus: existingDoc.sourceStatus,
    });

    const { mergedNormalized, changes, hasMeaningfulChanges } = computeSafeMergeAndChanges({
      existingDoc,
      incomingNormalized: prepared.normalized,
      incomingSourceStatus: resolvedStatus,
    });

    // Preserve previous cross-source matches and append new ones cleanly
    const existingMatchKeys = new Set(
      (existingDoc.possibleCrossSourceMatches || []).map((m) => m.matchedSourceRecordKey)
    );
    const mergedMatches = [...(existingDoc.possibleCrossSourceMatches || [])];
    for (const cm of crossMatches) {
      if (!existingMatchKeys.has(cm.matchedSourceRecordKey)) {
        mergedMatches.push(cm);
      }
    }

    if (!hasMeaningfulChanges) {
      counters.skippedCount += 1;
      outcomes.push({
        sourceRecordKey: prepared.sourceRecordKey,
        action: dryRun ? 'would_skip_unchanged' : 'skipped',
        changesCount: 0,
      });

      if (!dryRun) {
        existingDoc.lastImportedAt = startedAt;
        existingDoc.lastSeenAt = startedAt;
        existingDoc.lastCheckedAt = startedAt;
        existingDoc.lastSuccessfulSyncAt = startedAt;
        existingDoc.importStatus = 'skipped';
        existingDoc.consecutiveMissingScans = 0;
        existingDoc.firstMissingAt = null;
        existingDoc.lastImportError = null;
        existingDoc.validationWarnings = prepared.validationWarnings;
        existingDoc.completenessScore = prepared.completenessScore;
        existingDoc.dataQuality = prepared.dataQuality;
        existingDoc.normalizationDetails = prepared.normalizationDetails;
        existingDoc.fieldProvenance = prepared.fieldProvenance;
        existingDoc.extractionTimestamp = prepared.extractionTimestamp;
        existingDoc.sourcePublicationDate = prepared.sourcePublicationDate ?? existingDoc.sourcePublicationDate;
        existingDoc.possibleCrossSourceMatches = mergedMatches;
        await existingDoc.save();
      }
      return;
    }

    counters.updatedCount += 1;
    outcomes.push({
      sourceRecordKey: prepared.sourceRecordKey,
      action: dryRun ? 'would_update' : 'updated',
      changesCount: changes.length,
      changes: changes.map((c) => c.fieldPath),
    });

    if (!dryRun) {
      existingDoc.normalized = mergedNormalized;
      existingDoc.sourceStatus = resolvedStatus;
      existingDoc.lastImportedAt = startedAt;
      existingDoc.lastSeenAt = startedAt;
      existingDoc.lastCheckedAt = startedAt;
      existingDoc.lastSuccessfulSyncAt = startedAt;
      existingDoc.importStatus = 'updated';
      existingDoc.consecutiveMissingScans = 0;
      existingDoc.firstMissingAt = null;
      existingDoc.lastImportError = null;
      existingDoc.validationWarnings = prepared.validationWarnings;
      existingDoc.completenessScore = prepared.completenessScore;
      existingDoc.dataQuality = prepared.dataQuality;
      existingDoc.normalizationDetails = prepared.normalizationDetails;
      existingDoc.fieldProvenance = prepared.fieldProvenance;
      existingDoc.extractionTimestamp = prepared.extractionTimestamp;
      existingDoc.sourcePublicationDate = prepared.sourcePublicationDate ?? existingDoc.sourcePublicationDate;
      existingDoc.rawSourceData = prepared.rawSourceData;
      existingDoc.possibleCrossSourceMatches = mergedMatches;
      await existingDoc.save();

      await recordPropertyHistoryEntries({
        importedProperty: existingDoc,
        changes,
        origin: 'importer',
        importBatchId,
        changedBy: triggeredBy,
        changedAt: startedAt,
      });
    }
  };

  // 4. Process unique validated records (handles concurrent insert race cleanly via E11000 fallback)
  for (const prepared of uniqueBatch) {
    try {
      const [existing, crossMatches] = await Promise.all([
        findExistingImportedProperty(prepared),
        detectCrossSourceMatches(prepared),
      ]);

      if (existing) {
        await processUpdate(existing, prepared, crossMatches);
        continue;
      }

      if (dryRun) {
        counters.insertedCount += 1;
        outcomes.push({
          sourceRecordKey: prepared.sourceRecordKey,
          action: 'would_insert',
          sourceStatus: prepared.sourceStatus,
          crossSourceMatches: crossMatches.length,
          warnings: prepared.validationWarnings,
        });
        continue;
      }

      try {
        const created = await ImportedProperty.create({
          sourceName: prepared.sourceName,
          sourceSlug: prepared.sourceSlug,
          sourceListingId: prepared.sourceListingId,
          sourceUrl: prepared.sourceUrl,
          sourceRecordKey: prepared.sourceRecordKey,
          firstImportedAt: startedAt,
          lastImportedAt: startedAt,
          lastSeenAt: startedAt,
          lastCheckedAt: startedAt,
          lastSuccessfulSyncAt: startedAt,
          importStatus: 'imported',
          sourceStatus: prepared.sourceStatus,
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
          rawSourceData: prepared.rawSourceData,
        });

        counters.insertedCount += 1;
        outcomes.push({
          sourceRecordKey: prepared.sourceRecordKey,
          action: 'inserted',
          importedPropertyId: created._id,
        });
      } catch (insertErr) {
        // Concurrent import race on unique sourceRecordKey / sourceUrl / sourceListingId -> handle idempotently
        if (insertErr?.code === 11000) {
          const racedExisting = await findExistingImportedProperty(prepared);
          if (racedExisting) {
            counters.duplicateCount += 1;
            await processUpdate(racedExisting, prepared, crossMatches);
            continue;
          }
        }
        throw insertErr;
      }
    } catch (err) {
      counters.failedCount += 1;
      errorSummaries.push({
        sourceRecordKey: prepared.sourceRecordKey,
        sourceUrl: prepared.sourceUrl,
        message: (err?.message || 'Unexpected record import failure').slice(0, 400),
      });
    }
  }

  // 5. Handle failed fetch / detail timeout observations without falsely marking sold/removed
  if (Array.isArray(failedObservations) && failedObservations.length > 0) {
    const failedOutcome = await markFailedObservationsPending({
      sourceSlug,
      failedObservations,
      now: startedAt,
      importBatchId,
      dryRun,
    });
    counters.pendingVerificationCount = failedOutcome.pendingVerificationCount;
  }

  // 6. Reconcile missing listings ONLY when scanSucceeded is explicitly true
  let reconciliation = { notSeenCount: 0, removedCount: 0, transitions: [] };
  if (scanSucceeded) {
    const effectiveSeenKeys = Array.isArray(seenRecordKeys)
      ? seenRecordKeys
      : uniqueBatch.map((r) => r.sourceRecordKey);
    reconciliation = await reconcileMissingListings({
      sourceSlug,
      seenRecordKeys: effectiveSeenKeys,
      scanSucceeded,
      now: startedAt,
      removalThresholdScans: sourceDoc.removalThresholdScans ?? removalThresholdScans,
      removalVerificationWindowHours:
        sourceDoc.removalVerificationWindowHours ?? removalVerificationWindowHours,
      importBatchId,
      dryRun,
    });
    counters.notSeenCount = reconciliation.notSeenCount;
    counters.removedCount = reconciliation.removedCount;
  }

  const completedAt = new Date();
  const executionStatus = dryRun
    ? 'dry_run'
    : counters.failedCount > 0 && counters.insertedCount + counters.updatedCount === 0
    ? 'failed'
    : counters.failedCount > 0
    ? 'partial'
    : 'completed';

  if (!dryRun && importLog) {
    importLog.completedAt = completedAt;
    importLog.insertedCount = counters.insertedCount;
    importLog.updatedCount = counters.updatedCount;
    importLog.skippedCount = counters.skippedCount;
    importLog.failedCount = counters.failedCount;
    importLog.duplicateCount = counters.duplicateCount;
    importLog.notSeenCount = counters.notSeenCount;
    importLog.removedCount = counters.removedCount;
    importLog.pendingVerificationCount = counters.pendingVerificationCount;
    importLog.errorSummaries = errorSummaries.slice(0, 50);
    importLog.executionStatus = executionStatus;
    await importLog.save();

    await PropertySource.updateOne(
      { _id: sourceDoc._id },
      {
        $set: {
          lastSyncCompletedAt: completedAt,
          lastSyncStatus: executionStatus,
          lastSyncSummary: `Discovered ${counters.discoveredCount}, inserted ${counters.insertedCount}, updated ${counters.updatedCount}, skipped ${counters.skippedCount}, failed ${counters.failedCount}.`,
        },
        $inc: {
          totalImported: counters.insertedCount,
          totalUpdated: counters.updatedCount,
          totalSkipped: counters.skippedCount + counters.duplicateCount,
          totalFailed: counters.failedCount,
        },
      }
    );
  }

  return {
    importBatchId,
    sourceName,
    sourceSlug,
    mode: dryRun ? 'dry_run' : 'persistent',
    executionStatus,
    startedAt,
    completedAt,
    summary: counters,
    duplicatesInBatch,
    invalidRecords: validation.invalidRecords,
    missingReconciliation: reconciliation,
    errorSummaries,
    outcomes,
  };
};
