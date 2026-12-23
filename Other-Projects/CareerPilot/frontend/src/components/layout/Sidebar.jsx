import { NavLink } from "react-router-dom";
import {
  BarChart3,
  BookOpenCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckSquare,
  Compass,
  LayoutDashboard,
  Sparkles,
  UserCog,
  X,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/applications", label: "Applications", icon: BriefcaseBusiness },
      { to: "/interviews", label: "Interviews", icon: CalendarClock },
      { to: "/companies", label: "Companies", icon: Building2 },
    ],
  },
  {
    label: "Preparation",
    items: [
      { to: "/prep", label: "Interview Prep", icon: BookOpenCheck },
      { to: "/skills", label: "Skills Tracker", icon: Sparkles },
      { to: "/tasks", label: "Tasks & Reminders", icon: CheckSquare },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/reports", label: "Reports & Analytics", icon: BarChart3 },
      { to: "/profile", label: "Profile & Settings", icon: UserCog },
    ],
  },
];

export function Sidebar({ open, onClose }) {
  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-40 bg-zinc-950/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-zinc-200/80 bg-white transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-950 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-zinc-100 px-4 dark:border-zinc-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                CareerPilot
              </span>
              <span className="block text-[11px] leading-none text-zinc-400">
                Placement OS
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 lg:hidden dark:hover:bg-zinc-800"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 text-[11px] font-medium tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-zinc-100 p-3 dark:border-zinc-800/80">
          <div className="rounded-lg bg-zinc-50 px-3 py-2.5 dark:bg-zinc-900">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Quick Command
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Press <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[10px] dark:border-zinc-700 dark:bg-zinc-800">Ctrl</kbd> + <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[10px] dark:border-zinc-700 dark:bg-zinc-800">K</kbd> to jump anywhere.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
