import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpenCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckSquare,
  LayoutDashboard,
  Search,
  Sparkles,
  UserCog,
} from "lucide-react";

const COMMANDS = [
  { label: "Go to Dashboard", path: "/dashboard", icon: LayoutDashboard, group: "Navigate" },
  { label: "Go to Job Applications", path: "/applications", icon: BriefcaseBusiness, group: "Navigate" },
  { label: "Go to Interviews", path: "/interviews", icon: CalendarClock, group: "Navigate" },
  { label: "Go to Company Research", path: "/companies", icon: Building2, group: "Navigate" },
  { label: "Go to Interview Preparation", path: "/prep", icon: BookOpenCheck, group: "Navigate" },
  { label: "Go to Skills Tracker", path: "/skills", icon: Sparkles, group: "Navigate" },
  { label: "Go to Tasks & Reminders", path: "/tasks", icon: CheckSquare, group: "Navigate" },
  { label: "Go to Reports & Analytics", path: "/reports", icon: BarChart3, group: "Navigate" },
  { label: "Go to Profile & Settings", path: "/profile", icon: UserCog, group: "Navigate" },
];

export function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = COMMANDS.filter((item) =>
    item.label.toLowerCase().includes(query.toLowerCase().trim())
  );

  const handleSelect = (path) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/50 px-4 pt-24 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a section..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-200 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700"
          >
            ESC
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-zinc-500">
              No matching pages found.
            </p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleSelect(item.path)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Icon className="h-4 w-4 text-zinc-400" />
                  <span className="flex-1">{item.label}</span>
                  <span className="text-[11px] text-zinc-400">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
