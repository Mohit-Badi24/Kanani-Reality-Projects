import Application, { APPLICATION_STATUSES, EMPLOYMENT_TYPES } from "../models/Application.js";
import Interview from "../models/Interview.js";
import Task from "../models/Task.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function monthKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function monthLabel(key) {
  const [y, m] = key.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

export const getDashboard = asyncHandler(async (req, res) => {
  const userId = req.userId;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [applications, interviews, tasks] = await Promise.all([
    Application.find({ userId }).sort({ applicationDate: -1, createdAt: -1 }).lean(),
    Interview.find({ userId })
      .populate("applicationId", "companyName jobTitle status")
      .sort({ interviewDateTime: 1 })
      .lean(),
    Task.find({ userId })
      .populate("applicationId", "companyName jobTitle")
      .sort({ isCompleted: 1, dueDate: 1, createdAt: -1 })
      .lean(),
  ]);

  const statusCounts = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0]));
  const typeCounts = Object.fromEntries(EMPLOYMENT_TYPES.map((t) => [t, 0]));
  const monthBuckets = new Map();

  for (const app of applications) {
    statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
    typeCounts[app.employmentType] = (typeCounts[app.employmentType] || 0) + 1;

    const key = monthKey(app.applicationDate || app.createdAt);
    const bucket = monthBuckets.get(key) || {
      monthKey: key,
      label: monthLabel(key),
      applications: 0,
      interviews: 0,
      shortlisted: 0,
      offers: 0,
    };
    bucket.applications += 1;
    if (["Interview", "Shortlisted", "Offered"].includes(app.status)) {
      bucket.interviews += 1;
    }
    if (["Shortlisted", "Offered"].includes(app.status)) {
      bucket.shortlisted += 1;
    }
    if (app.status === "Offered") {
      bucket.offers += 1;
    }
    monthBuckets.set(key, bucket);
  }

  const upcomingInterviews = interviews
    .filter(
      (i) =>
        ["Scheduled", "Rescheduled"].includes(i.status) &&
        new Date(i.interviewDateTime) >= startOfToday
    )
    .slice(0, 5);

  const pendingTasks = tasks.filter((t) => !t.isCompleted).slice(0, 6);
  const overdueTasksCount = tasks.filter(
    (t) => !t.isCompleted && t.dueDate && new Date(t.dueDate) < startOfToday
  ).length;

  const recentActivities = [];
  for (const app of applications.slice(0, 10)) {
    recentActivities.push({
      id: `app-${app._id}`,
      type: "application",
      title: `${app.jobTitle} at ${app.companyName}`,
      meta: `Status: ${app.status}`,
      timestamp: app.updatedAt || app.createdAt,
      status: app.status,
    });
  }
  for (const interview of interviews.slice(0, 8)) {
    const company = interview.applicationId?.companyName || "Application";
    recentActivities.push({
      id: `int-${interview._id}`,
      type: "interview",
      title: `${interview.interviewType} interview — ${company}`,
      meta: `${interview.status}`,
      timestamp: interview.updatedAt || interview.createdAt,
      status: interview.status,
    });
  }
  for (const task of tasks.filter((t) => t.isCompleted).slice(0, 5)) {
    recentActivities.push({
      id: `task-${task._id}`,
      type: "task",
      title: `Completed: ${task.title}`,
      meta: task.priority,
      timestamp: task.completedAt || task.updatedAt,
      status: "Completed",
    });
  }

  recentActivities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const timeline = Array.from(monthBuckets.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const applicationsByStatus = APPLICATION_STATUSES.map((name) => ({
    name,
    value: statusCounts[name] || 0,
  })).filter((item) => item.value > 0);

  const applicationsByType = EMPLOYMENT_TYPES.map((name) => ({
    name,
    value: typeCounts[name] || 0,
  })).filter((item) => item.value > 0);

  res.status(200).json({
    success: true,
    data: {
      kpis: {
        totalApplications: applications.length,
        underReview: (statusCounts.Applied || 0) + (statusCounts.Assessment || 0),
        shortlisted: statusCounts.Shortlisted || 0,
        interviewInvitations: Math.max(
          statusCounts.Interview || 0,
          interviews.length
        ),
        offersReceived: statusCounts.Offered || 0,
        rejectedApplications: statusCounts.Rejected || 0,
        upcomingInterviewsCount: upcomingInterviews.length,
        overdueTasksCount,
      },
      charts: {
        applicationsOverTime: timeline.map((t) => ({
          name: t.label,
          applications: t.applications,
        })),
        applicationsByStatus,
        applicationsByType,
        monthlyPerformance: timeline.map((t) => ({
          name: t.label,
          applied: t.applications,
          interviews: t.interviews,
          offers: t.offers,
        })),
      },
      upcomingInterviews,
      upcomingTasks: pendingTasks,
      recentActivities: recentActivities.slice(0, 10),
    },
  });
});
