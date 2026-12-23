import PreparationQuestion from "../models/PreparationQuestion.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listPrepQuestions = asyncHandler(async (req, res) => {
  const { category, difficulty, isCompleted, search } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const filter = { userId: req.userId };
  if (category && category !== "all") filter.category = category;
  if (difficulty && difficulty !== "all") filter.difficulty = difficulty;
  if (isCompleted === "true") filter.isCompleted = true;
  if (isCompleted === "false") filter.isCompleted = false;

  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    filter.$or = [{ question: rx }, { answerNotes: rx }, { category: rx }, { tags: rx }];
  }

  const skip = (page - 1) * limit;
  const [items, total, allForSummary] = await Promise.all([
    PreparationQuestion.find(filter)
      .sort({ isCompleted: 1, updatedAt: -1 })
      .skip(skip)
      .limit(limit),
    PreparationQuestion.countDocuments(filter),
    PreparationQuestion.find({ userId: req.userId }).select("category isCompleted").lean(),
  ]);

  const categoryMap = new Map();
  let totalCompleted = 0;
  for (const item of allForSummary) {
    if (item.isCompleted) totalCompleted += 1;
    const entry = categoryMap.get(item.category) || {
      category: item.category,
      total: 0,
      completed: 0,
    };
    entry.total += 1;
    if (item.isCompleted) entry.completed += 1;
    categoryMap.set(item.category, entry);
  }

  res.status(200).json({
    success: true,
    data: {
      items,
      summary: {
        totalCount: allForSummary.length,
        completedCount: totalCompleted,
        completionRate:
          allForSummary.length > 0
            ? Math.round((totalCompleted / allForSummary.length) * 100)
            : 0,
        categories: Array.from(categoryMap.values()).sort((a, b) =>
          a.category.localeCompare(b.category)
        ),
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

export const createPrepQuestion = asyncHandler(async (req, res) => {
  const payload = { ...req.body, userId: req.userId };
  if (payload.isCompleted) {
    payload.completedAt = new Date();
  }
  const question = await PreparationQuestion.create(payload);

  res.status(201).json({
    success: true,
    message: "Preparation question added",
    data: { question },
  });
});

export const updatePrepQuestion = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (Object.prototype.hasOwnProperty.call(updates, "isCompleted")) {
    updates.completedAt = updates.isCompleted ? new Date() : null;
  }

  const question = await PreparationQuestion.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!question) {
    throw new AppError("Preparation question not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Preparation question updated",
    data: { question },
  });
});

export const deletePrepQuestion = asyncHandler(async (req, res) => {
  const question = await PreparationQuestion.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!question) {
    throw new AppError("Preparation question not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Preparation question deleted",
  });
});
