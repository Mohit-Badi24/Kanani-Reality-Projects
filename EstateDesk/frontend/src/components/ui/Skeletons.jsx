export function StatGridSkeleton({ count = 4 }) {
  return (
    <div
      className="grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] py-3 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="px-4 py-3 sm:first:pl-0">
          <div className="h-2.5 w-24 rounded-[2px] skeleton-shimmer" />
          <div className="mt-3 h-8 w-16 rounded-[2px] skeleton-shimmer" />
          <div className="mt-2 h-3 w-32 rounded-[2px] skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function PropertyGridSkeleton({ count = 6 }) {
  return (
    <div
      className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading properties"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="border-b border-[#DED8CA] pb-6">
          <div className="aspect-[4/3] w-full rounded-[2px] skeleton-shimmer" />
          <div className="mt-4 space-y-2.5">
            <div className="flex justify-between">
              <div className="h-3 w-28 rounded-[2px] skeleton-shimmer" />
              <div className="h-3 w-16 rounded-[2px] skeleton-shimmer" />
            </div>
            <div className="h-6 w-4/5 rounded-[2px] skeleton-shimmer" />
            <div className="flex justify-between pt-2">
              <div className="h-4 w-28 rounded-[2px] skeleton-shimmer" />
              <div className="h-3.5 w-36 rounded-[2px] skeleton-shimmer" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PropertyDetailsSkeleton() {
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
      aria-busy="true"
      aria-label="Loading property details"
    >
      <div className="h-3.5 w-48 rounded-[2px] skeleton-shimmer" />
      <div className="mt-6 h-[50vh] w-full rounded-[2px] skeleton-shimmer" />
      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="h-8 w-2/3 rounded-[2px] skeleton-shimmer" />
          <div className="h-4 w-full rounded-[2px] skeleton-shimmer" />
          <div className="h-4 w-11/12 rounded-[2px] skeleton-shimmer" />
        </div>
        <div className="h-64 border-t border-[#DED8CA] pt-6 lg:col-span-5">
          <div className="h-8 w-40 rounded-[2px] skeleton-shimmer" />
          <div className="mt-4 h-24 w-full rounded-[2px] skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="border-y border-[#DED8CA] bg-white" aria-busy="true" aria-label="Loading table">
      <div className="border-b border-[#DED8CA] bg-[#F1EDE4]/70 px-5 py-3.5">
        <div className="h-3 w-48 rounded-[2px] skeleton-shimmer" />
      </div>
      <div className="divide-y divide-[#EBE6DC]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-18 rounded-[2px] skeleton-shimmer" />
              <div className="space-y-2">
                <div className="h-3.5 w-44 rounded-[2px] skeleton-shimmer" />
                <div className="h-3 w-28 rounded-[2px] skeleton-shimmer" />
              </div>
            </div>
            <div className="h-4 w-24 rounded-[2px] skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}
