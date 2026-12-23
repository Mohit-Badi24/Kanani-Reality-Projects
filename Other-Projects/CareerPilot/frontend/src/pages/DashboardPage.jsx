import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileSearch,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import api from "../api/client";
import {
  ApplicationsByStatusChart,
  ApplicationsByTypeChart,
  ApplicationsOverTimeChart,
  MonthlyPerformanceChart,
} from "../components/charts/Charts";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import { ErrorState } from "../components/ui/ErrorState";
import { DashboardSkeleton } from "../components/ui/Skeleton";
import { StatusBadge } from "../components/ui/StatusBadge";
import { formatDateTime, formatRelativeTime } from "../utils/format";

export function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/dashboard");
      setData(res.data.data);
    } catch (err) {
      setError(err.message || "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={fetchDashboard} />;

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const upcomingInterviews = data?.upcomingInterviews || [];
  const upcomingTasks = data?.upcomingTasks || [];
  const recentActivities = data?.recentActivities || [];

  const statCards = [
    {
      label: "Total Applications",
      value: kpis.totalApplications ?? 0,
      icon: BriefcaseBusiness,
      accent: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 dark:text-indigo-400",
    },
    {
      label: "Under Review",
      value: kpis.underReview ?? 0,
      icon: FileSearch,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-400",
    },
    {
      label: "Shortlisted",
      value: kpis.shortlisted ?? 0,
      icon: Sparkles,
      accent: "text-violet-600 bg-violet-50 dark:bg-violet-950/50 dark:text-violet-400",
    },
    {
      label: "Interview Invites",
      value: kpis.interviewInvitations ?? 0,
      icon: CalendarClock,
      accent: "text-amber-600 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-400",
    },
    {
      label: "Offers Received",
      value: kpis.offersReceived ?? 0,
      icon: Award,
      accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-400",
    },
    {
      label: "Rejected",
      value: kpis.rejectedApplications ?? 0,
      icon: XCircle,
      accent: "text-rose-600 bg-rose-50 dark:bg-rose-950/50 dark:text-rose-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Placement Overview
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Live metrics computed from your applications, interviews, and tasks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/applications?new=1">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              New Application
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {card.label}
                </span>
                <div className={`rounded-lg p-1.5 ${card.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {card.value}
              </p>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Applications Over Time"
            description="Monthly application volume"
          />
          <CardBody>
            <ApplicationsOverTimeChart data={charts.applicationsOverTime} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Applications by Status"
            description="Current distribution across pipeline stages"
          />
          <CardBody>
            <ApplicationsByStatusChart data={charts.applicationsByStatus} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Monthly Application Performance"
            description="Applied vs Interviews vs Offers"
          />
          <CardBody>
            <MonthlyPerformanceChart data={charts.monthlyPerformance} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Applications by Job Type"
            description="Full-time, Internship, and Part-time split"
          />
          <CardBody>
            <ApplicationsByTypeChart data={charts.applicationsByType} />
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Upcoming Interviews"
            description={`${kpis.upcomingInterviewsCount ?? 0} scheduled`}
            action={
              <Link
                to="/interviews"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                View all
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {upcomingInterviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No upcoming interviews scheduled.
              </p>
            ) : (
              upcomingInterviews.map((item) => (
                <div
                  key={item._id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-zinc-100 p-3 dark:border-zinc-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.applicationId?.companyName || "Company"} —{" "}
                      {item.applicationId?.jobTitle || item.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(item.interviewDateTime)}
                    </p>
                  </div>
                  <StatusBadge value={item.interviewType} />
                </div>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Pending Tasks"
            description={
              kpis.overdueTasksCount > 0
                ? `${kpis.overdueTasksCount} overdue`
                : "Stay on top of follow-ups"
            }
            action={
              <Link
                to="/tasks"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Manage
              </Link>
            }
          />
          <CardBody className="space-y-2.5">
            {upcomingTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                All caught up! No pending tasks.
              </p>
            ) : (
              upcomingTasks.map((task) => {
                const isOverdue =
                  task.dueDate && new Date(task.dueDate) < new Date().setHours(0, 0, 0, 0);
                return (
                  <div
                    key={task._id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 p-2.5 text-xs dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {task.title}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] ${
                          isOverdue
                            ? "font-medium text-rose-600 dark:text-rose-400"
                            : "text-zinc-500"
                        }`}
                      >
                        {task.dueDate
                          ? `${isOverdue ? "Overdue" : "Due"} ${new Date(
                              task.dueDate
                            ).toLocaleDateString()}`
                          : "No due date"}
                      </p>
                    </div>
                    <StatusBadge value={task.priority} />
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Recent Activity"
            description="Latest updates across your pipeline"
          />
          <CardBody className="space-y-3">
            {recentActivities.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                Activity will appear here as you track applications.
              </p>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="flex items-start gap-2.5 text-xs">
                  <div className="mt-0.5 rounded-full bg-zinc-100 p-1 text-zinc-500 dark:bg-zinc-800">
                    <CheckCircle2 className="h-3 w-3" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {act.title}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {act.meta} • {formatRelativeTime(act.timestamp)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
