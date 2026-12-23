import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  ExternalLink,
  MapPin,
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
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from "../utils/constants";
import { formatDateTime, toDateTimeInputValue } from "../utils/format";

const EMPTY_FORM = {
  applicationId: "",
  title: "",
  interviewDateTime: "",
  interviewType: "Technical",
  locationOrLink: "",
  prepNotes: "",
  status: "Scheduled",
  feedback: "",
};

export function InterviewsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [timeframe, setTimeframe] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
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
      // handled when opening modal
    }
  }, []);

  const loadInterviews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { limit: 100 };
      if (timeframe !== "all") params.timeframe = timeframe;
      if (typeFilter !== "all") params.interviewType = typeFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get("/interviews", { params });
      setItems(res.data.data.items || []);
    } catch (err) {
      setError(err.message || "Failed to load interviews");
    } finally {
      setLoading(false);
    }
  }, [timeframe, typeFilter, search]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    const t = setTimeout(loadInterviews, 180);
    return () => clearTimeout(t);
  }, [loadInterviews]);

  const openModal = (item = null) => {
    setEditing(item);
    if (item) {
      setForm({
        applicationId: item.applicationId?._id || item.applicationId || "",
        title: item.title || "",
        interviewDateTime: toDateTimeInputValue(item.interviewDateTime),
        interviewType: item.interviewType || "Technical",
        locationOrLink: item.locationOrLink || "",
        prepNotes: item.prepNotes || "",
        status: item.status || "Scheduled",
        feedback: item.feedback || "",
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        applicationId: applications[0]?._id || "",
        interviewDateTime: toDateTimeInputValue(new Date(Date.now() + 86400000)),
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.applicationId || !form.interviewDateTime) {
      showToast("Please choose an application and interview date/time.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        interviewDateTime: new Date(form.interviewDateTime).toISOString(),
      };
      if (editing?._id) {
        await api.put(`/interviews/${editing._id}`, payload);
        showToast("Interview updated");
      } else {
        await api.post("/interviews", payload);
        showToast("Interview scheduled");
      }
      setModalOpen(false);
      loadInterviews();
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
      await api.delete(`/interviews/${deleteTarget._id}`);
      showToast("Interview deleted");
      setDeleteTarget(null);
      loadInterviews();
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
            Interviews
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Schedule rounds, link meeting details, and record post-interview feedback.
          </p>
        </div>
        <Button
          size="sm"
          disabled={applications.length === 0}
          onClick={() => openModal(null)}
          title={
            applications.length === 0
              ? "Add a job application first to schedule an interview"
              : "Schedule interview"
          }
        >
          <Plus className="h-4 w-4" />
          Schedule Interview
        </Button>
      </div>

      <FilterBar>
        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
          {[
            { value: "all", label: "All" },
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setTimeframe(tab.value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                timeframe === tab.value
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
          placeholder="Search company, round, notes..."
          className="min-w-[200px] flex-1"
        />

        <FilterSelect
          label="Interview type"
          value={typeFilter}
          onChange={setTypeFilter}
          options={[
            { value: "all", label: "All Types" },
            ...INTERVIEW_TYPES.map((t) => ({ value: t, label: t })),
          ]}
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadInterviews} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No interviews found"
          description={
            applications.length === 0
              ? "Add a job application first, then schedule interviews linked to it."
              : "Schedule your upcoming technical, HR, or assessment rounds here."
          }
          action={
            applications.length > 0 ? (
              <Button size="sm" onClick={() => openModal(null)}>
                <Plus className="h-4 w-4" />
                Schedule Interview
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((item) => {
            const isUrl = /^https?:\/\//i.test(item.locationOrLink || "");
            return (
              <Card key={item._id} className="flex flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.applicationId?.companyName || "Company"} —{" "}
                        {item.applicationId?.jobTitle || "Role"}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {item.title || `${item.interviewType} Interview`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge value={item.interviewType} />
                      <StatusBadge value={item.status} />
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                    <p className="flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5 text-zinc-400" />
                      {formatDateTime(item.interviewDateTime)}
                    </p>
                    {item.locationOrLink ? (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                        {isUrl ? (
                          <a
                            href={item.locationOrLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            Join Meeting Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span>{item.locationOrLink}</span>
                        )}
                      </p>
                    ) : null}
                  </div>

                  {item.prepNotes ? (
                    <div className="rounded-lg bg-zinc-50 p-2.5 text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Prep notes:{" "}
                      </span>
                      {item.prepNotes}
                    </div>
                  ) : null}

                  {item.feedback ? (
                    <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/40 p-2.5 text-xs text-zinc-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-zinc-300">
                      <span className="font-medium">Feedback: </span>
                      {item.feedback}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openModal(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(item)}
                    className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Interview" : "Schedule Interview"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            id="int-app"
            label="Related Application"
            required
            value={form.applicationId}
            onChange={(e) => setForm({ ...form, applicationId: e.target.value })}
            options={applications.map((a) => ({
              value: a._id,
              label: `${a.companyName} — ${a.jobTitle}`,
            }))}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="int-title"
              label="Round Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Technical Round 1"
            />
            <InputField
              id="int-datetime"
              label="Date & Time"
              type="datetime-local"
              required
              value={form.interviewDateTime}
              onChange={(e) =>
                setForm({ ...form, interviewDateTime: e.target.value })
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              id="int-type"
              label="Interview Type"
              value={form.interviewType}
              onChange={(e) => setForm({ ...form, interviewType: e.target.value })}
              options={INTERVIEW_TYPES}
            />
            <SelectField
              id="int-status"
              label="Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={INTERVIEW_STATUSES}
            />
          </div>

          <InputField
            id="int-location"
            label="Location or Meeting Link"
            value={form.locationOrLink}
            onChange={(e) => setForm({ ...form, locationOrLink: e.target.value })}
            placeholder="https://meet.google.com/... or Office Room 2B"
          />

          <TextareaField
            id="int-prep"
            label="Preparation Notes"
            rows={3}
            value={form.prepNotes}
            onChange={(e) => setForm({ ...form, prepNotes: e.target.value })}
            placeholder="Topics to revise, interviewer names, questions to ask..."
          />

          <TextareaField
            id="int-feedback"
            label="Post-Interview Feedback"
            rows={2}
            value={form.feedback}
            onChange={(e) => setForm({ ...form, feedback: e.target.value })}
            placeholder="What went well, areas to improve, next steps..."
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
              {submitting ? "Saving..." : editing ? "Save Changes" : "Schedule"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete interview?"
        message="This will remove the scheduled interview record."
      />
    </div>
  );
}
