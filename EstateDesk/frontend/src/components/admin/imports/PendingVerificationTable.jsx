import { useState } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { ConfirmModal } from '../../ConfirmModal';
import { EmptyState } from '../../EmptyState';
import { CloseIcon, EyeIcon } from '../../Icons';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { Pagination } from '../../ui/Pagination';
import { TableSkeleton } from '../../ui/Skeletons';
import { formatDate } from '../../../utils/formatters';

const ALLOWED_MANUAL_STATUSES = [
  { value: 'available', label: 'Available (Verified Active)' },
  { value: 'sold', label: 'Sold (Confirmed Off-Market)' },
  { value: 'rented', label: 'Rented (Confirmed Leased)' },
  { value: 'removed', label: 'Removed (Confirmed Delisted)' },
];

export function PendingVerificationTable({
  properties,
  pagination,
  sources,
  sourceFilter,
  onSourceFilterChange,
  onPageChange,
  onInspectProperty,
  onConfirmStatus,
  loading,
  error,
  onRetry,
  busyId,
}) {
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [targetStatus, setTargetStatus] = useState('available');
  const [verificationNote, setVerificationNote] = useState('');
  const [confirmReady, setConfirmReady] = useState(false);

  const sourceOptions = Array.from(
    new Map(
      (sources || []).map((s) => [
        s.sourceSlug,
        { value: s.sourceSlug, label: s.sourceName || s.sourceSlug },
      ])
    ).values()
  );

  const openVerificationModal = (item) => {
    setVerifyTarget(item);
    setTargetStatus('available');
    setVerificationNote('');
    setConfirmReady(false);
  };

  const handleConfirmSubmission = async () => {
    if (!verifyTarget) return;
    try {
      await onConfirmStatus(verifyTarget._id, {
        sourceStatus: targetStatus,
        note: verificationNote.trim(),
        confirm: true,
      });
      setVerifyTarget(null);
      setConfirmReady(false);
    } catch {
      // handled cleanly by parent banner/toast
      setConfirmReady(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#DED8CA] bg-white p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
            Verification Queue
          </p>
          <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
            Pending Availability Verification
          </h2>
          <p className="mt-1 text-xs text-[#57595D]">
            Records paused due to detail-fetch timeouts, ambiguous source markup, or repeated missing
            observations. Every manual status resolution requires confirmation and writes a{' '}
            <code>PropertyHistory</code> audit entry.
          </p>
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => onSourceFilterChange(e.target.value)}
          aria-label="Filter verification queue by source"
          className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
        >
          <option value="All">All Sources</option>
          {sourceOptions.map((src) => (
            <option key={src.value} value={src.value}>
              {src.label}
            </option>
          ))}
        </select>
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
        <TableSkeleton rows={5} />
      ) : properties.length === 0 ? (
        <EmptyState
          title="No listings awaiting verification"
          description="All synchronized properties have clear verification signals right now."
        />
      ) : (
        <>
          <div className="space-y-4">
            {properties.map((item) => {
              const reason =
                item.lastImportError ||
                (item.validationWarnings && item.validationWarnings[0]) ||
                'Incomplete source signal or fetch failure during check.';

              return (
                <article
                  key={item._id}
                  className="rounded-[2px] border border-[#DED8CA] bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge value={item.sourceStatus} />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#936F2B]">
                          {item.sourceName}
                        </span>
                        <span className="text-xs text-[#77746C] tabular-nums">
                          Missing scans: <strong>{item.consecutiveMissingScans ?? 0}</strong>
                        </span>
                      </div>
                      <h3 className="font-serif text-xl text-[#181A1C]">
                        {item.normalized?.title || 'Untitled Property'}
                      </h3>
                      <p className="text-xs text-[#57595D] tabular-nums">
                        Last Seen: {formatDate(item.lastSeenAt)} &middot; Last Checked:{' '}
                        {formatDate(item.lastCheckedAt)}
                      </p>
                      <p className="mt-1 rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] px-3 py-2 text-xs text-[#72541D]">
                        Reason: {reason}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onInspectProperty(item._id)}
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyId === item._id}
                        onClick={() => openVerificationModal(item)}
                      >
                        Confirm Status
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemLabel="records awaiting verification"
            onPageChange={onPageChange}
          />
        </>
      )}

      {/* Manual Status Verification Selection Dialog */}
      {verifyTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/65 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!busyId) setVerifyTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#DED8CA] pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
                  Manual Availability Confirmation
                </p>
                <h3 className="mt-1 font-serif text-xl text-[#181A1C]">
                  {verifyTarget.normalized?.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                disabled={Boolean(busyId)}
                className="p-1 text-[#77746C] hover:text-[#181A1C]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="verify-target-status"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
                >
                  Confirmed Availability Status
                </label>
                <select
                  id="verify-target-status"
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C]"
                >
                  {ALLOWED_MANUAL_STATUSES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="verify-status-note"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
                >
                  Verification Note (Recorded in Audit History)
                </label>
                <textarea
                  id="verify-status-note"
                  rows={3}
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  maxLength={400}
                  placeholder="Describe how availability was verified..."
                  className="w-full rounded-[2px] border border-[#DED8CA] bg-white p-2.5 text-xs text-[#181A1C]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#DED8CA] pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyId)}
                onClick={() => setVerifyTarget(null)}
              >
                Cancel
              </Button>
              <Button
                variant="gold"
                size="sm"
                disabled={Boolean(busyId)}
                onClick={() => setConfirmReady(true)}
              >
                Review & Confirm
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(verifyTarget && confirmReady)}
        title="Confirm Manual Status Change"
        message={`Update "${verifyTarget?.normalized?.title}" from "${verifyTarget?.sourceStatus}" to "${targetStatus}"? Your admin identity and verification note will be permanently recorded in PropertyHistory.`}
        confirmLabel={`Confirm ${targetStatus}`}
        confirmVariant={targetStatus === 'removed' ? 'danger' : 'primary'}
        loading={Boolean(busyId)}
        onConfirm={handleConfirmSubmission}
        onCancel={() => setConfirmReady(false)}
      />
    </div>
  );
}
