import Application, { APPLICATION_STATUSES } from "../models/Application.js";
import Interview from "../models/Interview.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { toCsv } from "../utils/csv.js";

function buildDateFilter(userId, fromDate, toDate) {
  const filter = { userId };
  if (fromDate || toDate) {
    filter.applicationDate = {};
    if (fromDate) {
      const from = new Date(fromDate);
      if (!Number.isNaN(from.getTime())) filter.applicationDate.$gte = from;
    }
    if (toDate) {
      const to = new Date(toDate);
      if (!Number.isNaN(to.getTime())) {
        to.setHours(23, 59, 59, 999);
        filter.applicationDate.$lte = to;
      }
    }
    if (Object.keys(filter.applicationDate).length === 0) {
      delete filter.applicationDate;
    }
  }
  return filter;
}

async function computeReportData(userId, fromDate, toDate) {
  const filter = buildDateFilter(userId, fromDate, toDate);
  const applications = await Application.find(filter).sort({ applicationDate: 1 }).lean();
  const appIds = applications.map((a) => a._id);
  const interviews = appIds.length
    ? await Interview.find({ userId, applicationId: { $in: appIds } }).lean()
    : [];

  const totalApplications = applications.length;
  const interviewAppSet = new Set(interviews.map((i) => i.applicationId.toString()));
  for (const app of applications) {
    const reachedInterview =
      ["Interview", "Shortlisted", "Offered"].includes(app.status) ||
      (app.statusHistory || []).some((h) =>
        ["Interview", "Shortlisted", "Offered"].includes(h.status)
      );
    if (reachedInterview) {
      interviewAppSet.add(app._id.toString());
    }
  }

  const offersCount = applications.filter((a) => a.status === "Offered").length;
  const interviewConversionRate =
    totalApplications > 0
      ? Number(((interviewAppSet.size / totalApplications) * 100).toFixed(1))
      : 0;
  const offerConversionRate =
    totalApplications > 0
      ? Number(((offersCount / totalApplications) * 100).toFixed(1))
      : 0;

  const statusMap = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0]));
  const monthMap = new Map();
  const companyMap = new Map();
  const workModeMap = new Map();
  const employmentTypeMap = new Map();

  for (const app of applications) {
    statusMap[app.status] = (statusMap[app.status] || 0) + 1;

    const d = new Date(app.applicationDate || app.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    const monthEntry = monthMap.get(key) || { monthKey: key, name: label, count: 0 };
    monthEntry.count += 1;
    monthMap.set(key, monthEntry);

    const comp = companyMap.get(app.companyName) || {
      company: app.companyName,
      total: 0,
      offers: 0,
      interviews: 0,
    };
    comp.total += 1;
    if (app.status === "Offered") comp.offers += 1;
    if (interviewAppSet.has(app._id.toString())) comp.interviews += 1;
    companyMap.set(app.companyName, comp);

    workModeMap.set(app.workMode, (workModeMap.get(app.workMode) || 0) + 1);
    employmentTypeMap.set(
      app.employmentType,
      (employmentTypeMap.get(app.employmentType) || 0) + 1
    );
  }

  return {
    summary: {
      totalApplications,
      interviewsReached: interviewAppSet.size,
      totalInterviewsScheduled: interviews.length,
      offersReceived: offersCount,
      interviewConversionRate,
      offerConversionRate,
    },
    statusDistribution: APPLICATION_STATUSES.map((status) => ({
      name: status,
      count: statusMap[status] || 0,
    })),
    monthlyActivity: Array.from(monthMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    ),
    companyDistribution: Array.from(companyMap.values()).sort(
      (a, b) => b.total - a.total
    ),
    workModeDistribution: Array.from(workModeMap.entries()).map(([name, value]) => ({
      name,
      value,
    })),
    employmentTypeDistribution: Array.from(employmentTypeMap.entries()).map(
      ([name, value]) => ({ name, value })
    ),
  };
}

export const getReports = asyncHandler(async (req, res) => {
  const { fromDate, toDate } = req.query;
  const report = await computeReportData(req.userId, fromDate, toDate);
  res.status(200).json({
    success: true,
    data: report,
  });
});

export const exportApplicationsCsv = asyncHandler(async (req, res) => {
  const { fromDate, toDate, status } = req.query;
  const filter = buildDateFilter(req.userId, fromDate, toDate);
  if (status && status !== "all") {
    filter.status = status;
  }

  const applications = await Application.find(filter)
    .sort({ applicationDate: -1 })
    .lean();

  const headers = [
    { key: "companyName", label: "Company" },
    { key: "jobTitle", label: "Job Title" },
    { key: "status", label: "Status" },
    { key: "employmentType", label: "Employment Type" },
    { key: "workMode", label: "Work Mode" },
    { key: "jobLocation", label: "Location" },
    { key: "salaryOrStipend", label: "Salary / Stipend" },
    { key: "applicationDate", label: "Application Date" },
    { key: "applicationDeadline", label: "Deadline" },
    { key: "recruiterName", label: "Recruiter Name" },
    { key: "recruiterEmail", label: "Recruiter Email" },
    { key: "applicationUrl", label: "Application URL" },
    { key: "notes", label: "Notes" },
  ];

  const rows = applications.map((a) => ({
    ...a,
    applicationDate: a.applicationDate
      ? new Date(a.applicationDate).toISOString().slice(0, 10)
      : "",
    applicationDeadline: a.applicationDeadline
      ? new Date(a.applicationDeadline).toISOString().slice(0, 10)
      : "",
  }));

  const csv = toCsv(headers, rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="careerpilot-applications.csv"'
  );
  res.status(200).send(csv);
});

export const exportReportCsv = asyncHandler(async (req, res) => {
  const { fromDate, toDate } = req.query;
  const report = await computeReportData(req.userId, fromDate, toDate);

  const headers = [
    { key: "section", label: "Section" },
    { key: "metric", label: "Metric / Category" },
    { key: "value", label: "Value" },
    { key: "extra", label: "Details" },
  ];

  const rows = [
    {
      section: "Overview",
      metric: "Total Applications",
      value: report.summary.totalApplications,
      extra: "",
    },
    {
      section: "Overview",
      metric: "Applications Reaching Interview",
      value: report.summary.interviewsReached,
      extra: `${report.summary.interviewConversionRate}% conversion`,
    },
    {
      section: "Overview",
      metric: "Offers Received",
      value: report.summary.offersReceived,
      extra: `${report.summary.offerConversionRate}% conversion`,
    },
    ...report.statusDistribution.map((s) => ({
      section: "Status Distribution",
      metric: s.name,
      value: s.count,
      extra: "",
    })),
    ...report.companyDistribution.map((c) => ({
      section: "Company Distribution",
      metric: c.company,
      value: c.total,
      extra: `Interviews: ${c.interviews}, Offers: ${c.offers}`,
    })),
  ];

  const csv = toCsv(headers, rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="careerpilot-analytics-report.csv"'
  );
  res.status(200).send(csv);
});
