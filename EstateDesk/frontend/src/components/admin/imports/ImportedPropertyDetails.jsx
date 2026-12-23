import { useEffect } from 'react';
import { AlertBanner } from '../../AlertBanner';
import { CloseIcon } from '../../Icons';
import { LoadingSpinner } from '../../LoadingSpinner';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { PropertyReviewPanel } from './PropertyReviewPanel';
import {
  formatArea,
  formatDate,
  formatINR,
  handlePropertyImageError,
} from '../../../utils/formatters';

export function ImportedPropertyDetails({
  isOpen,
  propertyDoc,
  history,
  loading,
  error,
  busyAction,
  onClose,
  onRetry,
  onApprove,
  onReject,
  onCreateAndLink,
  onLinkExisting,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busyAction) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busyAction, onClose]);

  if (!isOpen) return null;

  const norm = propertyDoc?.normalized || {};
  const specs = norm.specifications || {};
  const loc = norm.location || {};
  const pricing = norm.pricing || {};
  const media = norm.media || {};
  const warnings = propertyDoc?.validationWarnings || [];
  const crossMatches = propertyDoc?.possibleCrossSourceMatches || [];
  const dataQuality = propertyDoc?.dataQuality || null;
  const qualityScore = dataQuality?.score ?? propertyDoc?.completenessScore ?? 0;
  const normalizationDetails = propertyDoc?.normalizationDetails || {};
  const fieldProvenance = propertyDoc?.fieldProvenance || [];
  const formatProvValue = (val) => {
    if (val === null || val === undefined || val === '') return '—';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  };

  const galleryUrls = [
    media.mainImageUrl,
    ...(Array.isArray(media.galleryImageUrls) ? media.galleryImageUrls : []),
  ].filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);
  const floorPlans = Array.isArray(media.floorPlanImageUrls) ? media.floorPlanImageUrls : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/65 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="imported-detail-modal-title"
      onClick={() => {
        if (!busyAction) onClose();
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] p-5 shadow-[0_24px_56px_-18px_rgba(17,18,20,0.45)] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DED8CA] pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
              Imported Listing Inspection
            </p>
            <h3
              id="imported-detail-modal-title"
              className="mt-1 font-serif text-2xl font-normal text-[#181A1C] sm:text-3xl"
            >
              {norm.title || 'Loading Imported Record...'}
            </h3>
            {propertyDoc && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge value={propertyDoc.sourceStatus} />
                <StatusBadge value={propertyDoc.adminReviewStatus} />
                {dataQuality?.routingState && <StatusBadge value={dataQuality.routingState} />}
                {media.verificationStatus && media.verificationStatus !== 'missing' && (
                  <StatusBadge value={media.verificationStatus} />
                )}
                <span className="text-xs text-[#57595D]">
                  Data Quality: <strong className="tabular-nums text-[#181A1C]">{qualityScore}/100</strong>
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busyAction)}
            aria-label="Close detail inspection"
            className="rounded-[2px] border border-[#DED8CA] bg-white p-2 text-[#57595D] transition hover:text-[#181A1C]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {loading && (
          <div className="py-14">
            <LoadingSpinner label="Loading imported property record..." />
          </div>
        )}

        {error && !loading && (
          <div className="my-6 space-y-3">
            <AlertBanner type="error" message={error} />
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        )}

        {!loading && !error && propertyDoc && (
          <div className="mt-6 space-y-6">
            {/* Validation Warnings & Cross-Source Match Notices */}
            {(warnings.length > 0 || crossMatches.length > 0) && (
              <div className="space-y-3">
                {warnings.length > 0 && (
                  <div className="rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#72541D]">
                      Validation Warnings ({warnings.length})
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#72541D]">
                      {warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {crossMatches.length > 0 && (
                  <div className="rounded-[2px] border border-[#E8C5C2] bg-[#FDF3F2] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9B2219]">
                      Possible Cross-Source Duplicate Warnings (Manual Review Only)
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-[#9B2219]">
                      {crossMatches.map((m, idx) => (
                        <li key={idx}>
                          {m.matchedSourceName} &middot;{' '}
                          <code className="font-mono">{m.matchedSourceRecordKey}</code> ({m.reason})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Admin Moderation & Promotion Panel */}
            <PropertyReviewPanel
              propertyDoc={propertyDoc}
              busyAction={busyAction}
              onApprove={onApprove}
              onReject={onReject}
              onCreateAndLink={onCreateAndLink}
              onLinkExisting={onLinkExisting}
            />

            {/* Main Info & Source Metadata */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 rounded-[2px] border border-[#DED8CA] bg-white p-5 lg:col-span-7">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                    Normalized Property Details
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#57595D]">
                    {norm.description || 'No description provided by upstream source.'}
                  </p>
                </div>

                <div className="grid gap-3 border-t border-[#EBE6DC] pt-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-semibold uppercase tracking-[0.12em] text-[#77746C]">
                      Price (INR)
                    </span>
                    <p className="mt-1 text-base font-semibold text-[#181A1C] tabular-nums">
                      {pricing.numericPriceInr
                        ? formatINR(pricing.numericPriceInr)
                        : pricing.minPriceInr
                        ? formatINR(pricing.minPriceInr)
                        : '—'}
                    </p>
                    {pricing.originalDisplayPrice && (
                      <p className="text-[#77746C]">Source display: {pricing.originalDisplayPrice}</p>
                    )}
                  </div>

                  <div>
                    <span className="font-semibold uppercase tracking-[0.12em] text-[#77746C]">
                      Location
                    </span>
                    <p className="mt-1 font-medium text-[#181A1C]">
                      {[loc.locality, loc.city].filter(Boolean).join(', ') || '—'}
                    </p>
                    {loc.address && <p className="text-[#77746C]">{loc.address}</p>}
                  </div>

                  <div>
                    <span className="font-semibold uppercase tracking-[0.12em] text-[#77746C]">
                      Specifications
                    </span>
                    <p className="mt-1 text-[#181A1C]">
                      {specs.bhk ?? '—'} BHK &middot; {specs.bathrooms ?? '—'} Bath &middot;{' '}
                      {norm.estateDeskPropertyType || norm.propertyType || 'Apartment'}
                    </p>
                    <p className="text-[#77746C]">
                      {specs.furnishingStatus || 'Furnishing unstated'} &middot;{' '}
                      {specs.possessionOrAvailability || 'Possession unstated'}
                    </p>
                  </div>

                  <div>
                    <span className="font-semibold uppercase tracking-[0.12em] text-[#77746C]">
                      Area Breakdown
                    </span>
                    <p className="mt-1 text-[#181A1C] tabular-nums">
                      Norm:{' '}
                      {specs.normalizedAreaSqFt ? formatArea(specs.normalizedAreaSqFt) : '—'}
                    </p>
                    <p className="text-[#77746C] tabular-nums">
                      Built-up: {specs.builtUpArea ? formatArea(specs.builtUpArea) : '—'} &middot;
                      Carpet: {specs.carpetArea ? formatArea(specs.carpetArea) : '—'}
                    </p>
                  </div>
                </div>

                {Array.isArray(specs.amenities) && specs.amenities.length > 0 && (
                  <div className="border-t border-[#EBE6DC] pt-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]">
                      Amenities
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {specs.amenities.map((amenity) => (
                        <span
                          key={amenity}
                          className="rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] px-2 py-0.5 text-xs text-[#181A1C]"
                        >
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4 rounded-[2px] border border-[#DED8CA] bg-white p-5 lg:col-span-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                  Source Provenance & Lifecycle
                </p>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Source</dt>
                    <dd className="font-semibold text-[#181A1C]">{propertyDoc.sourceName}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Source Listing ID</dt>
                    <dd className="font-mono text-[#181A1C]">
                      {propertyDoc.sourceListingId || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Record Key</dt>
                    <dd className="max-w-[200px] truncate font-mono text-[#181A1C]">
                      {propertyDoc.sourceRecordKey}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Import Status</dt>
                    <dd className="capitalize text-[#181A1C]">{propertyDoc.importStatus}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Missing Scans</dt>
                    <dd className="tabular-nums text-[#181A1C]">
                      {propertyDoc.consecutiveMissingScans ?? 0}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">First Imported</dt>
                    <dd className="tabular-nums text-[#181A1C]">
                      {formatDate(propertyDoc.firstImportedAt)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Last Imported</dt>
                    <dd className="tabular-nums text-[#181A1C]">
                      {formatDate(propertyDoc.lastImportedAt)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Last Seen</dt>
                    <dd className="tabular-nums text-[#181A1C]">
                      {formatDate(propertyDoc.lastSeenAt)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#77746C]">Last Checked</dt>
                    <dd className="tabular-nums text-[#181A1C]">
                      {formatDate(propertyDoc.lastCheckedAt)}
                    </dd>
                  </div>
                </dl>

                {propertyDoc.sourceUrl && (
                  <div className="border-t border-[#EBE6DC] pt-3">
                    <a
                      href={propertyDoc.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
                    >
                      Open External Source URL &#8599;
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Data Quality Diagnostics & Field-Level Confidence/Provenance */}
            {(dataQuality || fieldProvenance.length > 0) && (
              <div className="grid gap-6 lg:grid-cols-12">
                {dataQuality && (
                  <div className="space-y-4 rounded-[2px] border border-[#DED8CA] bg-white p-5 lg:col-span-5">
                    <div className="flex items-center justify-between gap-2 border-b border-[#EBE6DC] pb-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                        Data Quality Breakdown
                      </p>
                      <span className="font-serif text-lg text-[#181A1C] tabular-nums">
                        {qualityScore} / 100
                      </span>
                    </div>

                    {Array.isArray(dataQuality.breakdown) && dataQuality.breakdown.length > 0 && (
                      <div className="space-y-2.5">
                        {dataQuality.breakdown.map((pillar) => {
                          const pct =
                            pillar.max > 0 ? Math.round((pillar.earned / pillar.max) * 100) : 0;
                          return (
                            <div key={pillar.category} className="space-y-1 text-xs">
                              <div className="flex justify-between text-[#57595D] tabular-nums">
                                <span>{pillar.category}</span>
                                <span className="font-semibold text-[#181A1C]">
                                  {pillar.earned}/{pillar.max}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-[2px] bg-[#F1EDE4]">
                                <div
                                  className="h-full rounded-[2px] bg-[#B38B41]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2 border-t border-[#EBE6DC] pt-3 text-xs">
                      <div>
                        <span className="font-semibold text-[#57595D]">Missing Fields:</span>{' '}
                        <span className="text-[#77746C]">
                          {dataQuality.missingFields?.length
                            ? dataQuality.missingFields.join(', ')
                            : 'None'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#9B2219]">Invalid / Conflicting:</span>{' '}
                        <span className="text-[#9B2219]">
                          {[
                            ...(dataQuality.invalidFields || []),
                            ...(dataQuality.conflictingFields || []),
                          ].join(', ') || 'None'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {fieldProvenance.length > 0 && (
                  <div className="space-y-3 rounded-[2px] border border-[#DED8CA] bg-white p-5 lg:col-span-7">
                    <p className="border-b border-[#EBE6DC] pb-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                      Field-Level Provenance &amp; Confidence (Original vs. Normalized)
                    </p>

                    <div className="divide-y divide-[#EBE6DC] text-xs">
                      {fieldProvenance.map((fp) => (
                        <div key={fp.fieldPath} className="space-y-1 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#181A1C]">
                              {fp.fieldPath}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge value={fp.confidence} />
                              <span className="rounded-[2px] bg-[#F8F6F1] px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] text-[#57595D]">
                                {fp.validationStatus}
                              </span>
                            </div>
                          </div>
                          <p className="text-[#77746C] break-all">
                            Raw: <span className="text-[#57595D]">{formatProvValue(fp.originalValue)}</span>
                          </p>
                          <p className="text-[#77746C] break-all">
                            Normalized:{' '}
                            <span className="font-medium text-[#181A1C]">
                              {formatProvValue(fp.normalizedValue)}
                            </span>{' '}
                            <span className="text-[11px]">({fp.extractionMethod})</span>
                          </p>
                        </div>
                      ))}
                    </div>

                    {(normalizationDetails.priceNote ||
                      normalizationDetails.areaConversionNote ||
                      (normalizationDetails.locationAliasesApplied?.length || 0) > 0) && (
                      <div className="space-y-1 border-t border-[#EBE6DC] pt-3 text-[11px] text-[#57595D]">
                        {normalizationDetails.priceNote && (
                          <p>Price Normalization: {normalizationDetails.priceNote}</p>
                        )}
                        {normalizationDetails.areaConversionNote && (
                          <p>Area Conversion: {normalizationDetails.areaConversionNote}</p>
                        )}
                        {normalizationDetails.locationAliasesApplied?.length > 0 && (
                          <p>
                            Location Aliases:{' '}
                            {normalizationDetails.locationAliasesApplied.join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Gallery & Floor-Plan Metadata */}
            {(galleryUrls.length > 0 || floorPlans.length > 0) && (
              <div className="rounded-[2px] border border-[#DED8CA] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                    Media References ({galleryUrls.length} gallery &middot; {floorPlans.length}{' '}
                    floor plans)
                  </p>
                  <StatusBadge value={media.verificationStatus || 'unverified_reference'} />
                </div>

                {galleryUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {galleryUrls.slice(0, 8).map((url) => (
                      <div key={url} className="overflow-hidden rounded-[2px] border border-[#DED8CA]">
                        <img
                          src={url}
                          alt={norm.title || 'Property photo'}
                          onError={handlePropertyImageError}
                          className="h-24 w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {floorPlans.length > 0 && (
                  <div className="mt-4 border-t border-[#EBE6DC] pt-3">
                    <p className="text-xs font-semibold text-[#181A1C]">Floor Plans</p>
                    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {floorPlans.slice(0, 4).map((url) => (
                        <div
                          key={url}
                          className="overflow-hidden rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] p-1"
                        >
                          <img
                            src={url}
                            alt="Floor plan"
                            onError={handlePropertyImageError}
                            className="h-20 w-full object-contain"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Embedded Change History */}
            <div className="rounded-[2px] border border-[#DED8CA] bg-white p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                Record Change Audit ({history?.length || 0})
              </p>

              {!history || history.length === 0 ? (
                <p className="mt-3 text-xs text-[#77746C]">No history recorded yet.</p>
              ) : (
                <div className="mt-3 divide-y divide-[#EBE6DC]">
                  {history.map((h) => (
                    <div key={h._id} className="py-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#181A1C]">
                          {h.fieldPath} ({h.changeType})
                        </span>
                        <span className="text-[#77746C] tabular-nums">
                          {h.origin} &middot; {formatDate(h.changedAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-[#57595D]">
                        {String(h.previousValue ?? '—')} &rarr; {String(h.newValue ?? '—')}
                      </p>
                      {h.note && <p className="mt-0.5 text-[#77746C]">{h.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
