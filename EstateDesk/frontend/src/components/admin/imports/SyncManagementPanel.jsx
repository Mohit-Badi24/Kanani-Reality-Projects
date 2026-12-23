import { useState } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { ConfirmModal } from '../../ConfirmModal';
import { EmptyState } from '../../EmptyState';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { formatDate } from '../../../utils/formatters';

export function SyncManagementPanel({
  overview,
  loading,
  error,
  onRetry,
  onTriggerSync,
  onUpdateSchedule,
  onViewRunsForSource,
  busyAction,
}) {
  const [confirmTrigger, setConfirmTrigger] = useState(null);
  const [lastSyncOutcome, setLastSyncOutcome] = useState(null);

  const sources = overview?.sources || [];
  const adapters = overview?.adapters || [];
  const locks = overview?.locks || [];
  const scheduler = overview?.scheduler || { isStarted: false };
  const recentRuns = overview?.recentRuns || [];

  const lockMap = new Map(locks.map((l) => [l.sourceSlug, l]));

  const mergedRows = (() => {
    const map = new Map();
    for (const adapter of adapters) {
      map.set(adapter.sourceSlug, {
        sourceSlug: adapter.sourceSlug,
        sourceName: adapter.sourceName,
        sourceBaseUrl: adapter.sourceBaseUrl,
        integrationType: adapter.integrationType || 'synthetic',
        isConfigured: adapter.isConfigured ?? false,
        liveEnabled: adapter.liveEnabled ?? false,
        configurationIssues: adapter.configurationIssues || [],
        authorization: adapter.authorization || null,
        enabled: false,
        allowPersistentImport: Boolean(adapter.allowPersistentImport),
        scheduleEnabled: false,
        syncIntervalMinutes: 360,
        lastSyncStatus: 'never',
        totalImported: 0,
        totalUpdated: 0,
        totalSkipped: 0,
        totalFailed: 0,
        lastSyncSummary: '',
        lastSyncError: '',
        configuredInDb: false,
      });
    }
    for (const src of sources) {
      const prev = map.get(src.sourceSlug) || {};
      map.set(src.sourceSlug, {
        ...prev,
        ...src,
        integrationType: src.integrationType || prev.integrationType || 'synthetic',
        authorization: src.authorization || prev.authorization || null,
        isConfigured: prev.isConfigured ?? Boolean(src.enabled),
        liveEnabled: prev.liveEnabled ?? Boolean(src.enabled),
        configurationIssues: prev.configurationIssues || [],
        configuredInDb: true,
      });
    }
    return [...map.values()];
  })();

  const handleConfirmSync = async () => {
    if (!confirmTrigger) return;
    try {
      const res = await onTriggerSync({
        sourceSlug: confirmTrigger.sourceSlug,
        dryRun: confirmTrigger.dryRun,
      });
      if (res) {
        setLastSyncOutcome(res.result || res.importResult || res);
      }
    } finally {
      setConfirmTrigger(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Global Scheduler Runtime Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[2px] border border-[#DED8CA] bg-white p-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
            Synchronization Engine Control
          </p>
          <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
            Source Sync & Scheduling Operations
          </h2>
          <p className="mt-1 text-xs text-[#57595D]">
            Process Scheduler Loop:{' '}
            <strong className="text-[#181A1C]">
              {scheduler.isStarted ? 'Running (SYNC_SCHEDULER_ENABLED=true)' : 'Disabled by Default (Manual / On-Demand)'}
            </strong>{' '}
            &middot; Active Locks:{' '}
            <strong className="tabular-nums text-[#181A1C]">
              {locks.filter((l) => l.jobStatus === 'active').length}
            </strong>
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onRetry} loading={loading}>
          Refresh Sync Status
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {lastSyncOutcome && (
        <div className="rounded-[2px] border border-[#CBE5D6] bg-[#F3FAF6] p-4 text-xs text-[#1F6E4A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold uppercase tracking-[0.12em]">
              Latest Trigger Result ({lastSyncOutcome.sourceSlug})
            </span>
            <StatusBadge value={lastSyncOutcome.executionStatus} />
          </div>
          <p className="mt-2 tabular-nums">
            Batch: <code className="font-mono">{lastSyncOutcome.importBatchId}</code> &middot;
            Discovered: {lastSyncOutcome.summary?.discoveredCount ?? 0} &middot; New:{' '}
            {lastSyncOutcome.summary?.insertedCount ?? 0} &middot; Updated:{' '}
            {lastSyncOutcome.summary?.updatedCount ?? 0} &middot; Unchanged:{' '}
            {lastSyncOutcome.summary?.unchangedCount ?? 0} &middot; Failed:{' '}
            {lastSyncOutcome.summary?.failedCount ?? 0}
          </p>
        </div>
      )}

      {/* Per-Source Sync Cards */}
      {mergedRows.length === 0 ? (
        <EmptyState
          title="No sync sources available"
          description="Registered adapters appear here for synchronization inspection."
        />
      ) : (
        <div className="space-y-4">
          {mergedRows.map((row) => {
            const isProtected =
              row.sourceSlug === 'vital_space' || row.allowPersistentImport === false;
            const authStatus = row.authorization?.status;
            const badgeValue =
              row.sourceSlug === 'vital_space'
                ? 'Dry-Run Only'
                : authStatus === 'pending_authorization'
                  ? 'pending_authorization'
                  : authStatus === 'sandbox_only'
                    ? 'sandbox_only'
                    : isProtected
                      ? 'Dry-Run Only'
                      : 'Authorized';
            const lock = lockMap.get(row.sourceSlug);
            const activeLock = lock?.jobStatus === 'active';
            const totalDiscoveredMetric =
              (row.totalImported || 0) + (row.totalUpdated || 0) + (row.totalSkipped || 0) + (row.totalFailed || 0);

            return (
              <div
                key={row.sourceSlug}
                className="rounded-[2px] border border-[#DED8CA] bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-[#EBE6DC] pb-4 lg:flex-row lg:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif text-xl text-[#181A1C]">{row.sourceName}</h3>
                      <StatusBadge value={badgeValue} />
                      {row.lastSyncStatus && row.lastSyncStatus !== 'never' && (
                        <StatusBadge value={row.lastSyncStatus} />
                      )}
                      {activeLock && <StatusBadge value="running" label="Lock Held" />}
                    </div>
                    <p className="mt-1 text-xs text-[#77746C]">
                      Scheduler:{' '}
                      <strong className="text-[#181A1C]">
                        {row.scheduleEnabled
                          ? `Enabled (${row.syncIntervalMinutes || 360}m)`
                          : 'Disabled'}
                      </strong>{' '}
                      &middot; Next Run: {formatDate(row.nextScheduledRunAt)} &middot; Last
                      Success: {formatDate(row.lastSuccessfulSyncAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(busyAction)}
                      loading={busyAction === `dry:${row.sourceSlug}`}
                      onClick={() =>
                        setConfirmTrigger({
                          sourceSlug: row.sourceSlug,
                          sourceName: row.sourceName,
                          dryRun: true,
                          isProtected,
                        })
                      }
                    >
                      Run Dry-Run Sync
                    </Button>

                    {!isProtected && (
                      <>
                        <Button
                          variant="gold"
                          size="sm"
                          disabled={Boolean(busyAction)}
                          loading={busyAction === `sync:${row.sourceSlug}`}
                          onClick={() =>
                            setConfirmTrigger({
                              sourceSlug: row.sourceSlug,
                              sourceName: row.sourceName,
                              dryRun: false,
                              isProtected: false,
                            })
                          }
                        >
                          Trigger Persistent Sync
                        </Button>
                        {row.configuredInDb && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              onUpdateSchedule(row.sourceSlug, {
                                scheduleEnabled: !row.scheduleEnabled,
                              })
                            }
                          >
                            {row.scheduleEnabled ? 'Pause Schedule' : 'Enable Schedule'}
                          </Button>
                        )}
                      </>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onViewRunsForSource(row.sourceSlug)}
                    >
                      View Runs
                    </Button>
                  </div>
                </div>

                {isProtected && (
                  <p className="mt-3 rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] px-3 py-2 text-xs text-[#72541D]">
                    {row.sourceSlug === 'vital_space' ? (
                      <>
                        Vital Space integration is locked to <strong>Dry-Run Only</strong>.
                        Persistent database ingestion and scheduled syncing remain blocked at the
                        backend.
                      </>
                    ) : (
                      <>
                        <strong>Live Sync Disabled:</strong> {row.sourceName} requires active
                        partner configuration (<code className="font-mono">PARTNER_FEED_ENABLED=true</code>)
                        and explicit source authorization before persistent sync or scheduling can
                        run.
                      </>
                    )}
                  </p>
                )}

                <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <span className="text-[#77746C]">Last Sync</span>
                    <p className="mt-0.5 font-medium text-[#181A1C] tabular-nums">
                      {formatDate(row.lastSyncCompletedAt || row.lastSyncStartedAt)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#77746C]">Cumulative Processed</span>
                    <p className="mt-0.5 font-semibold text-[#181A1C] tabular-nums">
                      {totalDiscoveredMetric}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#77746C]">Inserted / Updated</span>
                    <p className="mt-0.5 font-semibold text-[#1F6E4A] tabular-nums">
                      {row.totalImported ?? 0} / {row.totalUpdated ?? 0}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#77746C]">Skipped / Failed</span>
                    <p className="mt-0.5 font-semibold text-[#57595D] tabular-nums">
                      {row.totalSkipped ?? 0} /{' '}
                      <span className={row.totalFailed > 0 ? 'text-[#9B2219]' : ''}>
                        {row.totalFailed ?? 0}
                      </span>
                    </p>
                  </div>
                  <div>
                    <span className="text-[#77746C]">Last Summary</span>
                    <p className="mt-0.5 truncate text-[#57595D]">
                      {row.lastSyncSummary || 'No run executed yet'}
                    </p>
                  </div>
                </div>

                {row.lastSyncError && (
                  <p className="mt-3 text-xs text-[#9B2219]">
                    Last Error: {row.lastSyncError}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Runs Preview */}
      {recentRuns.length > 0 && (
        <section className="rounded-[2px] border border-[#DED8CA] bg-white p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
            Latest Synchronization Executions
          </p>
          <div className="mt-3 divide-y divide-[#EBE6DC]">
            {recentRuns.map((run) => (
              <div
                key={run._id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#181A1C]">{run.sourceName}</span>
                  <StatusBadge value={run.executionStatus} />
                  <span className="text-[#77746C]">{run.triggerType}</span>
                </div>
                <span className="text-[#57595D] tabular-nums">
                  {formatDate(run.startedAt)} &middot; {run.discoveredCount} found &middot;{' '}
                  {run.scanCompleteness?.status || 'n/a'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmTrigger)}
        title={`Confirm ${confirmTrigger?.dryRun ? 'Dry-Run' : 'Persistent'} Synchronization`}
        message={
          confirmTrigger
            ? `Source: ${confirmTrigger.sourceName} (${confirmTrigger.sourceSlug}). Mode: ${
                confirmTrigger.dryRun
                  ? 'DRY-RUN ONLY (inspects changes without modifying stored ImportedProperty records).'
                  : 'PERSISTENT SYNC (writes updates, change history, and availability tracking under MongoDB SyncLock).'
              }${
                confirmTrigger.isProtected
                  ? ' Note: This source is authorization-locked to Dry-Run Only.'
                  : ''
              }`
            : ''
        }
        confirmLabel={confirmTrigger?.dryRun ? 'Run Dry-Run' : 'Run Persistent Sync'}
        confirmVariant={confirmTrigger?.dryRun ? 'primary' : 'gold'}
        loading={Boolean(busyAction)}
        onConfirm={handleConfirmSync}
        onCancel={() => setConfirmTrigger(null)}
      />
    </div>
  );
}
