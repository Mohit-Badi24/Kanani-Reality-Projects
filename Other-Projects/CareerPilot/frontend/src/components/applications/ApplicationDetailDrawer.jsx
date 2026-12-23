import { useEffect, useState } from "react";
import {
  Briefcase,
  CalendarClock,
  CheckSquare,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import api from "../../api/client";
import { formatDate, formatDateTime } from "../../utils/format";
import { Button } from "../ui/Button";
import { SlideOver } from "../ui/SlideOver";
import { StatusBadge } from "../ui/StatusBadge";

export function ApplicationDetailDrawer({
  applicationId,
  onClose,
  onEdit,
  onDelete,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!applicationId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get(`/applications/${applicationId}`)
      .then((res) => {
        if (active) setDetail(res.data.data);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applicationId]);

  const app = detail?.application;

  return (
    <SlideOver
      open={Boolean(applicationId)}
      onClose={onClose}
      title={app ? app.jobTitle : "Application Details"}
      subtitle={app ? app.companyName : ""}
    >
      {loading ? (
        <div className="space-y-3">
          <div className="h-6 w-1/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-24 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        </div>
      ) : !app ? (
        <p className="text-sm text-zinc-500">Application details unavailable.</p>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={app.status} />
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {app.employmentType}
              </span>
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {app.workMode}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => onEdit(app)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button variant="danger" size="sm" onClick={() => onDelete(app)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950/60">
            <div>
              <span className="text-zinc-400">Location</span>
              <p className="mt-0.5 flex items-center gap-1 font-medium text-zinc-800 dark:text-zinc-200">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                {app.jobLocation || "Not specified"}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Compensation</span>
              <p className="mt-0.5 flex items-center gap-1 font-medium text-zinc-800 dark:text-zinc-200">
                <Briefcase className="h-3.5 w-3.5 text-zinc-400" />
                {app.salaryOrStipend || "Not specified"}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Applied On</span>
              <p className="mt-0.5 font-medium text-zinc-800 dark:text-zinc-200">
                {formatDate(app.applicationDate)}
              </p>
            </div>
            <div>
              <span className="text-zinc-400">Deadline</span>
              <p className="mt-0.5 font-medium text-zinc-800 dark:text-zinc-200">
                {formatDate(app.applicationDeadline)}
              </p>
            </div>
          </div>

          {(app.applicationUrl || app.companyWebsite) ? (
            <div className="flex flex-wrap gap-2">
              {app.applicationUrl ? (
                <a
                  href={app.applicationUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-indigo-400 dark:hover:bg-zinc-800"
                >
                  Job Posting
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {app.companyWebsite ? (
                <a
                  href={app.companyWebsite}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Company Website
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          ) : null}

          {(app.recruiterName || app.recruiterEmail) ? (
            <div className="space-y-1">
              <h4 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                Recruiter Contact
              </h4>
              <div className="rounded-lg border border-zinc-200/80 p-3 text-xs dark:border-zinc-800">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  {app.recruiterName || "Recruiter"}
                </p>
                {app.recruiterEmail ? (
                  <a
                    href={`mailto:${app.recruiterEmail}`}
                    className="mt-1 inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <Mail className="h-3 w-3" />
                    {app.recruiterEmail}
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}

          {app.jobDescription ? (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                Job Description
              </h4>
              <p className="whitespace-pre-wrap rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-300">
                {app.jobDescription}
              </p>
            </div>
          ) : null}

          {app.notes ? (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
                Notes
              </h4>
              <p className="whitespace-pre-wrap rounded-lg border border-zinc-200/80 p-3 text-xs leading-relaxed text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                {app.notes}
              </p>
            </div>
          ) : null}

          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              <CalendarClock className="h-3.5 w-3.5" />
              Linked Interviews ({detail.interviews?.length || 0})
            </h4>
            {detail.interviews?.length ? (
              <div className="space-y-2">
                {detail.interviews.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center justify-between rounded-lg border border-zinc-200/80 p-2.5 text-xs dark:border-zinc-800"
                  >
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">
                        {item.title || `${item.interviewType} Round`}
                      </p>
                      <p className="text-zinc-500">{formatDateTime(item.interviewDateTime)}</p>
                    </div>
                    <StatusBadge value={item.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No interviews linked yet.</p>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              <CheckSquare className="h-3.5 w-3.5" />
              Linked Tasks ({detail.tasks?.length || 0})
            </h4>
            {detail.tasks?.length ? (
              <div className="space-y-2">
                {detail.tasks.map((task) => (
                  <div
                    key={task._id}
                    className="flex items-center justify-between rounded-lg border border-zinc-200/80 p-2.5 text-xs dark:border-zinc-800"
                  >
                    <span
                      className={
                        task.isCompleted
                          ? "text-zinc-400 line-through"
                          : "font-medium text-zinc-800 dark:text-zinc-200"
                      }
                    >
                      {task.title}
                    </span>
                    <StatusBadge value={task.priority} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">No tasks linked yet.</p>
            )}
          </div>
        </div>
      )}
    </SlideOver>
  );
}
