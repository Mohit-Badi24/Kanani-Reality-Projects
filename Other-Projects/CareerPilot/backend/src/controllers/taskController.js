import Application from "../models/Application.js";
import Task from "../models/Task.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

async function verifyApplicationOwnership(applicationId, userId) {
  if (!applicationId) return null;
  const app = await Application.findOne({ _id: applicationId, userId });
  if (!app) {
    throw new AppError("Referenced application not found", 404);
  }
  return app;
}

export const listTasks = asyncHandler(async (req, res) => {
  const { status, priority, applicationId, search } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const filter = { userId: req.userId };
  if (priority && priority !== "all") filter.priority = priority;
  if (applicationId) filter.applicationId = applicationId;

  if (status === "completed") {
    filter.isCompleted = true;
  } else if (status === "overdue") {
    filter.isCompleted = false;
    filter.dueDate = { $lt: startOfToday };
  } else if (status === "upcoming") {
    filter.isCompleted = false;
    filter.$or = [{ dueDate: null }, { dueDate: { $gte: startOfToday } }];
  } else if (status === "pending") {
    filter.isCompleted = false;
  }

  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    const searchClause = [{ title: rx }, { description: rx }, { category: rx }];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }

  const skip = (page - 1) * limit;
  const [items, total, allTasks] = await Promise.all([
    Task.find(filter)
      .populate("applicationId", "companyName jobTitle status")
      .sort({ isCompleted: 1, dueDate: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Task.countDocuments(filter),
    Task.find({ userId: req.userId }).select("isCompleted dueDate").lean(),
  ]);

  let overdueCount = 0;
  let upcomingCount = 0;
  let completedCount = 0;
  for (const t of allTasks) {
    if (t.isCompleted) {
      completedCount += 1;
    } else if (t.dueDate && new Date(t.dueDate) < startOfToday) {
      overdueCount += 1;
    } else {
      upcomingCount += 1;
    }
  }

  res.status(200).json({
    success: true,
    data: {
      items,
      summary: {
        totalCount: allTasks.length,
        overdueCount,
        upcomingCount,
        completedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
});

export const createTask = asyncHandler(async (req, res) => {
  const payload = { ...req.body, userId: req.userId };
  if (payload.applicationId) {
    await verifyApplicationOwnership(payload.applicationId, req.userId);
  } else {
    payload.applicationId = null;
  }

  if (payload.isCompleted) {
    payload.completedAt = new Date();
  }

  const task = await Task.create(payload);
  const populated = await task.populate("applicationId", "companyName jobTitle status");

  res.status(201).json({
    success: true,
    message: "Task created successfully",
    data: { task: populated },
  });
});

export const updateTask = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (Object.prototype.hasOwnProperty.call(updates, "applicationId")) {
    if (updates.applicationId) {
      await verifyApplicationOwnership(updates.applicationId, req.userId);
    } else {
      updates.applicationId = null;
    }
  }

  if (Object.prototype.hasOwnProperty.call(updates, "isCompleted")) {
    updates.completedAt = updates.isCompleted ? new Date() : null;
  }

  const task = await Task.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: updates },
    { new: true, runValidators: true }
  ).populate("applicationId", "companyName jobTitle status");

  if (!task) {
    throw new AppError("Task not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Task updated successfully",
    data: { task },
  });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!task) {
    throw new AppError("Task not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Task deleted successfully",
  });
});
