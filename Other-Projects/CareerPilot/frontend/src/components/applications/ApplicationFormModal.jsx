import { useEffect, useState } from "react";
import api from "../../api/client";
import { useToast } from "../../context/ToastContext";
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  WORK_MODES,
} from "../../utils/constants";
import { toDateInputValue } from "../../utils/format";
import { Button } from "../ui/Button";
import { InputField, SelectField, TextareaField } from "../ui/FormFields";
import { Modal } from "../ui/Modal";

const EMPTY_FORM = {
  companyId: "",
  companyName: "",
  jobTitle: "",
  jobDescription: "",
  companyWebsite: "",
  applicationUrl: "",
  jobLocation: "",
  workMode: "On-site",
  employmentType: "Full-time",
  salaryOrStipend: "",
  applicationDate: toDateInputValue(new Date()),
  applicationDeadline: "",
  status: "Applied",
  recruiterName: "",
  recruiterEmail: "",
  notes: "",
};

export function ApplicationFormModal({
  open,
  onClose,
  application,
  companies = [],
  onSaved,
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (application) {
      setForm({
        companyId: application.companyId?._id || application.companyId || "",
        companyName: application.companyName || "",
        jobTitle: application.jobTitle || "",
        jobDescription: application.jobDescription || "",
        companyWebsite: application.companyWebsite || "",
        applicationUrl: application.applicationUrl || "",
        jobLocation: application.jobLocation || "",
        workMode: application.workMode || "On-site",
        employmentType: application.employmentType || "Full-time",
        salaryOrStipend: application.salaryOrStipend || "",
        applicationDate: toDateInputValue(application.applicationDate),
        applicationDeadline: toDateInputValue(application.applicationDeadline),
        status: application.status || "Applied",
        recruiterName: application.recruiterName || "",
        recruiterEmail: application.recruiterEmail || "",
        notes: application.notes || "",
      });
    } else {
      setForm({ ...EMPTY_FORM, applicationDate: toDateInputValue(new Date()) });
    }
  }, [open, application]);

  const handleCompanySelect = (companyId) => {
    const selected = companies.find((c) => c._id === companyId);
    setForm((prev) => ({
      ...prev,
      companyId,
      companyName: selected ? selected.name : prev.companyName,
      companyWebsite:
        selected && !prev.companyWebsite ? selected.website || "" : prev.companyWebsite,
      recruiterName:
        selected && !prev.recruiterName ? selected.recruiterName || "" : prev.recruiterName,
      recruiterEmail:
        selected && !prev.recruiterEmail ? selected.recruiterEmail || "" : prev.recruiterEmail,
    }));
  };

  const validate = () => {
    const next = {};
    if (!form.companyName.trim()) next.companyName = "Company name is required";
    if (!form.jobTitle.trim()) next.jobTitle = "Job title is required";
    if (
      form.recruiterEmail.trim() &&
      !/^\S+@\S+\.\S+$/.test(form.recruiterEmail.trim())
    ) {
      next.recruiterEmail = "Enter a valid email address";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        companyId: form.companyId || null,
        applicationDate: form.applicationDate || null,
        applicationDeadline: form.applicationDeadline || null,
      };
      if (application?._id) {
        await api.put(`/applications/${application._id}`, payload);
        showToast("Application updated");
      } else {
        await api.post("/applications", payload);
        showToast("Application added");
      }
      onSaved();
      onClose();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={application ? "Edit Application" : "New Job Application"}
      description="Track role details, compensation, deadlines, and recruiter contacts."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {companies.length > 0 ? (
          <SelectField
            id="app-company-ref"
            label="Link Saved Company (Optional)"
            value={form.companyId}
            onChange={(e) => handleCompanySelect(e.target.value)}
            options={[
              { value: "", label: "— Manual entry —" },
              ...companies.map((c) => ({ value: c._id, label: c.name })),
            ]}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="app-company"
            label="Company Name"
            required
            value={form.companyName}
            error={errors.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            placeholder="e.g. Stripe, Linear"
          />
          <InputField
            id="app-title"
            label="Job Title"
            required
            value={form.jobTitle}
            error={errors.jobTitle}
            onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
            placeholder="e.g. Software Engineer - Backend"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField
            id="app-status"
            label="Application Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            options={APPLICATION_STATUSES}
          />
          <SelectField
            id="app-employment"
            label="Employment Type"
            value={form.employmentType}
            onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
            options={EMPLOYMENT_TYPES}
          />
          <SelectField
            id="app-workmode"
            label="Work Mode"
            value={form.workMode}
            onChange={(e) => setForm({ ...form, workMode: e.target.value })}
            options={WORK_MODES}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="app-location"
            label="Job Location"
            value={form.jobLocation}
            onChange={(e) => setForm({ ...form, jobLocation: e.target.value })}
            placeholder="e.g. Bengaluru, Remote"
          />
          <InputField
            id="app-salary"
            label="Salary or Stipend"
            value={form.salaryOrStipend}
            onChange={(e) => setForm({ ...form, salaryOrStipend: e.target.value })}
            placeholder="e.g. 16 LPA or 50,000/mo"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="app-date"
            label="Application Date"
            type="date"
            value={form.applicationDate}
            onChange={(e) => setForm({ ...form, applicationDate: e.target.value })}
          />
          <InputField
            id="app-deadline"
            label="Application Deadline"
            type="date"
            value={form.applicationDeadline}
            onChange={(e) => setForm({ ...form, applicationDeadline: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="app-website"
            label="Company Website"
            type="url"
            value={form.companyWebsite}
            onChange={(e) => setForm({ ...form, companyWebsite: e.target.value })}
            placeholder="https://company.com"
          />
          <InputField
            id="app-url"
            label="Application / Job URL"
            type="url"
            value={form.applicationUrl}
            onChange={(e) => setForm({ ...form, applicationUrl: e.target.value })}
            placeholder="https://jobs.company.com/..."
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="app-recruiter-name"
            label="Recruiter Name"
            value={form.recruiterName}
            onChange={(e) => setForm({ ...form, recruiterName: e.target.value })}
            placeholder="Optional"
          />
          <InputField
            id="app-recruiter-email"
            label="Recruiter Email"
            type="email"
            value={form.recruiterEmail}
            error={errors.recruiterEmail}
            onChange={(e) => setForm({ ...form, recruiterEmail: e.target.value })}
            placeholder="recruiter@company.com"
          />
        </div>

        <TextareaField
          id="app-jd"
          label="Job Description"
          rows={3}
          value={form.jobDescription}
          onChange={(e) => setForm({ ...form, jobDescription: e.target.value })}
          placeholder="Key requirements, tech stack, and responsibilities..."
        />

        <TextareaField
          id="app-notes"
          label="Additional Notes"
          rows={2}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="Resume version used, referral details, follow-up reminders..."
        />

        <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : application
              ? "Save Changes"
              : "Add Application"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
