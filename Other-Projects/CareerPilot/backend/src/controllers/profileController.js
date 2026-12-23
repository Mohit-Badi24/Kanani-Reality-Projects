import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sanitizeUser } from "./authController.js";

export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  res.status(200).json({
    success: true,
    data: { user: sanitizeUser(user) },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updates = { ...req.body };

  if (updates.email) {
    const existing = await User.findOne({
      email: updates.email,
      _id: { $ne: req.userId },
    });
    if (existing) {
      throw new AppError("Email address is already in use", 409);
    }
  }

  const user = await User.findByIdAndUpdate(
    req.userId,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new AppError("User not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    data: { user: sanitizeUser(user) },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.userId).select("+passwordHash");

  if (!user) {
    throw new AppError("User not found", 404);
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError("Current password is incorrect", 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  res.status(200).json({
    success: true,
    message: "Password updated successfully",
  });
});
