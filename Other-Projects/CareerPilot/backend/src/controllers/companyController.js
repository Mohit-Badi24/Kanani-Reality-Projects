import mongoose from "mongoose";
import Application from "../models/Application.js";
import Company from "../models/Company.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listCompanies = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const { search, industry } = req.query;

  const filter = { userId: req.userId };
  if (industry && industry !== "all") {
    filter.industry = industry;
  }
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    filter.$or = [
      { name: rx },
      { industry: rx },
      { location: rx },
      { researchNotes: rx },
    ];
  }

  const skip = (page - 1) * limit;
  const [companies, total, appCounts] = await Promise.all([
    Company.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Company.countDocuments(filter),
    Application.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(req.userId),
          companyId: { $ne: null },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(appCounts.map((c) => [c._id.toString(), c.count]));
  const items = companies.map((company) => ({
    ...company,
    applicationCount: countMap.get(company._id.toString()) || 0,
  }));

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

export const getCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!company) {
    throw new AppError("Company not found", 404);
  }

  const applications = await Application.find({
    userId: req.userId,
    $or: [{ companyId: company._id }, { companyName: company.name }],
  }).sort({ applicationDate: -1 });

  res.status(200).json({
    success: true,
    data: { company, applications },
  });
});

export const createCompany = asyncHandler(async (req, res) => {
  const company = await Company.create({
    ...req.body,
    userId: req.userId,
  });

  res.status(201).json({
    success: true,
    message: "Company saved successfully",
    data: { company },
  });
});

export const updateCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: req.body },
    { new: true, runValidators: true }
  );

  if (!company) {
    throw new AppError("Company not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Company updated successfully",
    data: { company },
  });
});

export const deleteCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId,
  });

  if (!company) {
    throw new AppError("Company not found", 404);
  }

  await Application.updateMany(
    { userId: req.userId, companyId: company._id },
    { $set: { companyId: null } }
  );

  res.status(200).json({
    success: true,
    message: "Company deleted successfully",
  });
});
