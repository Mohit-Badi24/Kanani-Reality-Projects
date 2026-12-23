import { useState } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { ConfirmModal } from '../../ConfirmModal';
import { EmptyState } from '../../EmptyState';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { formatDate } from '../../../utils/formatters';

export function SourceManagementPanel({
  sources,
  adapters,
  locks,
  loading,
  error,
  onRetry,
  onUpdateSchedule,
  busySlug,
}) {
  const [intervalDrafts, setIntervalDrafts] = useState({});
  const [confirmState, setConfirmState] = useState(null);

  const lockMap = new Map((locks || []).map((l) => [l.sourceSlug, l]));

  // Merge registered adapters with existing DB source rows so even dry-run-only adapters appear consistently
  const mergedSources = (() => {
    const map = new Map();
    for (const adapter of adapters || []) {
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
        lastSyncStartedAt: null,
        lastSyncCompletedAt: null,
        lastSuccessfulSyncAt: null,
        lastSyncStatus: 'never',
        lastSyncError: '',
        configuredInDb: false,
      });
    }
    for (const src of sources || []) {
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

  const handleConfirm = async () => {
    if (!confirmState?.action) return;
    try {
      await confirmState.action();
    } finally {
      setConfirmState(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
            Provider Registry & Compliance
          </p>
          <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
            Source Configuration Management
          </h2>
          <p className="mt-1 text-xs text-[#57595D]">
            Protected sources remain read-locked to dry-run mode. Arbitrary scraping URLs and
            source credentials are excluded by architecture.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onRetry} loading={loading}>
          Refresh Sources
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {mergedSources.length === 0 ? (
        <EmptyState
          title="No property sources configured"
          description="Registered synchronization providers will appear here once initialized."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {mergedSources.map((src) => {
            const isProtected =
              src.sourceSlug === 'vital_space' || src.allowPersistentImport === false;
            const authStatus = src.authorization?.status;
            const badgeValue =
              src.sourceSlug === 'vital_space'
                ? 'Dry-Run Only'
                : authStatus === 'pending_authorization'
                  ? 'pending_authorization'
                  : authStatus === 'sandbox_only'
                    ? 'sandbox_only'
                    : isProtected
                      ? 'Dry-Run Only'
                      : 'Authorized';
            const connectionLabel =
              src.integrationType === 'synthetic'
                ? 'Synthetic Sandbox'
                : src.integrationType === 'dry_run_poc'
                  ? 'Dry-Run PoC Only'
                  : src.liveEnabled
                    ? 'Live Feed Enabled'
                    : src.isConfigured
                      ? 'Configured (Live Disabled)'
                      : 'Live Disabled (No Credentials)';
            const fieldPerms = src.authorization?.fieldPermissions;
            const lockInfo = lockMap.get(src.sourceSlug);
            const isLocked = lockInfo?.jobStatus === 'active';
            const draftInterval =
              intervalDrafts[src.sourceSlug] ?? String(src.syncIntervalMinutes || 360);
            const isBusy = busySlug === src.sourceSlug;

            return (
              <article
                key={src.sourceSlug}
                className="flex flex-col justify-between rounded-[2px] border border-[#DED8CA] bg-white p-5"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EBE6DC] pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-xl text-[#181A1C]">{src.sourceName}</h3>
                        <StatusBadge value={badgeValue} />
                        {isLocked && <StatusBadge value="running" label="Locked / Active" />}
                      </div>
                      <p className="mt-1 text-xs text-[#77746C]">
                        Slug: <code className="font-mono">{src.sourceSlug}</code> &middot; Type:{' '}
                        <code className="font-mono">{src.integrationType || 'synthetic'}</code>{' '}
                        &middot;{' '}
                        {src.sourceBaseUrl ? (
                          <a
                            href={src.sourceBaseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
                          >
                            {src.sourceBaseUrl}
                          </a>
                        ) : (
                          'No live endpoint configured'
                        )}
                      </p>
                    </div>
                  </div>

                  {src.sourceSlug === 'vital_space' && (
                    <div className="rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] p-3 text-xs leading-relaxed text-[#72541D]">
                      <strong>Vital Space / Protected Restriction:</strong> Persistent importing
                      and automated scheduling are permanently locked by the backend until explicit
                      provider authorization is granted.
                    </div>
                  )}

                  {src.sourceSlug !== 'vital_space' && isProtected && (
                    <div className="rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] p-3 text-xs leading-relaxed text-[#72541D]">
                      <strong>Authorization Gate Active:</strong> Live external retrieval is disabled
                      by default (<code className="font-mono">PARTNER_FEED_ENABLED=false</code>).
                      Verify partner credentials, base URL, and written field permissions before
                      enabling persistent sync.
                    </div>
                  )}

                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-[#77746C]">Connection State</dt>
                      <dd className="mt-0.5 font-semibold text-[#181A1C]">{connectionLabel}</dd>
                    </div>
                    <div>
                      <dt className="text-[#77746C]">Persistent Sync Permission</dt>
                      <dd className="mt-0.5 font-semibold text-[#181A1C]">
                        {src.allowPersistentImport ? 'Permitted' : 'Locked / Disabled'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#77746C]">Scheduler State</dt>
                      <dd className="mt-0.5 font-semibold text-[#181A1C]">
                        {src.scheduleEnabled ? 'Scheduled' : 'Manual Only'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#77746C]">Sync Interval</dt>
                      <dd className="mt-0.5 font-semibold text-[#181A1C] tabular-nums">
                        {src.syncIntervalMinutes || 360} min
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#77746C]">Last Sync Attempt</dt>
                      <dd className="mt-0.5 text-[#181A1C] tabular-nums">
                        {formatDate(src.lastSyncCompletedAt || src.lastSyncStartedAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#77746C]">Last Successful Sync</dt>
                      <dd className="mt-0.5 text-[#181A1C] tabular-nums">
                        {formatDate(src.lastSuccessfulSyncAt)}
                      </dd>
                    </div>
                  </dl>

                  {src.authorization?.basis && (
                    <div className="rounded-[2px] border border-[#EBE6DC] bg-[#FAF8F4] p-3 text-xs text-[#57595D]">
                      <p>
                        <strong className="text-[#181A1C]">Authorization Basis:</strong>{' '}
                        {src.authorization.basis}
                      </p>
                      {fieldPerms && (
                        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#77746C]">
                          <span>
                            Store Desc: <strong>{fieldPerms.storeDescription ? 'Yes' : 'No'}</strong>
                          </span>
                          <span>
                            Publish Desc:{' '}
                            <strong>{fieldPerms.publishDescription ? 'Yes' : 'No'}</strong>
                          </span>
                          <span>
                            Store Image Refs:{' '}
                            <strong>{fieldPerms.storeImageReferences ? 'Yes' : 'No'}</strong>
                          </span>
                          <span>
                            Publish Image Refs:{' '}
                            <strong>{fieldPerms.publishImageReferences ? 'Yes' : 'No'}</strong>
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {src.lastSyncError && (
                    <div className="rounded-[2px] border border-[#E8C5C2] bg-[#FDF3F2] p-2.5 text-xs text-[#9B2219]">
                      Last error: {src.lastSyncError}
                    </div>
                  )}
                </div>

                {/* Permitted Schedule Configuration */}
                <div className="mt-5 border-t border-[#EBE6DC] pt-4">
                  {!src.configuredInDb || isProtected ? (
                    <p className="text-xs text-[#77746C]">
                      {isProtected
                        ? 'Scheduling controls are disabled for protected dry-run sources.'
                        : 'Run an initial synthetic sync to initialize persisted source schedule controls.'}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="min-w-[140px] flex-1">
                        <label
                          htmlFor={`interval-${src.sourceSlug}`}
                          className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
                        >
                          Interval (Minutes)
                        </label>
                        <input
                          id={`interval-${src.sourceSlug}`}
                          type="number"
                          min={5}
                          max={10080}
                          value={draftInterval}
                          onChange={(e) =>
                            setIntervalDrafts((prev) => ({
                              ...prev,
                              [src.sourceSlug]: e.target.value,
                            }))
                          }
                          className="w-full rounded-[2px] border border-[#DED8CA] px-2.5 py-1.5 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
                        />
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        loading={isBusy}
                        onClick={() => {
                          const parsed = Number(draftInterval);
                          setConfirmState({
                            title: 'Update Sync Interval',
                            message: `Update ${src.sourceName} synchronization interval to ${parsed} minutes?`,
                            confirmLabel: 'Save Interval',
                            action: () =>
                              onUpdateSchedule(src.sourceSlug, { syncIntervalMinutes: parsed }),
                          });
                        }}
                      >
                        Save Interval
                      </Button>

                      <Button
                        variant={src.scheduleEnabled ? 'danger' : 'primary'}
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmState({
                            title: src.scheduleEnabled
                              ? 'Disable Source Schedule'
                              : 'Enable Source Schedule',
                            message: src.scheduleEnabled
                              ? `Disable periodic scheduling for "${src.sourceName}"?`
                              : `Enable automated background scheduling for "${src.sourceName}"? Runs still honor MongoDB SyncLock mutual exclusion.`,
                            confirmLabel: src.scheduleEnabled ? 'Disable Schedule' : 'Enable Schedule',
                            confirmVariant: src.scheduleEnabled ? 'danger' : 'primary',
                            action: () =>
                              onUpdateSchedule(src.sourceSlug, {
                                scheduleEnabled: !src.scheduleEnabled,
                              }),
                          })
                        }
                      >
                        {src.scheduleEnabled ? 'Disable Schedule' : 'Enable Schedule'}
                      </Button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        confirmVariant={confirmState?.confirmVariant || 'primary'}
        loading={Boolean(busySlug)}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
