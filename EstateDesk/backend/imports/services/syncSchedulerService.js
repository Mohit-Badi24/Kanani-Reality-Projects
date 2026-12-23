import PropertySource from '../../models/PropertySource.js';
import { ApiError } from '../../utils/ApiError.js';
import { PROTECTED_DISALLOWED_PERSISTENT_SOURCES } from './propertyImportService.js';
import { syncSource } from './propertySyncService.js';
import { recoverInterruptedSyncJobs } from './syncRecoveryService.js';

const DEFAULT_TICK_INTERVAL_MS = 60 * 1000;

class SyncSchedulerService {
  constructor() {
    this.isStarted = false;
    this.isShuttingDown = false;
    this.timer = null;
    this.tickIntervalMs = DEFAULT_TICK_INTERVAL_MS;
    this.inFlightRuns = new Map();
    this.lastTickAt = null;
  }

  /**
   * Start periodic scheduling only when explicitly enabled.
   * Performs startup recovery of interrupted locks/logs safely.
   */
  async start({
    enabled = false,
    tickIntervalMs = DEFAULT_TICK_INTERVAL_MS,
    recoverOnStart = true,
  } = {}) {
    if (!enabled) {
      return this.getStatus();
    }
    if (this.isStarted) {
      return this.getStatus();
    }

    this.isShuttingDown = false;
    this.tickIntervalMs = Math.max(1000, Number(tickIntervalMs) || DEFAULT_TICK_INTERVAL_MS);

    if (recoverOnStart) {
      await recoverInterruptedSyncJobs({ recoverAllActiveLocksOnStartup: true });
    }

    this.isStarted = true;
    this.timer = setInterval(() => {
      void this.runDueSources();
    }, this.tickIntervalMs);

    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }

    return this.getStatus();
  }

  async stop({ waitForInFlightMs = 5000 } = {}) {
    this.isShuttingDown = true;
    this.isStarted = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    const activePromises = [...this.inFlightRuns.values()];
    if (activePromises.length > 0) {
      await Promise.race([
        Promise.allSettled(activePromises),
        new Promise((resolve) => setTimeout(resolve, waitForInFlightMs)),
      ]);
    }

    return this.getStatus();
  }

  async runDueSources({ now = new Date() } = {}) {
    if (this.isShuttingDown) {
      return { triggeredSources: [] };
    }

    this.lastTickAt = now;

    const candidateSources = await PropertySource.find({
      enabled: true,
      scheduleEnabled: true,
      allowPersistentImport: true,
      sourceSlug: { $nin: [...PROTECTED_DISALLOWED_PERSISTENT_SOURCES] },
      $or: [{ nextScheduledRunAt: null }, { nextScheduledRunAt: { $lte: now } }],
    }).lean();

    const triggeredSources = [];

    for (const source of candidateSources) {
      const slug = source.sourceSlug;
      if (this.isShuttingDown || this.inFlightRuns.has(slug)) {
        continue;
      }

      const intervalMs = Math.max(5, Number(source.syncIntervalMinutes) || 360) * 60 * 1000;
      const nextRunAt = new Date(now.getTime() + intervalMs);

      await PropertySource.updateOne(
        { _id: source._id },
        {
          $set: {
            lastScheduledRunAt: now,
            nextScheduledRunAt: nextRunAt,
          },
        }
      );

      const runPromise = syncSource({
        sourceSlug: slug,
        triggerType: 'scheduled_sync',
        dryRun: false,
      })
        .catch(() => null)
        .finally(() => {
          this.inFlightRuns.delete(slug);
        });

      this.inFlightRuns.set(slug, runPromise);
      triggeredSources.push(slug);
    }

    return {
      triggeredSources,
    };
  }

  async updateSourceSchedule({
    sourceSlug,
    scheduleEnabled,
    syncIntervalMinutes,
    removalThresholdScans,
    removalVerificationWindowHours,
  }) {
    const slug = String(sourceSlug || '').trim().toLowerCase();
    const source = await PropertySource.findOne({ sourceSlug: slug });
    if (!source) {
      throw new ApiError(404, `Property source "${slug}" not found.`);
    }

    if (
      scheduleEnabled === true &&
      (PROTECTED_DISALLOWED_PERSISTENT_SOURCES.has(slug) || !source.allowPersistentImport)
    ) {
      throw new ApiError(
        403,
        `Cannot enable persistent background sync for restricted source "${source.sourceName}" (${slug}).`
      );
    }

    if (scheduleEnabled !== undefined) {
      source.scheduleEnabled = Boolean(scheduleEnabled);
      source.nextScheduledRunAt = source.scheduleEnabled ? new Date() : null;
    }

    if (syncIntervalMinutes !== undefined) {
      const interval = Number(syncIntervalMinutes);
      if (!Number.isFinite(interval) || interval < 5 || interval > 10080) {
        throw new ApiError(400, 'syncIntervalMinutes must be between 5 and 10080.');
      }
      source.syncIntervalMinutes = Math.floor(interval);
      if (source.scheduleEnabled) {
        source.nextScheduledRunAt = new Date(Date.now() + source.syncIntervalMinutes * 60 * 1000);
      }
    }

    if (removalThresholdScans !== undefined) {
      const threshold = Number(removalThresholdScans);
      if (!Number.isInteger(threshold) || threshold < 1 || threshold > 20) {
        throw new ApiError(400, 'removalThresholdScans must be an integer between 1 and 20.');
      }
      source.removalThresholdScans = threshold;
    }

    if (removalVerificationWindowHours !== undefined) {
      const hours = Number(removalVerificationWindowHours);
      if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
        throw new ApiError(400, 'removalVerificationWindowHours must be an integer between 1 and 720.');
      }
      source.removalVerificationWindowHours = hours;
    }

    await source.save();
    return source.toJSON();
  }

  getStatus() {
    return {
      isStarted: this.isStarted,
      isShuttingDown: this.isShuttingDown,
      tickIntervalMs: this.tickIntervalMs,
      activeSourceRuns: [...this.inFlightRuns.keys()],
      lastTickAt: this.lastTickAt,
    };
  }
}

export const syncSchedulerService = new SyncSchedulerService();
