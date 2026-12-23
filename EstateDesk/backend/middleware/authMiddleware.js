import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const resolveAuthenticatedSession = async (token) => {
  const decoded = jwt.verify(token, env.jwtAccessSecret);

  if (decoded.type !== 'access' || !decoded.sub || !decoded.sid) {
    throw new ApiError(401, 'Invalid authentication token claims.');
  }

  const [session, user] = await Promise.all([
    Session.findById(decoded.sid).select('revokedAt expiresAt user').lean(),
    User.findById(decoded.sub).select('name email role createdAt').lean(),
  ]);

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    throw new ApiError(401, 'Session is invalid or has been revoked.');
  }

  if (!user || session.user.toString() !== user._id.toString()) {
    throw new ApiError(401, 'Account associated with this session no longer exists.');
  }

  return { user, sessionId: session._id };
};

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[env.accessCookieName];

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in.');
  }

  let authContext;
  try {
    authContext = await resolveAuthenticatedSession(token);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Access token expired.');
    }
    throw new ApiError(401, 'Invalid authentication token.');
  }

  req.user = authContext.user;
  req.sessionId = authContext.sessionId;
  next();
});

export const authenticateOptional = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[env.accessCookieName];
  if (!token) {
    return next();
  }

  try {
    const authContext = await resolveAuthenticatedSession(token);
    req.user = authContext.user;
    req.sessionId = authContext.sessionId;
  } catch {
    // Public routes gracefully fall back to guest access if cookie is absent/expired
    req.user = undefined;
    req.sessionId = undefined;
  }

  next();
});
