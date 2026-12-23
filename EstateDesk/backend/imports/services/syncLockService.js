import crypto from 'crypto';
import os from 'os';
import SyncLock from '../../models/SyncLock.js';
import { normalizeSourceName } from '../utils/sourceRecordKey.js';

export const DEFAULT_SYNC_LOCK_TTL_MS = 15 * 60 * 1000;

/**
 * Acquire a per-source synchronization lock atomically via MongoDB unique index.
 * Automatically expires stale locks past expiresAt before claiming ownership.
 */
export const acquireSyncLock = async ({
  sourceSlug,
  executionId = crypto.randomUUID(),
  ttlMs = DEFAULT_SYNC_LOCK_TTL_MS,
  triggeredBy = 'system',
}) => {
  const normalizedSlug = normalizeSourceName(sourceSlug);
  const effectiveTtlMs = Math.max(1000, Number(ttlMs) || DEFAULT_SYNC_LOCK_TTL_MS);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + effectiveTtlMs);
  const lockOwner = `${executionId}:${process.pid}:${crypto.randomUUID().slice(0, 8)}`;

  // Transition any expired active lock to 'expired' atomically so stale recovery is tracked accurately
  const expiredTransition = await SyncLock.updateOne(
    {
      sourceSlug: normalizedSlug,
      jobStatus: 'active',
      expiresAt: { $lte: now },
    },
    {
      $set: {
        jobStatus: 'expired',
        releasedAt: now,
      },
    }
  );

  try {
    const lockDoc = await SyncLock.findOneAndUpdate(
      {
        sourceSlug: normalizedSlug,
        jobStatus: { $ne: 'active' },
      },
      {
        $set: {
          sourceSlug: normalizedSlug,
          lockOwner,
          executionId,
          acquiredAt: now,
          expiresAt,
          releasedAt: null,
          jobStatus: 'active',
          metadata: {
            triggeredBy: String(triggeredBy || 'system'),
            host: os.hostname(),
            pid: process.pid,
          },
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
      }
    ).lean();

    return {
      acquired: true,
      staleRecovered: expiredTransition.modifiedCount > 0,
      lockOwner,
      executionId,
      lock: lockDoc,
    };
  } catch (error) {
    if (error?.code === 11000) {
      const existingLock = await SyncLock.findOne({ sourceSlug: normalizedSlug }).lean();
      return {
        acquired: false,
        staleRecovered: false,
        reason: 'lock_held',
        existingLock,
      };
    }
    throw error;
  }
};

/**
 * Release a synchronization lock ONLY if lockOwner still matches the active holder.
 * Prevents a slow or failing job from releasing another execution's lock.
 */
export const releaseSyncLock = async ({
  sourceSlug,
  lockOwner,
  finalStatus = 'released',
}) => {
  if (!sourceSlug || !lockOwner) {
    return { released: false, reason: 'missing_owner_or_source' };
  }

  const normalizedSlug = normalizeSourceName(sourceSlug);
  const safeStatus = finalStatus === 'recovered' ? 'recovered' : 'released';

  const result = await SyncLock.updateOne(
    {
      sourceSlug: normalizedSlug,
      lockOwner,
      jobStatus: 'active',
    },
    {
      $set: {
        jobStatus: safeStatus,
        releasedAt: new Date(),
      },
    }
  );

  return {
    released: result.modifiedCount > 0,
    reason: result.modifiedCount > 0 ? 'released' : 'owner_mismatch_or_inactive',
  };
};

/**
 * Inspect active or last known lock state for a single source.
 */
export const getSyncLockStatus = async (sourceSlug) => {
  const normalizedSlug = normalizeSourceName(sourceSlug);
  const doc = await SyncLock.findOne({ sourceSlug: normalizedSlug }).lean();
  if (!doc) {
    return {
      sourceSlug: normalizedSlug,
      locked: false,
      stale: false,
      lock: null,
    };
  }
  const now = Date.now();
  const isExpired = doc.jobStatus === 'active' && new Date(doc.expiresAt).getTime() <= now;
  return {
    sourceSlug: normalizedSlug,
    locked: doc.jobStatus === 'active' && !isExpired,
    stale: isExpired,
    lock: doc,
  };
};

export const listSyncLocks = async () => {
  return SyncLock.find().sort({ updatedAt: -1 }).lean();
};
