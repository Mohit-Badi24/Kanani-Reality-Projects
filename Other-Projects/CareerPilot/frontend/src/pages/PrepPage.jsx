import { useCallback, useEffect, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  Circle,
  ExternalLink,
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

const DEFAULT_CATEGORIES = ["Technical", "HR", "DSA", "Project", "FAQ"];

const EMPTY_FORM = {
  category: "Technical",
  customCategory: "",
  question: "",
  answerNotes: "",
  difficulty: "Medium",
  tagsText: "",
  resourceUrl: "",
  isCompleted: false,
};

export function PrepPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    completedCount: 0,
    completionRate: 0,
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadPrep = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { limit: 100 };
      if (categoryFilter !== "all") params.category = categoryFilter;
      if (difficultyFilter !== "all") params.difficulty = difficultyFilter;
      if (statusFilter === "completed") params.isCompleted = "true";
      if (statusFilter === "pending") params.isCompleted = "false";
      if (search.trim()) params.search = search.trim();

      const res = await api.get("/prep", { params });
      setItems(res.data.data.items || []);
      setSummary(
        res.data.data.summary || {
          totalCount: 0,
          completedCount: 0,
          completionRate: 0,
          categories: [],
        }
      );
    } catch (err) {
      setError(err.message || "Failed to load preparation items");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, difficultyFilter, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadPrep, 180);
    return () => clearTimeout(t);
  }, [loadPrep]);

  const allCategories = Array.from(
    new Set([
      ...DEFAULT_CATEGORIES,
      ...(summary.categories || []).map((c) => c.category),
    ])
  );

  const openModal = (item = null) => {
    setEditing(item);
    if (item) {
      const isPreset = DEFAULT_CATEGORIES.includes(item.category);
      setForm({
        category: isPreset ? item.category : "__custom__",
        customCategory: isPreset ? "" : item.category,
        question: item.question || "",
        answerNotes: item.answerNotes || "",
        difficulty: item.difficulty || "Medium",
        tagsText: (item.tags || []).join(", "),
        resourceUrl: item.resourceUrl || "",
        isCompleted: Boolean(item.isCompleted),
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const handleToggleComplete = async (item) => {
    try {
      await api.put(`/prep/${item._id}`, { isCompleted: !item.isCompleted });
      showToast(item.isCompleted ? "Marked incomplete" : "Marked completed");
      loadPrep();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const resolvedCategory =
      form.category === "__custom__"
        ? form.customCategory.trim()
        : form.category.trim();
    if (!resolvedCategory || !form.question.trim()) {
      showToast("Category and question are required.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        category: resolvedCategory,
        question: form.question.trim(),
        answerNotes: form.answerNotes,
        difficulty: form.difficulty,
        tags: form.tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        resourceUrl: form.resourceUrl,
        isCompleted: form.isCompleted,
      };
      if (editing?._id) {
        await api.put(`/prep/${editing._id}`, payload);
        showToast("Question updated");
      } else {
        await api.post("/prep", payload);
        showToast("Question added");
      }
      setModalOpen(false);
      loadPrep();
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
      await api.delete(`/prep/${deleteTarget._id}`);
      showToast("Question deleted");
      setDeleteTarget(null);
      loadPrep();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Interview Preparation
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Organize Technical, HR, DSA, Project explanations, FAQs, and custom categories.
          </p>
        </div>
        <Button size="sm" onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" />
          Add Question
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Overall Readiness Progress
            </p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {summary.completedCount} of {summary.totalCount} completed (
              {summary.completionRate}%)
            </p>
          </div>
          <div className="h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${summary.completionRate}%` }}
            />
          </div>
        </div>

        {summary.categories?.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                categoryFilter === "all"
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400"
              }`}
            >
              All ({summary.totalCount})
            </button>
            {summary.categories.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setCategoryFilter(cat.category)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  categoryFilter === cat.category
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400"
                }`}
              >
                {cat.category} ({cat.completed}/{cat.total})
              </button>
            ))}
          </div>
        ) : null}
      </Card>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search questions, notes, tags..."
          className="min-w-[200px] flex-1"
        />
        <FilterSelect
          label="Filter by category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "all", label: "All Categories" },
            ...allCategories.map((c) => ({ value: c, label: c })),
          ]}
        />
        <FilterSelect
          label="Filter by difficulty"
          value={difficultyFilter}
          onChange={setDifficultyFilter}
          options={[
            { value: "all", label: "All Difficulties" },
            { value: "Easy", label: "Easy" },
            { value: "Medium", label: "Medium" },
            { value: "Hard", label: "Hard" },
          ]}
        />
        <FilterSelect
          label="Completion filter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: "All States" },
            { value: "pending", label: "In Progress" },
            { value: "completed", label: "Completed" },
          ]}
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadPrep} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No preparation questions yet"
          description="Build your personal interview bank for DSA patterns, system design, project walkthroughs, and HR answers."
          action={
            <Button size="sm" onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" />
              Add Question
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item._id} className="p-4">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleComplete(item)}
                  className="mt-0.5 text-zinc-400 transition-colors hover:text-indigo-600"
                  aria-label={
                    item.isCompleted ? "Mark incomplete" : "Mark completed"
                  }
                >
                  {item.isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3
                      className={`text-sm font-semibold ${
                        item.isCompleted
                          ? "text-zinc-400 line-through"
                          : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {item.question}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {item.category}
                      </span>
                      <StatusBadge value={item.difficulty} />
                    </div>
                  </div>

                  {item.answerNotes ? (
                    <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-950 dark:text-zinc-300">
                      {item.answerNotes}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.tags?.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-zinc-200 px-1.5 py-0.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"
                        >
                          #{tag}
                        </span>
                      ))}
                      {item.resourceUrl ? (
                        <a
                          href={item.resourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Reference
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openModal(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(item)}
                        className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Preparation Question" : "Add Preparation Question"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              id="prep-cat"
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={[
                ...allCategories.map((c) => ({ value: c, label: c })),
                { value: "__custom__", label: "+ Custom Category" },
              ]}
            />
            <SelectField
              id="prep-diff"
              label="Difficulty"
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
              options={["Easy", "Medium", "Hard"]}
            />
          </div>

          {form.category === "__custom__" ? (
            <InputField
              id="prep-custom-cat"
              label="Custom Category Name"
              required
              value={form.customCategory}
              onChange={(e) =>
                setForm({ ...form, customCategory: e.target.value })
              }
              placeholder="e.g. System Design, SQL"
            />
          ) : null}

          <InputField
            id="prep-q"
            label="Question or Topic"
            required
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            placeholder="e.g. Explain database indexing trade-offs"
          />

          <TextareaField
            id="prep-a"
            label="Personal Answer & Notes"
            rows={4}
            value={form.answerNotes}
            onChange={(e) => setForm({ ...form, answerNotes: e.target.value })}
            placeholder="Key points, STAR structure, time/space complexity..."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="prep-tags"
              label="Tags (comma-separated)"
              value={form.tagsText}
              onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
              placeholder="Databases, Backend, STAR"
            />
            <InputField
              id="prep-url"
              label="Resource URL (Optional)"
              type="url"
              value={form.resourceUrl}
              onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })}
              placeholder="https://..."
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={form.isCompleted}
              onChange={(e) =>
                setForm({ ...form, isCompleted: e.target.checked })
              }
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
            />
            Mark as completed
          </label>

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Question"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete question?"
        message="This will remove the question and your notes."
      />
    </div>
  );
}
