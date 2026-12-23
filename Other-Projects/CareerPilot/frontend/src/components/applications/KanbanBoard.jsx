import { useState } from "react";
import { Building2, MapPin } from "lucide-react";
import { APPLICATION_STATUSES } from "../../utils/constants";
import { formatDate } from "../../utils/format";
import { StatusBadge } from "../ui/StatusBadge";

export function KanbanBoard({
  applications = [],
  onStatusChange,
  onSelectApplication,
}) {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);

  const grouped = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, []]));
  for (const app of applications) {
    if (grouped[app.status]) {
      grouped[app.status].push(app);
    }
  }

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggingId;
    setDragOverStatus(null);
    setDraggingId(null);
    if (!id) return;
    const item = applications.find((a) => a._id === id);
    if (item && item.status !== targetStatus) {
      onStatusChange(id, targetStatus);
    }
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {APPLICATION_STATUSES.map((status) => {
        const cards = grouped[status] || [];
        const isOver = dragOverStatus === status;

        return (
          <div
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverStatus(status);
            }}
            onDragLeave={() => setDragOverStatus(null)}
            onDrop={(e) => handleDrop(e, status)}
            className={`flex min-h-[420px] w-72 shrink-0 flex-col rounded-xl border p-3 transition-colors ${
              isOver
                ? "border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20"
                : "border-zinc-200/80 bg-zinc-100/60 dark:border-zinc-800 dark:bg-zinc-900/50"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <StatusBadge value={status} />
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                {cards.length}
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-2.5">
              {cards.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-200/80 p-4 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                  Drop application here
                </div>
              ) : (
                cards.map((app) => (
                  <div
                    key={app._id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingId(app._id);
                      e.dataTransfer.setData("text/plain", app._id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverStatus(null);
                    }}
                    className={`cursor-grab rounded-lg border border-zinc-200/90 bg-white p-3 shadow-2xs transition hover:border-zinc-300 active:cursor-grabbing dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 ${
                      draggingId === app._id ? "opacity-50" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectApplication(app._id)}
                      className="w-full text-left"
                    >
                      <p className="truncate text-sm font-semibold text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-400">
                        {app.jobTitle}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500 dark:text-zinc-400">
                        <Building2 className="h-3 w-3 shrink-0" />
                        {app.companyName}
                      </p>
                    </button>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">
                        {app.employmentType}
                      </span>
                      {app.jobLocation ? (
                        <span className="inline-flex items-center gap-0.5 truncate">
                          <MapPin className="h-3 w-3" />
                          {app.jobLocation}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <span className="text-[11px] text-zinc-400">
                        {formatDate(app.applicationDate)}
                      </span>
                      <select
                        aria-label={`Change status for ${app.jobTitle}`}
                        value={app.status}
                        onChange={(e) => onStatusChange(app._id, e.target.value)}
                        className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-700 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
