import { ChevronLeftIcon, ChevronRightIcon } from '../Icons';

const getPageWindow = (current, total) => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis-left');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
};

export function Pagination({
  page,
  totalPages,
  totalItems,
  itemLabel = 'results',
  onPageChange,
  compact = false,
}) {
  if (totalPages <= 1) return null;

  const pages = getPageWindow(page, totalPages);

  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-center ${
        compact ? 'justify-between pt-2' : 'justify-between border-t border-[#DED8CA] pt-7'
      }`}
    >
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#77746C] tabular-nums">
        Page <strong className="text-[#181A1C]">{page}</strong> of {totalPages}
        {typeof totalItems === 'number' && ` · ${totalItems} ${itemLabel}`}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#DED8CA] bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#181A1C] transition hover:border-[#181A1C] disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" />
          Prev
        </button>

        {!compact &&
          pages.map((entry) =>
            typeof entry === 'string' ? (
              <span key={entry} className="px-2 text-xs text-[#77746C]">
                &hellip;
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                aria-current={entry === page ? 'page' : undefined}
                onClick={() => onPageChange(entry)}
                className={`min-w-[32px] rounded-[2px] px-2.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                  entry === page
                    ? 'bg-[#181A1C] text-[#F8F6F1]'
                    : 'border border-[#DED8CA] bg-white text-[#57595D] hover:border-[#181A1C] hover:text-[#181A1C]'
                }`}
              >
                {entry}
              </button>
            )
          )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="inline-flex items-center gap-1 rounded-[2px] border border-[#DED8CA] bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#181A1C] transition hover:border-[#181A1C] disabled:pointer-events-none disabled:opacity-40"
        >
          Next
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
