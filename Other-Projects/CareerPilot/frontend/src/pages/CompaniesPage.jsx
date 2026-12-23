import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import api from "../api/client";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { FilterBar } from "../components/ui/FilterBar";
import { InputField, TextareaField } from "../components/ui/FormFields";
import { Modal } from "../components/ui/Modal";
import { SearchInput } from "../components/ui/SearchInput";
import { TableSkeleton } from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";

const EMPTY_FORM = {
  name: "",
  website: "",
  industry: "",
  description: "",
  location: "",
  size: "",
  researchNotes: "",
  recruiterName: "",
  recruiterEmail: "",
  recruiterLinkedIn: "",
  linksText: "",
};

function parseLinks(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, ...rest] = line.split("|");
      const url = rest.join("|").trim();
      if (url) return { label: label.trim(), url };
      return { label: "Resource", url: label.trim() };
    });
}

function formatLinks(links = []) {
  return links.map((l) => `${l.label} | ${l.url}`).join("\n");
}

export function CompaniesPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { limit: 100 };
      if (search.trim()) params.search = search.trim();
      const res = await api.get("/companies", { params });
      setItems(res.data.data.items || []);
    } catch (err) {
      setError(err.message || "Failed to load companies");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadCompanies, 180);
    return () => clearTimeout(t);
  }, [loadCompanies]);

  const openModal = (company = null) => {
    setEditing(company);
    if (company) {
      setForm({
        name: company.name || "",
        website: company.website || "",
        industry: company.industry || "",
        description: company.description || "",
        location: company.location || "",
        size: company.size || "",
        researchNotes: company.researchNotes || "",
        recruiterName: company.recruiterName || "",
        recruiterEmail: company.recruiterEmail || "",
        recruiterLinkedIn: company.recruiterLinkedIn || "",
        linksText: formatLinks(company.importantLinks),
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Company name is required", "error");
      return;
    }
    setSubmitting(true);
    try {
      const { linksText, ...rest } = form;
      const payload = {
        ...rest,
        importantLinks: parseLinks(linksText),
      };
      if (editing?._id) {
        await api.put(`/companies/${editing._id}`, payload);
        showToast("Company updated");
      } else {
        await api.post("/companies", payload);
        showToast("Company saved");
      }
      setModalOpen(false);
      loadCompanies();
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
      await api.delete(`/companies/${deleteTarget._id}`);
      showToast("Company deleted");
      setDeleteTarget(null);
      loadCompanies();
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
            Company Research
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Save company dossiers, recruiter details, and quick external research links.
          </p>
        </div>
        <Button size="sm" onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" />
          Add Company
        </Button>
      </div>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search company, industry, location, notes..."
          className="flex-1"
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCompanies} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No companies saved yet"
          description="Keep structured research notes, tech stack observations, and recruiter contacts for target employers."
          action={
            <Button size="sm" onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" />
              Add Company
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((comp) => {
            const q = encodeURIComponent(comp.name);
            return (
              <Card key={comp._id} className="flex flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {comp.name}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {comp.industry || "Industry not specified"}
                      </p>
                    </div>
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {comp.applicationCount || 0} apps
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    {comp.location ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {comp.location}
                      </span>
                    ) : null}
                    {comp.size ? (
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {comp.size} employees
                      </span>
                    ) : null}
                    {comp.website ? (
                      <a
                        href={comp.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Website
                      </a>
                    ) : null}
                  </div>

                  {comp.description ? (
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {comp.description}
                    </p>
                  ) : null}

                  {comp.researchNotes ? (
                    <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        Research notes:{" "}
                      </span>
                      {comp.researchNotes}
                    </div>
                  ) : null}

                  {(comp.recruiterName || comp.recruiterEmail) ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <span className="font-medium">Recruiter:</span>
                      <span>{comp.recruiterName || "Contact"}</span>
                      {comp.recruiterEmail ? (
                        <a
                          href={`mailto:${comp.recruiterEmail}`}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <Mail className="h-3 w-3" />
                          {comp.recruiterEmail}
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {comp.importantLinks?.map((link, idx) => (
                      <a
                        key={`${link.url}-${idx}`}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        {link.label}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ))}
                    <a
                      href={`https://www.linkedin.com/search/results/companies/?keywords=${q}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:hover:text-zinc-100"
                    >
                      LinkedIn Search
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                    <a
                      href={`https://www.google.com/search?q=${q}+engineering+interview+questions`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:hover:text-zinc-100"
                    >
                      Interview Search
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>

                <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openModal(comp)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(comp)}
                    className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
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
        title={editing ? "Edit Company" : "Add Company"}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="comp-name"
              label="Company Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Stripe"
            />
            <InputField
              id="comp-industry"
              label="Industry"
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              placeholder="e.g. FinTech, Cloud"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <InputField
              id="comp-website"
              label="Website"
              type="url"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              placeholder="https://company.com"
            />
            <InputField
              id="comp-location"
              label="Headquarters / Location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Bengaluru"
            />
            <InputField
              id="comp-size"
              label="Company Size"
              value={form.size}
              onChange={(e) => setForm({ ...form, size: e.target.value })}
              placeholder="e.g. 200-500"
            />
          </div>

          <TextareaField
            id="comp-desc"
            label="Description"
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What does the company build?"
          />

          <TextareaField
            id="comp-notes"
            label="Personal Research Notes"
            rows={3}
            value={form.researchNotes}
            onChange={(e) => setForm({ ...form, researchNotes: e.target.value })}
            placeholder="Tech stack, engineering culture, interview focus areas..."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <InputField
              id="comp-rec-name"
              label="Recruiter Name"
              value={form.recruiterName}
              onChange={(e) => setForm({ ...form, recruiterName: e.target.value })}
            />
            <InputField
              id="comp-rec-email"
              label="Recruiter Email"
              type="email"
              value={form.recruiterEmail}
              onChange={(e) => setForm({ ...form, recruiterEmail: e.target.value })}
            />
            <InputField
              id="comp-rec-li"
              label="Recruiter LinkedIn"
              type="url"
              value={form.recruiterLinkedIn}
              onChange={(e) =>
                setForm({ ...form, recruiterLinkedIn: e.target.value })
              }
            />
          </div>

          <TextareaField
            id="comp-links"
            label="Important Links (one per line: Label | URL)"
            rows={2}
            value={form.linksText}
            onChange={(e) => setForm({ ...form, linksText: e.target.value })}
            placeholder="Engineering Blog | https://company.com/blog"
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
              {submitting ? "Saving..." : editing ? "Save Changes" : "Save Company"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete company?"
        message={`Remove "${deleteTarget?.name}" from your research library? Linked applications will remain intact.`}
      />
    </div>
  );
}
