import { AlertBanner } from '../../AlertBanner';
import { EmptyState } from '../../EmptyState';
import { SearchIcon } from '../../Icons';
import { Button } from '../../ui/Button';
import { Pagination } from '../../ui/Pagination';
import { TableSkeleton } from '../../ui/Skeletons';
import { formatDate, formatINR } from '../../../utils/formatters';

const CHANGE_TYPES = [
  'All',
  'price_change',
  'source_status_change',
  'availability_change',
  'listing_type_change',
  'area_change',
  'specification_change',
  'title_change',
  'location_change',
  'media_change',
  'admin_review_change',
];

const formatHistoryValue = (entry, value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (entry.fieldPath === 'normalized.pricing.numericPriceInr') {
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) {
      return formatINR(num);
    }
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : '—';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
};

const getPriceDeltaInsight = (entry) => {
  if (entry.fieldPath !== 'normalized.pricing.numericPriceInr') return null;
  if (
    entry.previousValue === null ||
    entry.previousValue === undefined ||
    entry.newValue === null ||
    entry.newValue === undefined
  ) {
    return null;
  }
  const prev = Number(entry.previousValue);
  const next = Number(entry.newValue);
  if (!Number.isFinite(prev) || !Number.isFinite(next) || prev <= 0 || next <= 0) {
    return null;
  }
  if (next < prev) {
    return {
      label: `Price decreased (${formatINR(prev - next)})`,
      badgeClass: 'bg-[#F3FAF6] text-[#1F6E4A] border-[#CBE5D6]',
    };
  }
  if (next > prev) {
    return {
      label: `Price increased (${formatINR(next - prev)})`,
      badgeClass: 'bg-[#FBF6EB] text-[#72541D] border-[#E7D6B1]',
    };
  }
  return null;
};

export function PropertyChangeHistory({
  history,
  pagination,
  sources,
  filters,
  searchInput,
  onSearchInputChange,
  onFilterChange,
  onResetFilters,
  onPageChange,
  loading,
  error,
  onRetry,
}) {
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
      <div className="rounded-[2px] border border-[#DED8CA] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77746C]">
              <SearchIcon className="h-4 w-4" />
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search property title, record key, or batch..."
              aria-label="Search change history"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white py-2 pl-9 pr-3 text-xs text-[#181A1C] placeholder:text-[#77746C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>

          <select
            value={filters.sourceSlug}
            onChange={(e) => onFilterChange({ sourceSlug: e.target.value })}
            aria-label="Filter history by source"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            <option value="All">All Sources</option>
            {sourceOptions.map((src) => (
              <option key={src.value} value={src.value}>
                {src.label}
              </option>
            ))}
          </select>

          <select
            value={filters.changeType}
            onChange={(e) => onFilterChange({ changeType: e.target.value })}
            aria-label="Filter history by change type"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {CHANGE_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {ct === 'All' ? 'All Change Types' : ct.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <Button variant="secondary" size="sm" onClick={onResetFilters}>
            Reset
          </Button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:max-w-lg">
          <div>
            <label
              htmlFor="history-date-from"
              className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]"
            >
              From Date
            </label>
            <input
              id="history-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => onFilterChange({ dateFrom: e.target.value })}
              className="w-full rounded-[2px] border border-[#DED8CA] px-2.5 py-1.5 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="history-date-to"
              className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]"
            >
              To Date
            </label>
            <input
              id="history-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(e) => onFilterChange({ dateTo: e.target.value })}
              className="w-full rounded-[2px] border border-[#DED8CA] px-2.5 py-1.5 text-xs text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>
        </div>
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
      ) : history.length === 0 ? (
        <EmptyState
          title="No property change history found"
          description="Field-level audit records appear here when synchronized listings change price, specs, or status."
        />
      ) : (
        <>
          <div className="space-y-3">
            {history.map((entry) => {
              const title =
                entry.importedProperty?.normalized?.title || entry.sourceRecordKey || 'Imported Property';
              const priceDelta = getPriceDeltaInsight(entry);

              return (
                <article
                  key={entry._id}
                  className="rounded-[2px] border border-[#DED8CA] bg-white p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EBE6DC] pb-2.5">
                    <div>
                      <h3 className="font-serif text-lg text-[#181A1C]">{title}</h3>
                      <p className="mt-0.5 text-[#77746C]">
                        {entry.importedProperty?.sourceName || entry.sourceSlug} &middot; Field:{' '}
                        <code className="font-mono text-[#181A1C]">{entry.fieldPath}</code>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {priceDelta && (
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${priceDelta.badgeClass}`}
                        >
                          {priceDelta.label}
                        </span>
                      )}
                      <span className="rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#57595D]">
                        {entry.changeType.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-[2px] bg-[#FAF8F4] p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]">
                        {entry.fieldPath === 'normalized.pricing.numericPriceInr'
                          ? 'Previous price'
                          : 'Previous value'}
                      </p>
                      <p className="mt-1 font-medium text-[#57595D] tabular-nums">
                        {formatHistoryValue(entry, entry.previousValue)}
                      </p>
                    </div>

                    <div className="rounded-[2px] bg-[#FBF6EB] p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#72541D]">
                        {entry.fieldPath === 'normalized.pricing.numericPriceInr'
                          ? 'New price'
                          : 'New value'}
                      </p>
                      <p className="mt-1 font-semibold text-[#181A1C] tabular-nums">
                        {formatHistoryValue(entry, entry.newValue)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#77746C] tabular-nums">
                    <span>
                      Origin: <strong className="text-[#181A1C]">{entry.origin}</strong>
                      {entry.changedBy?.name ? ` (${entry.changedBy.name})` : ''}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </span>
                    <span>
                      {entry.importBatchId ? `Batch: ${entry.importBatchId} · ` : ''}
                      {formatDate(entry.changedAt)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemLabel="history events"
            onPageChange={onPageChange}
          />
        </>
      )}
    </div>
  );
}
