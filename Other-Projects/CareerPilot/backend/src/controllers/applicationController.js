import Application, { APPLICATION_STATUSES } from "../models/Application.js";
import Company from "../models/Company.js";
import Interview from "../models/Interview.js";
import Task from "../models/Task.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

async function verifyCompanyOwnership(companyId, userId) {
  if (!companyId) return null;
  const company = await Company.findOne({ _id: companyId, userId });
  if (!company) {
    throw new AppError("Referenced company not found", 404);
  }
  return company;
}

function buildApplicationFilter(userId, query) {
  const filter = { userId };
  const { search, status, company, position, workMode, employmentType, fromDate, toDate } = query;

  if (status && status !== "all") {
    const statuses = String(status)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => APPLICATION_STATUSES.includes(s));
    if (statuses.length > 0) {
      filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
    }
  }

  if (company) {
    filter.companyName = { $regex: escapeRegex(company), $options: "i" };
  }
  if (position) {
    filter.jobTitle = { $regex: escapeRegex(position), $options: "i" };
  }
  if (workMode && workMode !== "all") {
    filter.workMode = workMode;
  }
  if (employmentType && employmentType !== "all") {
    filter.employmentType = employmentType;
  }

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

  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { companyName: rx },
      { jobTitle: rx },
      { jobLocation: rx },
      { recruiterName: rx },
      { notes: rx },
    ];
  }

  return filter;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const listApplications = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const allowedSortFields = new Set([
    "applicationDate",
    "createdAt",
    "updatedAt",
    "companyName",
    "jobTitle",
    "status",
    "applicationDeadline",
  ]);
  const sortBy = allowedSortFields.has(req.query.sortBy)
    ? req.query.sortBy
    : "applicationDate";
  const sortOrder = req.query.sortOrder === "asc" ? 1 : -1;

  const filter = buildApplicationFilter(req.userId, req.query);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Application.find(filter)
      .populate("companyId", "name website industry location")
      .sort({ [sortBy]: sortOrder, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Application.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

export const getApplication = asyncHandler(async (req, res) => {
  const application = await Application.findOne({
    _id: req.params.id,
    userId: req.userId,
  }).populate("companyId", "name website industry location size researchNotes");

  if (!application) {
    throw new AppError("Application not found", 404);
  }

  const [interviews, tasks] = await Promise.all([
    Interview.find({ userId: req.userId, applicationId: application._id }).sort({
      interviewDateTime: 1,
    }),
    Task.find({ userId: req.userId, applicationId: application._id }).sort({
      isCompleted: 1,
      dueDate: 1,
    }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      application,
      interviews,
      tasks,
    },
  });
});

export const createApplication = asyncHandler(async (req, res) => {
  const payload = { ...req.body, userId: req.userId };

  if (payload.companyId) {
    const company = await verifyCompanyOwnership(payload.companyId, req.userId);
    if (!payload.companyWebsite && company.website) {
      payload.companyWebsite = company.website;
    }
  } else {
    payload.companyId = null;
  }

  if (!payload.applicationDate) {
    payload.applicationDate = new Date();
  }

  payload.statusHistory = [
    { status: payload.status || "Applied", changedAt: new Date() },
  ];

  const application = await Application.create(payload);
  res.status(201).json({
    success: true,
    message: "Application created successfully",
    data: { application },
  });
});

export const updateApplication = asyncHandler(async (req, res) => {
  const existing = await Application.findOne({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!existing) {
    throw new AppError("Application not found", 404);
  }

  const updates = { ...req.body };
  if (Object.prototype.hasOwnProperty.call(updates, "companyId")) {
    if (updates.companyId) {
      await verifyCompanyOwnership(updates.companyId, req.userId);
    } else {
      updates.companyId = null;
    }
  }

  const nextStatus = updates.status;
  Object.assign(existing, updates);

  if (nextStatus && nextStatus !== existing.statusHistory.at(-1)?.status) {
    existing.statusHistory.push({ status: nextStatus, changedAt: new Date() });
  }

  await existing.save();

  res.status(200).json({
    success: true,
    message: "Application updated successfully",
    data: { application: existing },
  });
});

export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const existing = await Application.findOne({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!existing) {
    throw new AppError("Application not found", 404);
  }

  const { status } = req.body;
  if (existing.status !== status) {
    existing.status = status;
    existing.statusHistory.push({ status, changedAt: new Date() });
    await existing.save();
  }

  res.status(200).json({
    success: true,
    message: "Application status updated",
    data: { application: existing },
  });
});

export const deleteApplication = asyncHandler(async (req, res) => {
  const application = await Application.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!application) {
    throw new AppError("Application not found", 404);
  }

  await Promise.all([
    Interview.deleteMany({ userId: req.userId, applicationId: application._id }),
    Task.updateMany(
      { userId: req.userId, applicationId: application._id },
      { $set: { applicationId: null } }
    ),
  ]);

  res.status(200).json({
    success: true,
    message: "Application deleted successfully",
  });
});
