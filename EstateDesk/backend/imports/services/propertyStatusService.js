import ImportedProperty from '../../models/ImportedProperty.js';
import PropertyHistory from '../../models/PropertyHistory.js';

export const resolveIncomingSourceStatus = ({
  preparedStatus,
  previousStatus = null,
  fetchFailed = false,
} = {}) => {
  if (fetchFailed) {
    return 'pending_verification';
  }
  if (preparedStatus === 'sold' || preparedStatus === 'rented' || preparedStatus === 'removed') {
    return preparedStatus;
  }
  if (preparedStatus === 'pending_verification') {
    return 'pending_verification';
  }
  if (preparedStatus === 'available') {
    return 'available';
  }
  return previousStatus || 'pending_verification';
};

/**
 * Reconciles unseen listings strictly after a COMPLETE, SUCCESSFUL scan (`scanSucceeded === true`).
 * A failed HTTP scan or network error NEVER marks listings as not_seen, removed, sold, or rented.
 */
export const reconcileMissingListings = async ({
  sourceSlug,
  seenRecordKeys = [],
  scanSucceeded = false,
  now = new Date(),
  removalThresholdScans = 3,
  removalVerificationWindowHours = 72,
  importBatchId = null,
  dryRun = false,
} = {}) => {
  if (!scanSucceeded || !sourceSlug) {
    return {
      notSeenCount: 0,
      removedCount: 0,
      transitions: [],
    };
  }

  const seenSet = new Set(seenRecordKeys);
  const candidates = await ImportedProperty.find({
    sourceSlug,
    sourceStatus: { $in: ['available', 'not_seen'] },
  });

  const verificationWindowMs = removalVerificationWindowHours * 60 * 60 * 1000;
  let notSeenCount = 0;
  let removedCount = 0;
  const transitions = [];

  for (const doc of candidates) {
    if (seenSet.has(doc.sourceRecordKey)) continue;

    const prevStatus = doc.sourceStatus;
    const nextMissingCount = (doc.consecutiveMissingScans || 0) + 1;
    const firstMissingAt = doc.firstMissingAt || now;
    const missingDurationMs = now.getTime() - firstMissingAt.getTime();

    const meetsRemovalCriteria =
      nextMissingCount >= removalThresholdScans && missingDurationMs >= verificationWindowMs;

    const targetStatus = meetsRemovalCriteria ? 'removed' : 'not_seen';

    if (targetStatus === 'removed') {
      removedCount += 1;
    } else {
      notSeenCount += 1;
    }

    transitions.push({
      importedPropertyId: doc._id,
      sourceRecordKey: doc.sourceRecordKey,
      previousStatus: prevStatus,
      newStatus: targetStatus,
      consecutiveMissingScans: nextMissingCount,
    });

    if (!dryRun) {
      doc.consecutiveMissingScans = nextMissingCount;
      doc.firstMissingAt = firstMissingAt;
      doc.lastCheckedAt = now;
      doc.sourceStatus = targetStatus;
      await doc.save();

      if (prevStatus !== targetStatus) {
        await PropertyHistory.create({
          importedProperty: doc._id,
          linkedPropertyId: doc.linkedPropertyId || null,
          sourceSlug: doc.sourceSlug,
          sourceRecordKey: doc.sourceRecordKey,
          changeType: 'source_status_change',
          fieldPath: 'sourceStatus',
          previousValue: prevStatus,
          newValue: targetStatus,
          origin: 'source_observation',
          importBatchId,
          note:
            targetStatus === 'removed'
              ? `Marked removed after ${nextMissingCount} consecutive missing scans across verification period.`
              : `Listing not seen in successful scan #${nextMissingCount}; awaiting verification before removal.`,
          changedAt: now,
        });
      }
    }
  }

  return {
    notSeenCount,
    removedCount,
    transitions,
  };
};

/**
 * Records non-destructive `pending_verification` when detail fetches fail or time out.
 * Never infers sold/rented/removed from failed HTTP calls.
 */
export const markFailedObservationsPending = async ({
  sourceSlug,
  failedObservations = [],
  now = new Date(),
  importBatchId = null,
  dryRun = false,
} = {}) => {
  if (!Array.isArray(failedObservations) || failedObservations.length === 0) {
    return { pendingVerificationCount: 0, records: [] };
  }

  let pendingVerificationCount = 0;
  const affected = [];

  for (const obs of failedObservations) {
    const query = obs.sourceRecordKey
      ? { sourceRecordKey: obs.sourceRecordKey }
      : obs.sourceUrl
      ? { sourceSlug, sourceUrl: obs.sourceUrl }
      : null;

    if (!query) continue;
    const existing = await ImportedProperty.findOne(query);
    if (!existing) continue;

    const prevStatus = existing.sourceStatus;
    pendingVerificationCount += 1;
    affected.push({
      sourceRecordKey: existing.sourceRecordKey,
      previousStatus: prevStatus,
      newStatus: 'pending_verification',
      error: obs.error || 'Detail fetch failed or timed out',
    });

    if (!dryRun) {
      existing.lastCheckedAt = now;
      existing.lastImportError = (obs.error || 'Detail fetch failed or timed out').slice(0, 500);
      existing.importStatus = 'pending_verification';
      existing.sourceStatus = 'pending_verification';
      await existing.save();

      if (prevStatus !== 'pending_verification') {
        await PropertyHistory.create({
          importedProperty: existing._id,
          linkedPropertyId: existing.linkedPropertyId || null,
          sourceSlug: existing.sourceSlug,
          sourceRecordKey: existing.sourceRecordKey,
          changeType: 'source_status_change',
          fieldPath: 'sourceStatus',
          previousValue: prevStatus,
          newValue: 'pending_verification',
          origin: 'source_observation',
          importBatchId,
          note: `Source check failed (${existing.lastImportError}); flagged pending_verification without marking sold/removed.`,
          changedAt: now,
        });
      }
    }
  }

  return {
    pendingVerificationCount,
    records: affected,
  };
};
