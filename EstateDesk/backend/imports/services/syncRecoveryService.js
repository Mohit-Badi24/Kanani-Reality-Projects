import PropertyImportLog from '../../models/PropertyImportLog.js';
import PropertySource from '../../models/PropertySource.js';
import SyncLock from '../../models/SyncLock.js';

/**
 * Recover interrupted sync locks and incomplete 'running' logs safely after
 * a crash, forced shutdown, or lock expiration. Does not alter valid ImportedProperty records.
 */
export const recoverInterruptedSyncJobs = async ({
  staleThresholdMs = 15 * 60 * 1000,
  recoverAllActiveLocksOnStartup = false,
} = {}) => {
  const now = new Date();
  const cutoff = new Date(now.getTime() - Math.max(1000, Number(staleThresholdMs) || 900000));

  const lockFilter = recoverAllActiveLocksOnStartup
    ? { jobStatus: 'active' }
    : {
        jobStatus: 'active',
        $or: [{ expiresAt: { $lte: now } }, { acquiredAt: { $lte: cutoff } }],
      };

  const staleLocks = await SyncLock.find(lockFilter).lean();
  const affectedSlugs = [...new Set(staleLocks.map((lock) => lock.sourceSlug))];
  const recoveredExecutionIds = staleLocks.map((lock) => lock.executionId).filter(Boolean);

  let recoveredLocksCount = 0;
  if (staleLocks.length > 0) {
    const lockUpdate = await SyncLock.updateMany(
      { _id: { $in: staleLocks.map((l) => l._id) }, jobStatus: 'active' },
      {
        $set: {
          jobStatus: 'recovered',
          releasedAt: now,
        },
      }
    );
    recoveredLocksCount = lockUpdate.modifiedCount || 0;
  }

  const logOrConditions = [{ startedAt: { $lte: cutoff } }];
  if (recoveredExecutionIds.length > 0) {
    logOrConditions.push({ executionId: { $in: recoveredExecutionIds } });
  }
  if (recoverAllActiveLocksOnStartup) {
    logOrConditions.push({ startedAt: { $lte: now } });
  }

  const staleLogs = await PropertyImportLog.find({
    executionStatus: 'running',
    $or: logOrConditions,
  }).lean();

  let recoveredLogsCount = 0;
  if (staleLogs.length > 0) {
    const logSlugs = [...new Set(staleLogs.map((l) => l.sourceSlug))];
    for (const slug of logSlugs) {
      if (!affectedSlugs.includes(slug)) {
        affectedSlugs.push(slug);
      }
    }

    const logUpdate = await PropertyImportLog.updateMany(
      { _id: { $in: staleLogs.map((l) => l._id) }, executionStatus: 'running' },
      {
        $set: {
          executionStatus: 'recovered_interrupted',
          completedAt: now,
        },
        $push: {
          errorSummaries: {
            message: 'Synchronization run was interrupted and recovered safely on startup/cleanup.',
          },
        },
      }
    );
    recoveredLogsCount = logUpdate.modifiedCount || 0;
  }

  let recoveredSourcesCount = 0;
  if (affectedSlugs.length > 0) {
    const sourceUpdate = await PropertySource.updateMany(
      {
        sourceSlug: { $in: affectedSlugs },
        lastSyncStatus: 'running',
      },
      {
        $set: {
          lastSyncStatus: 'failed',
          lastSyncCompletedAt: now,
          lastSyncError: 'Previous sync run was interrupted and marked failed during recovery.',
        },
      }
    );
    recoveredSourcesCount = sourceUpdate.modifiedCount || 0;
  }

  return {
    recoveredLocksCount,
    recoveredLogsCount,
    recoveredSourcesCount,
    affectedSources: affectedSlugs,
  };
};
