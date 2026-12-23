import { AlertBanner } from '../../AlertBanner';
import { EmptyState } from '../../EmptyState';
import { StatCard } from '../../StatCard';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { StatGridSkeleton } from '../../ui/Skeletons';
import { formatDate, formatINR } from '../../../utils/formatters';

const STATUS_CHART_ITEMS = [
  { key: 'available', label: 'Available', barClass: 'bg-[#1F6E4A]' },
  { key: 'sold', label: 'Sold', barClass: 'bg-[#77746C]' },
  { key: 'rented', label: 'Rented', barClass: 'bg-[#255D7A]' },
  { key: 'not_seen', label: 'Not Seen', barClass: 'bg-[#B38B41]' },
  { key: 'removed', label: 'Removed', barClass: 'bg-[#9B2219]' },
  { key: 'pending_verification', label: 'Pending Verification', barClass: 'bg-[#D1B273]' },
];

export function ImportOverview({
  overview,
  loading,
  error,
  onRetry,
  onNavigateTab,
  onFilterProperties,
}) {
  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <StatGridSkeleton count={4} />
        <StatGridSkeleton count={4} />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="space-y-4">
        <AlertBanner type="error" message={error} />
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry Loading Overview
        </Button>
      </div>
    );
  }

  if (!overview) {
    return (
      <EmptyState
        title="No import overview yet"
        description="Synchronization metrics appear here once sources or import jobs run."
      />
    );
  }

  const statusCounts = overview.countsByStatus || {};
  const reviewCounts = overview.countsByReviewStatus || {};
  const qualityDist = overview.dataQualityDistribution || {
    high: 0,
    medium: 0,
    low: 0,
    averageScore: 0,
  };
  const totalImported = overview.totalImportedProperties || 0;
  const sourceBreakdown = overview.sourceBreakdown || [];
  const recentActivity = overview.recentActivity || [];
  const recentPriceChanges = overview.recentPriceChanges || [];
  const recentRuns = overview.recentRuns || [];

  const maxActivityCount = Math.max(
    1,
    ...recentActivity.map((day) => Math.max(day.discovered || 0, day.runs || 0))
  );

  return (
    <div className="space-y-10">
      {error && <AlertBanner type="error" message={error} />}

      {/* Portfolio Import KPI Matrix */}
      <section aria-label="Import statistics summary" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
              Real-Time Ingestion Metrics
            </p>
            <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
              Import Portfolio Overview
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={onRetry} loading={loading}>
            Refresh Metrics
          </Button>
        </div>

        <div className="grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] py-3 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5">
          <StatCard
            index="01"
            label="Total Imported"
            value={totalImported}
            subtitle="Records tracked across feeds"
          />
          <StatCard
            index="02"
            label="Pending Review"
            value={reviewCounts.pending_review ?? 0}
            subtitle="Awaiting admin approval"
          />
          <StatCard
            index="03"
            label="Approved Imported"
            value={reviewCounts.approved ?? 0}
            subtitle="Eligible to link or publish"
          />
          <StatCard
            index="04"
            label="Rejected"
            value={reviewCounts.rejected ?? 0}
            subtitle="Excluded from catalog"
          />
          <StatCard
            index="05"
            label="Active Sources"
            value={overview.activeSourcesCount ?? 0}
            subtitle={`${(overview.sources || []).length} configured sources`}
          />
        </div>

        <div className="grid divide-y divide-[#DED8CA] border-b border-[#DED8CA] pb-3 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5">
          <StatCard
            index="06"
            label="Available"
            value={statusCounts.available ?? 0}
            subtitle="Active at source"
          />
          <StatCard
            index="07"
            label="Sold"
            value={statusCounts.sold ?? 0}
            subtitle="Confirmed sold"
          />
          <StatCard
            index="08"
            label="Rented"
            value={statusCounts.rented ?? 0}
            subtitle="Confirmed leased"
          />
          <StatCard
            index="09"
            label="Removed"
            value={statusCounts.removed ?? 0}
            subtitle="Verified off-market"
          />
          <StatCard
            index="10"
            label="Pending Verification"
            value={statusCounts.pending_verification ?? 0}
            subtitle={`${statusCounts.not_seen ?? 0} currently not seen`}
          />
        </div>
      </section>

      {/* Data Quality Distribution Strip */}
      <section
        aria-label="Imported data quality metrics"
        className="rounded-[2px] border border-[#DED8CA] bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
              Normalization & Provenance Health
            </p>
            <h3 className="mt-0.5 font-serif text-lg text-[#181A1C]">
              Data Quality Score Distribution
            </h3>
          </div>
          <p className="text-xs text-[#57595D]">
            Portfolio Mean Score:{' '}
            <strong className="font-semibold text-[#181A1C] tabular-nums">
              {qualityDist.averageScore ?? 0} / 100
            </strong>
          </p>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-[2px] border border-[#CBE5D6] bg-[#F3FAF6] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1F6E4A]">
              High Quality (&ge; 80)
            </p>
            <p className="mt-1 font-serif text-2xl text-[#181A1C] tabular-nums">
              {qualityDist.high ?? 0}
            </p>
          </div>
          <div className="rounded-[2px] border border-[#E7D6B1] bg-[#FBF6EB] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#72541D]">
              Medium Quality (50–79)
            </p>
            <p className="mt-1 font-serif text-2xl text-[#181A1C] tabular-nums">
              {qualityDist.medium ?? 0}
            </p>
          </div>
          <div className="rounded-[2px] border border-[#E8C5C2] bg-[#FDF3F2] px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9B2219]">
              Low Quality (&lt; 50)
            </p>
            <p className="mt-1 font-serif text-2xl text-[#181A1C] tabular-nums">
              {qualityDist.low ?? 0}
            </p>
          </div>
        </div>
      </section>

      {/* Visual Distribution & Source Counts */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-[2px] border border-[#DED8CA] bg-white p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                Lifecycle Breakdown
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#181A1C]">
                Property Status Distribution
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('properties')}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
            >
              Browse All
            </button>
          </div>

          {totalImported === 0 ? (
            <p className="mt-4 text-sm text-[#77746C]">
              No imported properties persisted yet. Run a persistent synthetic sync or approve a
              source batch to view availability distribution.
            </p>
          ) : (
            <div className="mt-5 space-y-3.5">
              {STATUS_CHART_ITEMS.map((item) => {
                const count = statusCounts[item.key] || 0;
                const pct = totalImported > 0 ? Math.round((count / totalImported) * 100) : 0;
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onFilterProperties({ sourceStatus: item.key })}
                        className="font-medium text-[#181A1C] hover:text-[#936F2B]"
                      >
                        {item.label}
                      </button>
                      <span className="font-semibold text-[#57595D] tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#F1EDE4]">
                      <div
                        className={`h-full transition-all duration-300 ${item.barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[2px] border border-[#DED8CA] bg-white p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                Provider Volume
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#181A1C]">
                Source-Wise Imported Counts
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('sources')}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
            >
              Manage Sources
            </button>
          </div>

          {sourceBreakdown.length === 0 ? (
            <p className="mt-4 text-sm text-[#77746C]">
              No persisted source records stored in MongoDB yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#EBE6DC]">
              {sourceBreakdown.map((src) => (
                <div
                  key={src.sourceSlug}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#181A1C]">{src.sourceName}</p>
                    <p className="text-xs text-[#77746C]">{src.sourceSlug}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                    <span className="rounded-[2px] bg-[#F8F6F1] px-2.5 py-1 font-semibold text-[#181A1C]">
                      {src.total} total
                    </span>
                    <span className="text-[#1F6E4A]">{src.available} avail</span>
                    <span className="text-[#72541D]">{src.pendingReview} review</span>
                    <span className="text-[#57595D]">{src.pendingVerification} verify</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Activity Timeline & Recent Price Movements */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-[2px] border border-[#DED8CA] bg-white p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                Execution Cadence
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#181A1C]">
                Import Activity Over Time
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('runs')}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
            >
              View Sync History
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <p className="mt-4 text-sm text-[#77746C]">
              No import or synchronization jobs have been executed yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentActivity.map((day) => {
                const widthPct = Math.max(
                  6,
                  Math.round(((day.discovered || day.runs || 0) / maxActivityCount) * 100)
                );
                return (
                  <div key={day.date} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#181A1C] tabular-nums">{day.date}</span>
                      <span className="text-[#57595D] tabular-nums">
                        {day.runs} run{day.runs === 1 ? '' : 's'} &middot; {day.discovered} discovered
                        &middot; +{day.inserted} new &middot; {day.updated} upd &middot;{' '}
                        {day.failed} err
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-[2px] bg-[#F1EDE4]">
                      <div
                        className="h-full rounded-[2px] bg-[#B38B41]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[2px] border border-[#DED8CA] bg-white p-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                Market Adjustments
              </p>
              <h3 className="mt-1 font-serif text-xl text-[#181A1C]">Recent Price Changes</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
            >
              Full Audit Log
            </button>
          </div>

          {recentPriceChanges.length === 0 ? (
            <p className="mt-4 text-sm text-[#77746C]">
              No INR price changes have been observed across synchronized listings yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#EBE6DC]">
              {recentPriceChanges.map((entry) => {
                const prev = Number(entry.previousValue);
                const next = Number(entry.newValue);
                const bothValid =
                  entry.previousValue !== null &&
                  entry.newValue !== null &&
                  Number.isFinite(prev) &&
                  Number.isFinite(next) &&
                  prev > 0 &&
                  next > 0;
                const decreased = bothValid && next < prev;
                const increased = bothValid && next > prev;

                return (
                  <div key={entry._id} className="py-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#181A1C]">
                          {entry.importedProperty?.normalized?.title || entry.sourceRecordKey}
                        </p>
                        <p className="mt-0.5 text-[#77746C]">
                          {entry.importedProperty?.sourceName || entry.sourceSlug} &middot;{' '}
                          {formatDate(entry.changedAt)}
                        </p>
                      </div>
                      {bothValid && (
                        <span
                          className={`shrink-0 rounded-[2px] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                            decreased
                              ? 'bg-[#F3FAF6] text-[#1F6E4A]'
                              : increased
                              ? 'bg-[#FBF6EB] text-[#72541D]'
                              : 'bg-[#F1EDE4] text-[#57595D]'
                          }`}
                        >
                          {decreased ? 'Decreased' : increased ? 'Increased' : 'Adjusted'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[#57595D] tabular-nums">
                      {bothValid
                        ? `${formatINR(prev)} → ${formatINR(next)}`
                        : `${String(entry.previousValue ?? '—')} → ${String(entry.newValue ?? '—')}`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Latest Sync Runs Snippet */}
      <section className="rounded-[2px] border border-[#DED8CA] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBE6DC] pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
              Latest Activity
            </p>
            <h3 className="mt-1 font-serif text-xl text-[#181A1C]">Recent Synchronization Activity</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('runs')}
            className="text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
          >
            All Synchronization Runs
          </button>
        </div>

        {recentRuns.length === 0 ? (
          <p className="mt-4 text-sm text-[#77746C]">No synchronization logs recorded yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-[#EBE6DC]">
            {recentRuns.map((run) => (
              <div
                key={run._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#181A1C]">{run.sourceName}</span>
                    <StatusBadge value={run.executionStatus} />
                    <span className="text-[#77746C]">{run.triggerType}</span>
                  </div>
                  <p className="mt-1 text-[#77746C] tabular-nums">
                    Batch: {run.importBatchId} &middot; {formatDate(run.startedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[#57595D] tabular-nums">
                  <span>{run.discoveredCount} found</span>
                  <span className="text-[#1F6E4A]">+{run.insertedCount} new</span>
                  <span>{run.updatedCount} upd</span>
                  {run.failedCount > 0 && (
                    <span className="font-semibold text-[#9B2219]">{run.failedCount} failed</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
