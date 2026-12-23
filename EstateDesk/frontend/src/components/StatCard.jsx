export function StatCard({ label, value, subtitle, icon, index }) {
  return (
    <div className="bg-transparent py-2 sm:px-5 sm:first:pl-0 sm:last:pr-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#77746C]">
            {index ? `${index} · ` : ''}
            {label}
          </p>
          <div className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#181A1C] tabular-nums sm:text-4xl">
            {value}
          </div>
          {subtitle && <p className="mt-1.5 text-xs text-[#57595D]">{subtitle}</p>}
        </div>
        {icon && (
          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center text-[#936F2B]">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
