import Skill from "../models/Skill.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listSkills = asyncHandler(async (req, res) => {
  const { category, proficiencyLevel, isCompleted, search } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const filter = { userId: req.userId };
  if (category && category !== "all") filter.category = category;
  if (proficiencyLevel && proficiencyLevel !== "all") {
    filter.proficiencyLevel = proficiencyLevel;
  }
  if (isCompleted === "true") filter.isCompleted = true;
  if (isCompleted === "false") filter.isCompleted = false;

  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    filter.$or = [{ name: rx }, { category: rx }, { notes: rx }];
  }

  const skip = (page - 1) * limit;
  const [items, total, allSkills] = await Promise.all([
    Skill.find(filter).sort({ isCompleted: 1, updatedAt: -1 }).skip(skip).limit(limit),
    Skill.countDocuments(filter),
    Skill.find({ userId: req.userId }).select("category progressPercent isCompleted").lean(),
  ]);

  const completedCount = allSkills.filter((s) => s.isCompleted).length;
  const avgProgress =
    allSkills.length > 0
      ? Math.round(
          allSkills.reduce((acc, s) => acc + (s.progressPercent || 0), 0) /
            allSkills.length
        )
      : 0;
  const categories = Array.from(new Set(allSkills.map((s) => s.category))).sort();

  res.status(200).json({
    success: true,
    data: {
      items,
      summary: {
        totalCount: allSkills.length,
        completedCount,
        averageProgress: avgProgress,
        categories,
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

export const createSkill = asyncHandler(async (req, res) => {
  const payload = { ...req.body, userId: req.userId };
  if (payload.isCompleted && payload.progressPercent < 100) {
    payload.progressPercent = 100;
  }
  const skill = await Skill.create(payload);

  res.status(201).json({
    success: true,
    message: "Skill added successfully",
    data: { skill },
  });
});

export const updateSkill = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (updates.isCompleted === true && updates.progressPercent === undefined) {
    updates.progressPercent = 100;
  } else if (updates.progressPercent === 100 && updates.isCompleted === undefined) {
    updates.isCompleted = true;
  }

  const skill = await Skill.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!skill) {
    throw new AppError("Skill not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Skill updated successfully",
    data: { skill },
  });
});

export const deleteSkill = asyncHandler(async (req, res) => {
  const skill = await Skill.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!skill) {
    throw new AppError("Skill not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Skill deleted successfully",
  });
});
