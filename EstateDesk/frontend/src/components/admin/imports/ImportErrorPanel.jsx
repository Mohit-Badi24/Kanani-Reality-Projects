import { useState } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { ConfirmModal } from '../../ConfirmModal';
import { EmptyState } from '../../EmptyState';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { Pagination } from '../../ui/Pagination';
import { TableSkeleton } from '../../ui/Skeletons';
import { formatDate } from '../../../utils/formatters';

const sanitizeSafeErrorMessage = (msg) => {
  if (!msg || typeof msg !== 'string') return 'Execution error occurred.';
  // Never render stack traces or filesystem paths if a legacy message ever contained any
  return msg.split('\n')[0].replace(/[A-Za-z]:\\[^\s]+/g, '[redacted-path]').slice(0, 300);
};

export function ImportErrorPanel({
  runs,
  pagination,
  sources,
  onPageChange,
  loading,
  error,
  onRetryLoad,
  onSafeRetryRun,
  busyAction,
}) {
  const [confirmRetryRun, setConfirmRetryRun] = useState(null);

  const sourcePermissionMap = new Map(
    (sources || []).map((s) => [s.sourceSlug, Boolean(s.allowPersistentImport)])
  );

  const handleConfirmRetry = async () => {
    if (!confirmRetryRun) return;
    const isProtected =
      confirmRetryRun.sourceSlug === 'vital_space' ||
      sourcePermissionMap.get(confirmRetryRun.sourceSlug) === false;
    const forceDryRun = isProtected || confirmRetryRun.mode === 'dry_run';
    try {
      await onSafeRetryRun({
        sourceSlug: confirmRetryRun.sourceSlug,
        dryRun: forceDryRun,
      });
    } finally {
      setConfirmRetryRun(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#DED8CA] bg-white p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9B2219]">
            Failure Diagnostics & Interrupted Jobs
          </p>
          <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
            Import Errors & Attention Runs
          </h2>
          <p className="mt-1 text-xs text-[#57595D]">
            Inspect failed import batches, partial page runs, validation issues, duplicate
            conflicts, and recovered interrupted jobs. Retries are never triggered automatically.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={onRetryLoad} loading={loading}>
          Refresh Diagnostics
        </Button>
      </div>

      {error && (
        <div className="space-y-3">
          <AlertBanner type="error" message={error} />
          <Button variant="secondary" size="sm" onClick={onRetryLoad}>
            Retry Load
          </Button>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} />
      ) : runs.length === 0 ? (
        <EmptyState
          title="No failed jobs or error batches"
          description="No failed, partial, duplicate-conflicted, or interrupted synchronization jobs are present."
        />
      ) : (
        <>
          <div className="space-y-4">
            {runs.map((run) => {
              const isProtected =
                run.sourceSlug === 'vital_space' ||
                sourcePermissionMap.get(run.sourceSlug) === false;
              const canRetrySafely = run.sourceSlug === 'synthetic_test' || run.sourceSlug === 'vital_space';
              const isDryOnlyRetry = isProtected || run.mode === 'dry_run';

              return (
                <article
                  key={run._id}
                  className="rounded-[2px] border border-[#DED8CA] bg-white p-5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EBE6DC] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-lg text-[#181A1C]">{run.sourceName}</h3>
                        <StatusBadge value={run.executionStatus} />
                        {isProtected && <StatusBadge value="Dry-Run Only" />}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#77746C]">
                        Batch: {run.importBatchId} &middot; {formatDate(run.startedAt)}
                      </p>
                    </div>

                    {canRetrySafely && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(busyAction)}
                        onClick={() => setConfirmRetryRun(run)}
                      >
                        {isDryOnlyRetry ? 'Retry Safe Dry-Run' : 'Manual Re-Run'}
                      </Button>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 tabular-nums text-[#57595D]">
                    <span>Scan: {run.scanCompleteness?.status || 'n/a'}</span>
                    <span>Failed Observations: {run.failedCount ?? 0}</span>
                    <span>Duplicates Skipped: {run.duplicateCount ?? 0}</span>
                    <span>Pending Verification: {run.pendingVerificationCount ?? 0}</span>
                  </div>

                  {run.scanCompleteness?.reason && !run.scanCompleteness?.isComplete && (
                    <p className="mt-2 text-[#72541D]">
                      Completeness Note: {sanitizeSafeErrorMessage(run.scanCompleteness.reason)}
                    </p>
                  )}

                  {Array.isArray(run.errorSummaries) && run.errorSummaries.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {run.errorSummaries.slice(0, 6).map((err, idx) => (
                        <li
                          key={idx}
                          className="rounded-[2px] border border-[#E8C5C2] bg-[#FDF3F2] px-3 py-2 text-[#9B2219]"
                        >
                          <p className="font-medium">{sanitizeSafeErrorMessage(err.message)}</p>
                          {(err.sourceRecordKey || err.sourceUrl) && (
                            <p className="mt-0.5 font-mono text-[11px] text-[#77746C]">
                              {err.sourceRecordKey || err.sourceUrl}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemLabel="attention jobs"
            onPageChange={onPageChange}
          />
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmRetryRun)}
        title="Confirm Manual Retry"
        message={
          confirmRetryRun
            ? `Manually re-run "${confirmRetryRun.sourceName}" in ${
                confirmRetryRun.sourceSlug === 'vital_space' ||
                sourcePermissionMap.get(confirmRetryRun.sourceSlug) === false ||
                confirmRetryRun.mode === 'dry_run'
                  ? 'DRY-RUN'
                  : 'PERSISTENT'
              } mode?`
            : ''
        }
        confirmLabel="Execute Retry"
        confirmVariant="primary"
        loading={Boolean(busyAction)}
        onConfirm={handleConfirmRetry}
        onCancel={() => setConfirmRetryRun(null)}
      />
    </div>
  );
}
