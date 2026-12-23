import { LogOut, Menu, Moon, Search, Sun } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

const ROUTE_TITLES = {
  "/dashboard": "Dashboard",
  "/applications": "Job Applications",
  "/interviews": "Interviews",
  "/companies": "Company Research",
  "/prep": "Interview Preparation",
  "/skills": "Skills Tracker",
  "/tasks": "Tasks & Reminders",
  "/reports": "Reports & Analytics",
  "/profile": "Profile & Settings",
};

export function Navbar({ onMenuOpen, onOpenCommand }) {
  const { user, logout, refreshUser } = useAuth();
  const { isDark, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const title = ROUTE_TITLES[location.pathname] || "CareerPilot";
  const initials = (user?.name || "U")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const handleToggleTheme = async () => {
    const nextTheme = isDark ? "light" : "dark";
    setTheme(nextTheme);
    try {
      const res = await api.put("/profile", { themePreference: nextTheme });
      if (res.data?.data?.user) {
        refreshUser(res.data.data.user);
      }
    } catch {
      // LocalStorage theme still applies if network fails
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuOpen}
          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 lg:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-sm font-semibold text-zinc-900 sm:text-base dark:text-zinc-100">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommand}
          className="hidden items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300 hover:bg-white sm:flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Quick jump...</span>
          <kbd className="ml-2 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800">
            Ctrl K
          </kbd>
        </button>

        <button
          type="button"
          onClick={handleToggleTheme}
          className="rounded-lg border border-zinc-200/80 p-2 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
          aria-label="Toggle color theme"
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="hidden items-center gap-2 rounded-lg border border-zinc-200/80 px-2.5 py-1 md:flex dark:border-zinc-800">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">
            {initials}
          </div>
          <span className="max-w-[140px] truncate text-xs font-medium text-zinc-700 dark:text-zinc-200">
            {user?.name}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/80 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          title="Log out"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
