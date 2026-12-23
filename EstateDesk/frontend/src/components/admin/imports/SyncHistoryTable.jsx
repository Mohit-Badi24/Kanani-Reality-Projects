import { useState } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { EmptyState } from '../../EmptyState';
import { CloseIcon, EyeIcon } from '../../Icons';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { Pagination } from '../../ui/Pagination';
import { TableSkeleton } from '../../ui/Skeletons';
import { formatDate } from '../../../utils/formatters';

const STATUS_OPTIONS = [
  'All',
  'completed',
  'partial',
  'failed',
  'dry_run',
  'skipped_locked',
  'recovered_interrupted',
  'running',
];

const TRIGGER_OPTIONS = [
  'All',
  'manual_sync',
  'scheduled_sync',
  'dry_run_poc',
  'manual_batch',
  'recovery',
];

const formatTimestamp = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
};

export function SyncHistoryTable({
  runs,
  pagination,
  sources,
  filters,
  onFilterChange,
  onResetFilters,
  onPageChange,
  loading,
  error,
  onRetry,
}) {
  const [selectedRun, setSelectedRun] = useState(null);

  const sourceOptions = Array.from(
    new Map(
      (sources || []).map((s) => [
        s.sourceSlug,
        { value: s.sourceSlug, label: s.sourceName || s.sourceSlug },
      ])
    ).values()
  );

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="grid gap-3 rounded-[2px] border border-[#DED8CA] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={filters.sourceSlug}
          onChange={(e) => onFilterChange({ sourceSlug: e.target.value })}
          aria-label="Filter runs by source"
          className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
        >
          <option value="All">All Sources</option>
          {sourceOptions.map((src) => (
            <option key={src.value} value={src.value}>
              {src.label}
            </option>
          ))}
        </select>

        <select
          value={filters.executionStatus}
          onChange={(e) => onFilterChange({ executionStatus: e.target.value })}
          aria-label="Filter runs by status"
          className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
        >
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status === 'All' ? 'All Execution Statuses' : status}
            </option>
          ))}
        </select>

        <select
          value={filters.triggerType}
          onChange={(e) => onFilterChange({ triggerType: e.target.value })}
          aria-label="Filter runs by trigger type"
          className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
        >
          {TRIGGER_OPTIONS.map((tr) => (
            <option key={tr} value={tr}>
              {tr === 'All' ? 'All Trigger Types' : tr}
            </option>
          ))}
        </select>

        <Button variant="secondary" size="sm" onClick={onResetFilters}>
          Reset Filters
        </Button>
      </div>

      {error && (
        <div className="space-y-3">
          <AlertBanner type="error" message={error} />
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : runs.length === 0 ? (
        <EmptyState
          title="No synchronization history found"
          description="Synchronization run records appear here whenever manual, dry-run, or scheduled runs occur."
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-[2px] border border-[#DED8CA] bg-white lg:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DED8CA] bg-[#F8F6F1] text-[10px] font-semibold uppercase tracking-[0.15em] text-[#57595D]">
                  <th className="px-3.5 py-3">Execution & Source</th>
                  <th className="px-3.5 py-3">Window</th>
                  <th className="px-3.5 py-3">Status & Completeness</th>
                  <th className="px-3.5 py-3">Disc / New / Upd / Unch</th>
                  <th className="px-3.5 py-3">Price / Avail Δ</th>
                  <th className="px-3.5 py-3">Miss / Rem / Verif / Err / Dup</th>
                  <th className="px-3.5 py-3 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DC] tabular-nums">
                {runs.map((run) => (
                  <tr key={run._id} className="hover:bg-[#FAF8F4]">
                    <td className="px-3.5 py-3 align-top">
                      <p className="font-semibold text-[#181A1C]">{run.sourceName}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#77746C]">
                        {(run.executionId || run.importBatchId || '').slice(0, 18)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#57595D]">{run.triggerType}</p>
                    </td>
                    <td className="px-3.5 py-3 align-top text-[#57595D]">
                      <p>Start: {formatTimestamp(run.startedAt)}</p>
                      <p className="mt-0.5">End: {formatTimestamp(run.completedAt)}</p>
                    </td>
                    <td className="px-3.5 py-3 align-top">
                      <StatusBadge value={run.executionStatus} />
                      <p className="mt-1 text-[11px] text-[#57595D]">
                        Scan: {run.scanCompleteness?.status || 'n/a'}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 align-top font-medium text-[#181A1C]">
                      {run.discoveredCount} / +{run.insertedCount} / {run.updatedCount} /{' '}
                      {run.unchangedCount ?? run.skippedCount ?? 0}
                    </td>
                    <td className="px-3.5 py-3 align-top text-[#57595D]">
                      {run.priceChangesCount ?? 0} / {run.availabilityChangesCount ?? 0}
                    </td>
                    <td className="px-3.5 py-3 align-top text-[#57595D]">
                      {run.notSeenCount ?? 0} / {run.removedCount ?? 0} /{' '}
                      {run.pendingVerificationCount ?? 0} /{' '}
                      <span className={run.failedCount > 0 ? 'font-semibold text-[#9B2219]' : ''}>
                        {run.failedCount ?? 0}
                      </span>{' '}
                      / {run.duplicateCount ?? 0}
                    </td>
                    <td className="px-3.5 py-3 text-right align-top">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedRun(run)}
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        Report
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:hidden">
            {runs.map((run) => (
              <article
                key={run._id}
                className="rounded-[2px] border border-[#DED8CA] bg-white p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#181A1C]">{run.sourceName}</span>
                  <StatusBadge value={run.executionStatus} />
                </div>
                <p className="mt-1 font-mono text-[11px] text-[#77746C]">
                  {run.executionId || run.importBatchId}
                </p>
                <p className="mt-1 text-[#57595D]">
                  {run.triggerType} &middot; {formatTimestamp(run.startedAt)} &rarr;{' '}
                  {formatTimestamp(run.completedAt)}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-1.5 border-y border-[#EBE6DC] py-2.5 tabular-nums text-[#57595D]">
                  <span>Discovered: {run.discoveredCount}</span>
                  <span>New / Upd: +{run.insertedCount} / {run.updatedCount}</span>
                  <span>Price / Avail Δ: {run.priceChangesCount ?? 0} / {run.availabilityChangesCount ?? 0}</span>
                  <span>Missing / Rem: {run.notSeenCount ?? 0} / {run.removedCount ?? 0}</span>
                  <span>Pending Verif: {run.pendingVerificationCount ?? 0}</span>
                  <span className={run.failedCount > 0 ? 'font-semibold text-[#9B2219]' : ''}>
                    Failed / Dup: {run.failedCount ?? 0} / {run.duplicateCount ?? 0}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => setSelectedRun(run)}
                >
                  Inspect Full Report
                </Button>
              </article>
            ))}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemLabel="sync runs"
            onPageChange={onPageChange}
          />
        </>
      )}

      {/* Run Detail Modal */}
      {selectedRun && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/65 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedRun(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DED8CA] pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
                  Synchronization Execution Report
                </p>
                <h3 className="mt-1 font-serif text-2xl text-[#181A1C]">
                  {selectedRun.sourceName}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-[#77746C]">
                  Exec: {selectedRun.executionId || '—'} &middot; Batch: {selectedRun.importBatchId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRun(null)}
                className="rounded-[2px] border border-[#DED8CA] bg-white p-1.5 text-[#57595D] hover:text-[#181A1C]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge value={selectedRun.executionStatus} />
                <span className="text-[#57595D]">Mode: {selectedRun.mode}</span>
                <span className="text-[#57595D]">Trigger: {selectedRun.triggerType}</span>
                <span className="text-[#57595D]">
                  Started: {formatDate(selectedRun.startedAt)}
                </span>
              </div>

              <div className="rounded-[2px] border border-[#DED8CA] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#936F2B]">
                  Scan Completeness Verification
                </p>
                <p className="mt-1 font-medium text-[#181A1C]">
                  Status: {selectedRun.scanCompleteness?.status || 'n/a'} (Complete:{' '}
                  {selectedRun.scanCompleteness?.isComplete ? 'Yes' : 'No'})
                </p>
                <p className="mt-1 text-[#57595D]">
                  Pages: {selectedRun.scanCompleteness?.processedPages ?? 0} /{' '}
                  {selectedRun.scanCompleteness?.expectedPages ?? '—'} &middot; Failed Pages:{' '}
                  {selectedRun.scanCompleteness?.failedPages ?? 0}
                </p>
                {selectedRun.scanCompleteness?.reason && (
                  <p className="mt-1 text-[#77746C]">{selectedRun.scanCompleteness.reason}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-[2px] border border-[#DED8CA] bg-white p-4 sm:grid-cols-3 tabular-nums">
                <div>Discovered: <strong>{selectedRun.discoveredCount}</strong></div>
                <div>Inserted: <strong>{selectedRun.insertedCount}</strong></div>
                <div>Updated: <strong>{selectedRun.updatedCount}</strong></div>
                <div>Unchanged: <strong>{selectedRun.unchangedCount ?? 0}</strong></div>
                <div>Price Δ: <strong>{selectedRun.priceChangesCount ?? 0}</strong></div>
                <div>Availability Δ: <strong>{selectedRun.availabilityChangesCount ?? 0}</strong></div>
                <div>Not Seen: <strong>{selectedRun.notSeenCount ?? 0}</strong></div>
                <div>Removed: <strong>{selectedRun.removedCount ?? 0}</strong></div>
                <div>Pending Verif: <strong>{selectedRun.pendingVerificationCount ?? 0}</strong></div>
                <div>Failed: <strong>{selectedRun.failedCount ?? 0}</strong></div>
                <div>Duplicates: <strong>{selectedRun.duplicateCount ?? 0}</strong></div>
                <div>Lock Acquired: <strong>{selectedRun.lockAcquired ? 'Yes' : 'No'}</strong></div>
              </div>

              {selectedRun.lockMessage && (
                <p className="text-[#57595D]">Lock Note: {selectedRun.lockMessage}</p>
              )}

              <div className="rounded-[2px] border border-[#DED8CA] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9B2219]">
                  Error Summaries ({selectedRun.errorSummaries?.length || 0})
                </p>
                {!selectedRun.errorSummaries || selectedRun.errorSummaries.length === 0 ? (
                  <p className="mt-2 text-[#57595D]">No errors recorded during this execution.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {selectedRun.errorSummaries.map((err, idx) => (
                      <li
                        key={idx}
                        className="rounded-[2px] border border-[#E8C5C2] bg-[#FDF3F2] p-2.5 text-[#9B2219]"
                      >
                        <p className="font-medium">{err.message}</p>
                        {(err.sourceRecordKey || err.sourceUrl) && (
                          <p className="mt-1 font-mono text-[11px] text-[#77746C]">
                            {err.sourceRecordKey || err.sourceUrl}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
