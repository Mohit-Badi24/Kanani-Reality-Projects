import { AlertBanner } from '../../AlertBanner';
import { EmptyState } from '../../EmptyState';
import { EyeIcon, SearchIcon } from '../../Icons';
import { StatusBadge } from '../../StatusBadge';
import { Button } from '../../ui/Button';
import { Pagination } from '../../ui/Pagination';
import { TableSkeleton } from '../../ui/Skeletons';
import { formatArea, formatDate, formatINR } from '../../../utils/formatters';

const PROPERTY_TYPES = ['All', 'Apartment', 'Villa', 'House', 'Commercial'];
const LISTING_TYPES = [
  { value: 'All', label: 'All Listing Types' },
  { value: 'resale', label: 'Resale' },
  { value: 'new_project', label: 'New Project' },
  { value: 'rental', label: 'Rental' },
  { value: 'other', label: 'Other' },
];
const AVAILABILITY_STATUSES = [
  { value: 'All', label: 'All Source Statuses' },
  { value: 'available', label: 'Available' },
  { value: 'sold', label: 'Sold' },
  { value: 'rented', label: 'Rented' },
  { value: 'not_seen', label: 'Not Seen' },
  { value: 'removed', label: 'Removed' },
  { value: 'pending_verification', label: 'Pending Verification' },
];
const REVIEW_STATUSES = [
  { value: 'All', label: 'All Review States' },
  { value: 'pending_review', label: 'Pending Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];
const SORT_OPTIONS = [
  { value: 'latest_import', label: 'Latest Import' },
  { value: 'last_seen', label: 'Last Seen' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'title_asc', label: 'Title: A to Z' },
];

const formatPriceCell = (pricing = {}) => {
  if (Number.isFinite(pricing.numericPriceInr) && pricing.numericPriceInr > 0) {
    return formatINR(pricing.numericPriceInr);
  }
  if (Number.isFinite(pricing.minPriceInr) && pricing.minPriceInr > 0) {
    return pricing.maxPriceInr
      ? `${formatINR(pricing.minPriceInr)} – ${formatINR(pricing.maxPriceInr)}`
      : `From ${formatINR(pricing.minPriceInr)}`;
  }
  return pricing.originalDisplayPrice || (pricing.priceOnRequest ? 'Price on Request' : '—');
};

export function ImportedPropertyTable({
  properties,
  pagination,
  sources,
  filters,
  searchInput,
  onSearchInputChange,
  onFilterChange,
  onResetFilters,
  onPageChange,
  onInspectProperty,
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
      {/* Filter Controls */}
      <div className="rounded-[2px] border border-[#DED8CA] bg-white p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative md:col-span-2">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77746C]">
              <SearchIcon className="h-4 w-4" />
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search by title, locality, city, or source..."
              aria-label="Search imported properties"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white py-2.5 pl-9 pr-3 text-sm text-[#181A1C] placeholder:text-[#77746C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>

          <select
            value={filters.sourceSlug}
            onChange={(e) => onFilterChange({ sourceSlug: e.target.value })}
            aria-label="Filter by source"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2.5 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            <option value="All">All Sources</option>
            {sourceOptions.map((src) => (
              <option key={src.value} value={src.value}>
                {src.label}
              </option>
            ))}
          </select>

          <select
            value={filters.sortBy}
            onChange={(e) => onFilterChange({ sortBy: e.target.value })}
            aria-label="Sort imported properties"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2.5 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sort: {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={filters.propertyType}
            onChange={(e) => onFilterChange({ propertyType: e.target.value })}
            aria-label="Filter by property type"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {PROPERTY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === 'All' ? 'All Property Types' : type}
              </option>
            ))}
          </select>

          <select
            value={filters.listingType}
            onChange={(e) => onFilterChange({ listingType: e.target.value })}
            aria-label="Filter by listing type"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {LISTING_TYPES.map((lt) => (
              <option key={lt.value} value={lt.value}>
                {lt.label}
              </option>
            ))}
          </select>

          <select
            value={filters.sourceStatus}
            onChange={(e) => onFilterChange({ sourceStatus: e.target.value })}
            aria-label="Filter by availability status"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {AVAILABILITY_STATUSES.map((st) => (
              <option key={st.value} value={st.value}>
                {st.label}
              </option>
            ))}
          </select>

          <select
            value={filters.adminReviewStatus}
            onChange={(e) => onFilterChange({ adminReviewStatus: e.target.value })}
            aria-label="Filter by admin review status"
            className="rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-xs font-medium text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
          >
            {REVIEW_STATUSES.map((rv) => (
              <option key={rv.value} value={rv.value}>
                {rv.label}
              </option>
            ))}
          </select>

          <Button variant="secondary" size="sm" onClick={onResetFilters}>
            Reset Filters
          </Button>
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
      ) : properties.length === 0 ? (
        <EmptyState
          title="No imported properties found"
          description="Try clearing filters or run an authorized synchronization job to ingest source records."
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-[2px] border border-[#DED8CA] bg-white lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DED8CA] bg-[#F8F6F1] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#57595D]">
                  <th className="px-4 py-3.5">Property</th>
                  <th className="px-4 py-3.5">Source & Type</th>
                  <th className="px-4 py-3.5">Specs & Price (INR)</th>
                  <th className="px-4 py-3.5">Availability</th>
                  <th className="px-4 py-3.5">Review</th>
                  <th className="px-4 py-3.5">Tracked Dates</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DC]">
                {properties.map((item) => {
                  const norm = item.normalized || {};
                  const specs = norm.specifications || {};
                  const loc = norm.location || {};
                  const areaVal = specs.normalizedAreaSqFt || specs.builtUpArea || specs.areaValue;
                  return (
                    <tr key={item._id} className="transition hover:bg-[#FAF8F4]">
                      <td className="max-w-[260px] px-4 py-3.5 align-top">
                        <p className="font-semibold text-[#181A1C]">{norm.title || 'Untitled'}</p>
                        <p className="mt-0.5 text-xs text-[#77746C]">
                          {[loc.locality, loc.city].filter(Boolean).join(', ') || 'Location unstated'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <p className="font-semibold text-[#181A1C]">{item.sourceName}</p>
                        <p className="mt-0.5 capitalize text-[#57595D]">
                          {norm.estateDeskPropertyType || norm.propertyType || 'Apartment'} &middot;{' '}
                          {(norm.listingType || 'other').replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs tabular-nums">
                        <p className="font-semibold text-[#181A1C]">
                          {formatPriceCell(norm.pricing)}
                        </p>
                        <p className="mt-0.5 text-[#77746C]">
                          {specs.bhk ? `${specs.bhk} BHK` : '—'} &middot;{' '}
                          {areaVal ? formatArea(areaVal) : 'Area —'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge value={item.sourceStatus} />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <StatusBadge value={item.adminReviewStatus} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#57595D] tabular-nums">
                        <p>Seen: {formatDate(item.lastSeenAt)}</p>
                        <p className="mt-0.5">Imp: {formatDate(item.lastImportedAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onInspectProperty(item._id)}
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:hidden">
            {properties.map((item) => {
              const norm = item.normalized || {};
              const specs = norm.specifications || {};
              const loc = norm.location || {};
              const areaVal = specs.normalizedAreaSqFt || specs.builtUpArea || specs.areaValue;
              return (
                <article
                  key={item._id}
                  className="flex flex-col justify-between rounded-[2px] border border-[#DED8CA] bg-white p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#936F2B]">
                        {item.sourceName}
                      </span>
                      <StatusBadge value={item.adminReviewStatus} />
                    </div>
                    <h3 className="mt-2 font-serif text-lg text-[#181A1C]">
                      {norm.title || 'Untitled'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#57595D]">
                      {[loc.locality, loc.city].filter(Boolean).join(', ') || 'Location unstated'}
                    </p>

                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-y border-[#EBE6DC] py-2.5 text-xs tabular-nums">
                      <span className="font-semibold text-[#181A1C]">
                        {formatPriceCell(norm.pricing)}
                      </span>
                      <span className="text-[#57595D]">
                        {specs.bhk ? `${specs.bhk} BHK` : '—'} &middot;{' '}
                        {areaVal ? formatArea(areaVal) : 'Area —'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <StatusBadge value={item.sourceStatus} />
                      <span className="text-[#77746C]">
                        {norm.estateDeskPropertyType || 'Apartment'} &middot;{' '}
                        {(norm.listingType || 'other').replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] text-[#77746C] tabular-nums">
                      Last seen: {formatDate(item.lastSeenAt)} &middot; Imported:{' '}
                      {formatDate(item.lastImportedAt)}
                    </p>
                  </div>

                  <div className="mt-4 pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => onInspectProperty(item._id)}
                    >
                      <EyeIcon className="h-3.5 w-3.5" />
                      Inspect & Review
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemLabel="imported properties"
            onPageChange={onPageChange}
          />
        </>
      )}
    </div>
  );
}
