import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../../AlertBanner';
import { ConfirmModal } from '../../ConfirmModal';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { formatDate } from '../../../utils/formatters';

export function PropertyReviewPanel({
  propertyDoc,
  busyAction,
  onApprove,
  onReject,
  onCreateAndLink,
  onLinkExisting,
}) {
  const [rejectionReason, setRejectionReason] = useState(propertyDoc?.adminReviewReason || '');
  const [existingPropertyId, setExistingPropertyId] = useState('');
  const [localError, setLocalError] = useState('');
  const [confirmState, setConfirmState] = useState(null);

  if (!propertyDoc) return null;

  const isApproved = propertyDoc.adminReviewStatus === 'approved';
  const isLinked = Boolean(propertyDoc.linkedPropertyId);
  const linkedObj =
    propertyDoc.linkedPropertyId && typeof propertyDoc.linkedPropertyId === 'object'
      ? propertyDoc.linkedPropertyId
      : null;

  const openRejectConfirm = () => {
    const trimmed = rejectionReason.trim();
    if (!trimmed || trimmed.length < 3) {
      setLocalError('Please provide a brief rejection reason (at least 3 characters).');
      return;
    }
    setLocalError('');
    setConfirmState({
      type: 'reject',
      title: 'Reject Imported Listing',
      message: `Mark "${propertyDoc.normalized?.title}" as rejected with reason: "${trimmed}"? Rejected records cannot be published to EstateDesk.`,
      confirmLabel: 'Reject Listing',
      confirmVariant: 'danger',
      action: () => onReject(propertyDoc._id, trimmed),
    });
  };

  const openApproveConfirm = () => {
    setLocalError('');
    setConfirmState({
      type: 'approve',
      title: 'Approve Imported Listing',
      message: `Approve "${propertyDoc.normalized?.title}" for EstateDesk linking or publishing?`,
      confirmLabel: 'Approve Listing',
      confirmVariant: 'primary',
      action: () => onApprove(propertyDoc._id),
    });
  };

  const openCreateLinkConfirm = () => {
    if (!isApproved) return;
    setLocalError('');
    setConfirmState({
      type: 'create_link',
      title: 'Create & Publish EstateDesk Property',
      message: `Create a new approved EstateDesk listing from "${propertyDoc.normalized?.title}"? Existing validation rules will apply.`,
      confirmLabel: 'Create & Link Property',
      confirmVariant: 'gold',
      action: () => onCreateAndLink(propertyDoc._id),
    });
  };

  const openExistingLinkConfirm = () => {
    if (!isApproved) return;
    const trimmedId = existingPropertyId.trim();
    if (!/^[a-f\d]{24}$/i.test(trimmedId)) {
      setLocalError('Enter a valid 24-character EstateDesk Property ID to link.');
      return;
    }
    setLocalError('');
    setConfirmState({
      type: 'existing_link',
      title: 'Link to Existing EstateDesk Listing',
      message: `Link imported record "${propertyDoc.normalized?.title}" to existing EstateDesk listing ID ${trimmedId}?`,
      confirmLabel: 'Confirm Link',
      confirmVariant: 'primary',
      action: () => onLinkExisting(propertyDoc._id, trimmedId),
    });
  };

  const handleConfirm = async () => {
    if (!confirmState?.action) return;
    try {
      await confirmState.action();
    } finally {
      setConfirmState(null);
    }
  };

  return (
    <section className="rounded-[2px] border border-[#DED8CA] bg-[#FAF8F4] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8CA] pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
            Admin Stewardship
          </p>
          <h4 className="mt-0.5 font-serif text-xl text-[#181A1C]">Review & Catalog Promotion</h4>
        </div>
        <StatusBadge value={propertyDoc.adminReviewStatus} />
      </div>

      {localError && (
        <div className="mt-3">
          <AlertBanner type="error" message={localError} onDismiss={() => setLocalError('')} />
        </div>
      )}

      {propertyDoc.reviewedAt && (
        <p className="mt-3 text-xs text-[#57595D]">
          Last reviewed {formatDate(propertyDoc.reviewedAt)}
          {propertyDoc.reviewedBy?.name ? ` by ${propertyDoc.reviewedBy.name}` : ''}
          {propertyDoc.adminReviewReason ? ` · Note: "${propertyDoc.adminReviewReason}"` : ''}
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* Approval / Rejection Controls */}
        <div className="space-y-3 rounded-[2px] border border-[#DED8CA] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C]">
            1. Moderation Decision
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={Boolean(busyAction) || propertyDoc.adminReviewStatus === 'approved'}
              loading={busyAction === 'approve'}
              onClick={openApproveConfirm}
            >
              {propertyDoc.adminReviewStatus === 'approved' ? 'Approved' : 'Approve Record'}
            </Button>
          </div>

          <div className="space-y-2 border-t border-[#EBE6DC] pt-3">
            <label
              htmlFor="import-rejection-reason"
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57595D]"
            >
              Rejection Reason
            </label>
            <textarea
              id="import-rejection-reason"
              rows={2}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              maxLength={500}
              placeholder="Explain why this imported listing cannot be accepted..."
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white p-2.5 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
            />
            <Button
              variant="danger"
              size="sm"
              disabled={Boolean(busyAction)}
              loading={busyAction === 'reject'}
              onClick={openRejectConfirm}
            >
              Reject Listing
            </Button>
          </div>
        </div>

        {/* Link or Create EstateDesk Property */}
        <div className="space-y-3 rounded-[2px] border border-[#DED8CA] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C]">
            2. EstateDesk Catalog Promotion
          </p>

          {!isApproved ? (
            <div className="rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] p-3 text-xs leading-relaxed text-[#72541D]">
              Only <strong>approved</strong> imported records can be linked to an existing
              EstateDesk listing or promoted into a new public listing.
            </div>
          ) : isLinked ? (
            <div className="rounded-[2px] border border-[#CBE5D6] bg-[#F3FAF6] p-3 text-xs text-[#1F6E4A]">
              <p className="font-semibold">Linked to EstateDesk Property</p>
              <p className="mt-1">
                {linkedObj?.title || 'Property ID'}:{' '}
                <code className="font-mono">{linkedObj?._id || propertyDoc.linkedPropertyId}</code>
              </p>
              {linkedObj?._id && (
                <Link
                  to={`/properties/${linkedObj._id}`}
                  className="mt-2 inline-block font-semibold underline underline-offset-4 hover:text-[#181A1C]"
                >
                  Open Live Listing &rarr;
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <Button
                variant="gold"
                size="sm"
                className="w-full"
                disabled={Boolean(busyAction)}
                loading={busyAction === 'create_link'}
                onClick={openCreateLinkConfirm}
              >
                Create & Publish New Property
              </Button>

              <div className="space-y-2 border-t border-[#EBE6DC] pt-3">
                <label
                  htmlFor="link-existing-property-id"
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57595D]"
                >
                  Or Link to Existing Property ID
                </label>
                <div className="flex gap-2">
                  <input
                    id="link-existing-property-id"
                    type="text"
                    value={existingPropertyId}
                    onChange={(e) => setExistingPropertyId(e.target.value)}
                    placeholder="24-char ObjectId"
                    className="min-w-0 flex-1 rounded-[2px] border border-[#DED8CA] px-2.5 py-1.5 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    loading={busyAction === 'existing_link'}
                    onClick={openExistingLinkConfirm}
                  >
                    Link
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        confirmVariant={confirmState?.confirmVariant || 'primary'}
        loading={Boolean(busyAction)}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </section>
  );
}
