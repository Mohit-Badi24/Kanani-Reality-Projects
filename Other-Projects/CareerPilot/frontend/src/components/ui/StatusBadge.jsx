import { STATUS_STYLES } from "../../utils/constants";

export function StatusBadge({ value, className = "" }) {
  const style =
    STATUS_STYLES[value] ||
    "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      {value}
    </span>
  );
}
