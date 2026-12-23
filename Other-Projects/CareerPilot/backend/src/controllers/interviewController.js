import Application from "../models/Application.js";
import Interview from "../models/Interview.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

async function verifyApplicationOwnership(applicationId, userId) {
  const app = await Application.findOne({ _id: applicationId, userId });
  if (!app) {
    throw new AppError("Referenced application not found", 404);
  }
  return app;
}

export const listInterviews = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const { status, interviewType, applicationId, timeframe, search } = req.query;

  const filter = { userId: req.userId };
  if (status && status !== "all") filter.status = status;
  if (interviewType && interviewType !== "all") filter.interviewType = interviewType;
  if (applicationId) filter.applicationId = applicationId;

  const now = new Date();
  if (timeframe === "upcoming") {
    filter.interviewDateTime = { $gte: now };
    filter.status = { $in: ["Scheduled", "Rescheduled"] };
  } else if (timeframe === "past") {
    filter.$or = [
      { interviewDateTime: { $lt: now } },
      { status: { $in: ["Completed", "Cancelled"] } },
    ];
  }

  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    const matchingApps = await Application.find({
      userId: req.userId,
      $or: [{ companyName: rx }, { jobTitle: rx }],
    }).select("_id");
    const appIds = matchingApps.map((a) => a._id);
    const searchClause = [
      { title: rx },
      { locationOrLink: rx },
      { prepNotes: rx },
      ...(appIds.length ? [{ applicationId: { $in: appIds } }] : []),
    ];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
      delete filter.$or;
    } else {
      filter.$or = searchClause;
    }
  }

  const sortOrder = timeframe === "past" ? -1 : 1;
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Interview.find(filter)
      .populate("applicationId", "companyName jobTitle status workMode")
      .sort({ interviewDateTime: sortOrder })
      .skip(skip)
      .limit(limit),
    Interview.countDocuments(filter),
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

export const getInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({
    _id: req.params.id,
    userId: req.userId,
  }).populate("applicationId", "companyName jobTitle status locationOrLink");

  if (!interview) {
    throw new AppError("Interview not found", 404);
  }

  res.status(200).json({
    success: true,
    data: { interview },
  });
});

export const createInterview = asyncHandler(async (req, res) => {
  await verifyApplicationOwnership(req.body.applicationId, req.userId);

  const interview = await Interview.create({
    ...req.body,
    userId: req.userId,
  });

  const populated = await interview.populate(
    "applicationId",
    "companyName jobTitle status workMode"
  );

  res.status(201).json({
    success: true,
    message: "Interview scheduled successfully",
    data: { interview: populated },
  });
});

export const updateInterview = asyncHandler(async (req, res) => {
  if (req.body.applicationId) {
    await verifyApplicationOwnership(req.body.applicationId, req.userId);
  }

  const interview = await Interview.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: req.body },
    { new: true, runValidators: true }
  ).populate("applicationId", "companyName jobTitle status workMode");

  if (!interview) {
    throw new AppError("Interview not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Interview updated successfully",
    data: { interview },
  });
});

export const deleteInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!interview) {
    throw new AppError("Interview not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Interview deleted successfully",
  });
});
