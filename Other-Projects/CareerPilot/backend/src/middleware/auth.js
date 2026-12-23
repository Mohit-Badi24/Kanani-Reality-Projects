import jwt from "jsonwebtoken";
import env from "../config/env.js";
import User from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new AppError("Authentication required", 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError("Authentication required", 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError("Invalid or expired authentication token", 401);
  }

  const user = await User.findById(decoded.sub).select("_id name email themePreference");
  if (!user) {
    throw new AppError("User account no longer exists", 401);
  }

  req.userId = user._id.toString();
  req.user = user;
  next();
});
