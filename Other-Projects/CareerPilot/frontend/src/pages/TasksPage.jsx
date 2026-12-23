import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Circle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import api from "../api/client";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { FilterBar, FilterSelect } from "../components/ui/FilterBar";
import {
  InputField,
  SelectField,
  TextareaField,
} from "../components/ui/FormFields";
import { Modal } from "../components/ui/Modal";
import { SearchInput } from "../components/ui/SearchInput";
import { TableSkeleton } from "../components/ui/Skeleton";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useToast } from "../context/ToastContext";
import { TASK_PRIORITIES } from "../utils/constants";
import { formatDate, toDateInputValue } from "../utils/format";

const EMPTY_FORM = {
  title: "",
  description: "",
  priority: "Medium",
  dueDate: "",
  applicationId: "",
  category: "General",
  isCompleted: false,
};

export function TasksPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [applications, setApplications] = useState([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    overdueCount: 0,
    upcomingCount: 0,
    completedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusTab, setStatusTab] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadApplications = useCallback(async () => {
    try {
      const res = await api.get("/applications?limit=100");
      setApplications(res.data.data.items || []);
    } catch {
      // optional link
    }
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { limit: 100 };
      if (statusTab !== "all") params.status = statusTab;
      if (priorityFilter !== "all") params.priority = priorityFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get("/tasks", { params });
      setItems(res.data.data.items || []);
      setSummary(
        res.data.data.summary || {
          totalCount: 0,
          overdueCount: 0,
          upcomingCount: 0,
          completedCount: 0,
        }
      );
    } catch (err) {
      setError(err.message || "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [statusTab, priorityFilter, search]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    const t = setTimeout(loadTasks, 180);
    return () => clearTimeout(t);
  }, [loadTasks]);

  const openModal = (task = null) => {
    setEditing(task);
    if (task) {
      setForm({
        title: task.title || "",
        description: task.description || "",
        priority: task.priority || "Medium",
        dueDate: toDateInputValue(task.dueDate),
        applicationId: task.applicationId?._id || task.applicationId || "",
        category: task.category || "General",
        isCompleted: Boolean(task.isCompleted),
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const handleToggle = async (task) => {
    try {
      await api.put(`/tasks/${task._id}`, { isCompleted: !task.isCompleted });
      showToast(task.isCompleted ? "Task reopened" : "Task completed");
      loadTasks();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast("Task title is required.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        applicationId: form.applicationId || null,
        dueDate: form.dueDate || null,
      };
      if (editing?._id) {
        await api.put(`/tasks/${editing._id}`, payload);
        showToast("Task updated");
      } else {
        await api.post("/tasks", payload);
        showToast("Task created");
      }
      setModalOpen(false);
      loadTasks();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/tasks/${deleteTarget._id}`);
      showToast("Task deleted");
      setDeleteTarget(null);
      loadTasks();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Tasks &amp; Reminders
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Track follow-ups, assessment deadlines, and interview prep action items.
          </p>
        </div>
        <Button size="sm" onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" />
          Add Task
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Overdue</p>
          <p className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-400">
            {summary.overdueCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Upcoming / Active</p>
          <p className="mt-1 text-2xl font-semibold text-indigo-600 dark:text-indigo-400">
            {summary.upcomingCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Completed</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {summary.completedCount}
          </p>
        </Card>
      </div>

      <FilterBar>
        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
          {[
            { value: "all", label: "All" },
            { value: "overdue", label: `Overdue (${summary.overdueCount})` },
            { value: "upcoming", label: `Upcoming (${summary.upcomingCount})` },
            { value: "completed", label: `Completed (${summary.completedCount})` },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusTab(tab.value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                statusTab === tab.value
                  ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search tasks..."
          className="min-w-[180px] flex-1"
        />

        <FilterSelect
          label="Priority filter"
          value={priorityFilter}
          onChange={setPriorityFilter}
          options={[
            { value: "all", label: "All Priorities" },
            ...TASK_PRIORITIES.map((p) => ({ value: p, label: p })),
          ]}
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTasks} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks match this view"
          description="Create tasks for recruiter follow-ups, coding assessments, or application deadlines."
          action={
            <Button size="sm" onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" />
              Add Task
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((task) => {
            const isOverdue =
              !task.isCompleted &&
              task.dueDate &&
              new Date(task.dueDate) < startOfToday;
            return (
              <Card
                key={task._id}
                className={`p-4 ${
                  isOverdue ? "border-rose-200/90 dark:border-rose-900/60" : ""
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(task)}
                    className="mt-0.5 text-zinc-400 hover:text-indigo-600"
                    aria-label={
                      task.isCompleted ? "Mark incomplete" : "Mark completed"
                    }
                  >
                    {task.isCompleted ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={`text-sm font-medium ${
                          task.isCompleted
                            ? "text-zinc-400 line-through"
                            : "text-zinc-900 dark:text-zinc-100"
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                            <AlertCircle className="h-3 w-3" />
                            Overdue
                          </span>
                        ) : null}
                        <StatusBadge value={task.priority} />
                      </div>
                    </div>

                    {task.description ? (
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {task.description}
                      </p>
                    ) : null}

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {task.dueDate ? formatDate(task.dueDate) : "No due date"}
                        </span>
                        {task.applicationId ? (
                          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {task.applicationId.companyName} —{" "}
                            {task.applicationId.jobTitle}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openModal(task)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(task)}
                          className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Task" : "Add Task"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField
            id="task-title"
            label="Task Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Follow up with Stripe recruiter"
          />
          <TextareaField
            id="task-desc"
            label="Description"
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Optional checklist or context"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField
              id="task-priority"
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              options={TASK_PRIORITIES}
            />
            <InputField
              id="task-due"
              label="Due Date"
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
            <InputField
              id="task-cat"
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Follow-up, Assessment"
            />
          </div>

          <SelectField
            id="task-app"
            label="Related Application (Optional)"
            value={form.applicationId}
            onChange={(e) => setForm({ ...form, applicationId: e.target.value })}
            options={[
              { value: "", label: "— None —" },
              ...applications.map((a) => ({
                value: a._id,
                label: `${a.companyName} — ${a.jobTitle}`,
              })),
            ]}
          />

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Task"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete task?"
        message={`Delete "${deleteTarget?.title}"?`}
      />
    </div>
  );
}
