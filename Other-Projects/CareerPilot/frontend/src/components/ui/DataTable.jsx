import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export function DataTable({
  columns,
  data,
  keyExtractor = (row) => row._id,
  onRowClick,
  sortBy,
  sortOrder,
  onSort,
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
      <table className="min-w-full divide-y divide-zinc-200/80 text-left text-sm dark:divide-zinc-800">
        <thead className="bg-zinc-50/80 dark:bg-zinc-950/60">
          <tr>
            {columns.map((col) => {
              const isSorted = sortBy && col.sortKey === sortBy;
              return (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400 ${
                    col.className || ""
                  }`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.sortKey)}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5 text-indigo-600" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-indigo-600" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {data.map((row) => (
            <tr
              key={keyExtractor(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`transition-colors ${
                onRowClick
                  ? "cursor-pointer hover:bg-zinc-50/90 dark:hover:bg-zinc-800/50"
                  : ""
              }`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3 align-middle text-zinc-700 dark:text-zinc-300 ${
                    col.cellClassName || ""
                  }`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
