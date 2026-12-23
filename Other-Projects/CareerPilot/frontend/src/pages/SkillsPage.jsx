import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Sparkles,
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
import { PROFICIENCY_LEVELS } from "../utils/constants";
import { formatDate, toDateInputValue } from "../utils/format";

const EMPTY_FORM = {
  name: "",
  category: "Frontend",
  proficiencyLevel: "Beginner",
  progressPercent: 25,
  targetDate: "",
  resourcesText: "",
  notes: "",
  isCompleted: false,
};

function parseResources(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [title, ...rest] = line.split("|");
      const url = rest.join("|").trim();
      return { title: title.trim(), url };
    });
}

function formatResources(resources = []) {
  return resources.map((r) => (r.url ? `${r.title} | ${r.url}` : r.title)).join("\n");
}

export function SkillsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    completedCount: 0,
    averageProgress: 0,
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { limit: 100 };
      if (categoryFilter !== "all") params.category = categoryFilter;
      if (levelFilter !== "all") params.proficiencyLevel = levelFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get("/skills", { params });
      setItems(res.data.data.items || []);
      setSummary(
        res.data.data.summary || {
          totalCount: 0,
          completedCount: 0,
          averageProgress: 0,
          categories: [],
        }
      );
    } catch (err) {
      setError(err.message || "Failed to load skills");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, levelFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadSkills, 180);
    return () => clearTimeout(t);
  }, [loadSkills]);

  const openModal = (skill = null) => {
    setEditing(skill);
    if (skill) {
      setForm({
        name: skill.name || "",
        category: skill.category || "Frontend",
        proficiencyLevel: skill.proficiencyLevel || "Beginner",
        progressPercent: skill.progressPercent ?? 0,
        targetDate: toDateInputValue(skill.targetDate),
        resourcesText: formatResources(skill.learningResources),
        notes: skill.notes || "",
        isCompleted: Boolean(skill.isCompleted),
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const handleQuickProgress = async (skill, nextProgress) => {
    const pct = Number(nextProgress);
    try {
      await api.put(`/skills/${skill._id}`, {
        progressPercent: pct,
        isCompleted: pct === 100,
      });
      loadSkills();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleToggleCompleted = async (skill) => {
    const nextCompleted = !skill.isCompleted;
    try {
      await api.put(`/skills/${skill._id}`, {
        isCompleted: nextCompleted,
        progressPercent: nextCompleted ? 100 : skill.progressPercent,
      });
      showToast(nextCompleted ? "Skill marked completed" : "Skill reopened");
      loadSkills();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.category.trim()) {
      showToast("Skill name and category are required.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        proficiencyLevel: form.proficiencyLevel,
        progressPercent: Number(form.progressPercent),
        targetDate: form.targetDate || null,
        learningResources: parseResources(form.resourcesText),
        notes: form.notes,
        isCompleted: form.isCompleted,
      };
      if (editing?._id) {
        await api.put(`/skills/${editing._id}`, payload);
        showToast("Skill updated");
      } else {
        await api.post("/skills", payload);
        showToast("Skill added");
      }
      setModalOpen(false);
      loadSkills();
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
      await api.delete(`/skills/${deleteTarget._id}`);
      showToast("Skill deleted");
      setDeleteTarget(null);
      loadSkills();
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
            Skills Tracker
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Monitor technical competencies, target dates, and curated learning resources.
          </p>
        </div>
        <Button size="sm" onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" />
          Add Skill
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Total Tracked Skills</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            {summary.totalCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Completed Skills</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {summary.completedCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-zinc-500">Average Progress</p>
          <p className="mt-1 text-2xl font-semibold text-indigo-600 dark:text-indigo-400">
            {summary.averageProgress}%
          </p>
        </Card>
      </div>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search skills, categories, notes..."
          className="min-w-[200px] flex-1"
        />
        <FilterSelect
          label="Category filter"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "all", label: "All Categories" },
            ...(summary.categories || []).map((c) => ({ value: c, label: c })),
          ]}
        />
        <FilterSelect
          label="Proficiency filter"
          value={levelFilter}
          onChange={setLevelFilter}
          options={[
            { value: "all", label: "All Levels" },
            ...PROFICIENCY_LEVELS.map((l) => ({ value: l, label: l })),
          ]}
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadSkills} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No skills added yet"
          description="Track languages, frameworks, DSA topics, or cloud skills with progress milestones."
          action={
            <Button size="sm" onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" />
              Add Skill
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((skill) => (
            <Card key={skill._id} className="flex flex-col justify-between p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {skill.name}
                      </h3>
                      {skill.isCompleted ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : null}
                    </div>
                    <p className="text-xs text-zinc-500">{skill.category}</p>
                  </div>
                  <StatusBadge value={skill.proficiencyLevel} />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">Learning Progress</span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {skill.progressPercent}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        skill.isCompleted ? "bg-emerald-500" : "bg-indigo-600"
                      }`}
                      style={{ width: `${skill.progressPercent}%` }}
                    />
                  </div>
                  <input
                    aria-label={`Adjust progress for ${skill.name}`}
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={skill.progressPercent}
                    onChange={(e) => handleQuickProgress(skill, e.target.value)}
                    className="w-full accent-indigo-600"
                  />
                </div>

                {skill.targetDate ? (
                  <p className="text-xs text-zinc-500">
                    Target date: {formatDate(skill.targetDate)}
                  </p>
                ) : null}

                {skill.notes ? (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    {skill.notes}
                  </p>
                ) : null}

                {skill.learningResources?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {skill.learningResources.map((res, idx) =>
                      res.url ? (
                        <a
                          key={`${res.title}-${idx}`}
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] text-indigo-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-indigo-400 dark:hover:bg-zinc-800"
                        >
                          {res.title}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span
                          key={`${res.title}-${idx}`}
                          className="rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                        >
                          {res.title}
                        </span>
                      )
                    )}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleToggleCompleted(skill)}
                >
                  {skill.isCompleted ? "Reopen" : "Mark Completed"}
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openModal(skill)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(skill)}
                    className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Skill" : "Add Skill"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="skill-name"
              label="Skill Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. System Design, React, Docker"
            />
            <InputField
              id="skill-cat"
              label="Category"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Backend, DSA, Cloud"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SelectField
              id="skill-level"
              label="Proficiency Level"
              value={form.proficiencyLevel}
              onChange={(e) =>
                setForm({ ...form, proficiencyLevel: e.target.value })
              }
              options={PROFICIENCY_LEVELS}
            />
            <InputField
              id="skill-progress"
              label="Progress (%)"
              type="number"
              min="0"
              max="100"
              value={form.progressPercent}
              onChange={(e) =>
                setForm({ ...form, progressPercent: e.target.value })
              }
            />
            <InputField
              id="skill-target"
              label="Target Completion Date"
              type="date"
              value={form.targetDate}
              onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
            />
          </div>

          <TextareaField
            id="skill-res"
            label="Learning Resources (one per line: Title | URL)"
            rows={2}
            value={form.resourcesText}
            onChange={(e) =>
              setForm({ ...form, resourcesText: e.target.value })
            }
            placeholder="Official Docs | https://nodejs.org/docs"
          />

          <TextareaField
            id="skill-notes"
            label="Notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />

          <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={form.isCompleted}
              onChange={(e) =>
                setForm({ ...form, isCompleted: e.target.checked })
              }
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
            />
            Mark skill as completed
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
              {submitting ? "Saving..." : editing ? "Save Changes" : "Add Skill"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete skill?"
        message={`Remove "${deleteTarget?.name}" from your skills tracker?`}
      />
    </div>
  );
}
