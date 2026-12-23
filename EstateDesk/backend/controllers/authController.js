import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookies, csrfCookieOptions, setAuthCookies } from '../utils/cookies.js';
import {
  generateAccessToken,
  generateCsrfToken,
  generateRefreshToken,
  hashToken,
} from '../utils/generateToken.js';
import { validateLoginPayload, validateRegisterPayload } from '../utils/validators.js';

const serializeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
});

const createSessionAndIssueCookies = async (req, res, user) => {
  const sessionId = new mongoose.Types.ObjectId();
  const accessToken = generateAccessToken(user, sessionId);
  const refreshToken = generateRefreshToken(user, sessionId);
  const csrfToken = generateCsrfToken();

  await Session.create({
    _id: sessionId,
    user: user._id,
    tokenHash: hashToken(refreshToken),
    usedTokenHashes: [],
    expiresAt: new Date(Date.now() + env.refreshTokenMaxAgeMs),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 256),
    ipAddress: String(req.ip || req.socket?.remoteAddress || '').slice(0, 64),
  });

  setAuthCookies(res, { accessToken, refreshToken, csrfToken });
  return csrfToken;
};

export const getCsrfToken = asyncHandler(async (req, res) => {
  let csrfToken = req.cookies?.[env.csrfCookieName];
  if (!csrfToken || typeof csrfToken !== 'string' || csrfToken.length < 32) {
    csrfToken = generateCsrfToken();
    res.cookie(env.csrfCookieName, csrfToken, csrfCookieOptions());
  }

  res.status(200).json({
    success: true,
    csrfToken,
  });
});

export const register = asyncHandler(async (req, res) => {
  const { isValid, errors, data } = validateRegisterPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please fix the validation errors.', errors);
  }

  // Rely on MongoDB's unique email index atomically instead of a redundant preliminary User.exists() lookup.
  // Public registration always creates a standard 'user' account to prevent privilege escalation.
  let user;
  try {
    user = await User.create({
      name: data.name,
      email: data.email,
      password: data.password,
      role: 'user',
    });
  } catch (error) {
    if (error?.code === 11000 || error?.cause?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists.');
    }
    throw error;
  }

  const csrfToken = await createSessionAndIssueCookies(req, res, user);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    csrfToken,
    user: serializeUser(user),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { isValid, errors, data } = validateLoginPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please provide your email and password.', errors);
  }

  const user = await User.findOne({ email: data.email })
    .select('_id name email role createdAt password')
    .lean();
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordMatch = await bcrypt.compare(data.password, user.password);
  if (!isPasswordMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const csrfToken = await createSessionAndIssueCookies(req, res, user);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully.',
    csrfToken,
    user: serializeUser(user),
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[env.refreshCookieName];
  if (!rawRefreshToken) {
    clearAuthCookies(res);
    throw new ApiError(401, 'Refresh token is missing.');
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefreshToken, env.jwtRefreshSecret);
  } catch (error) {
    clearAuthCookies(res);
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Refresh session expired. Please log in again.');
    }
    throw new ApiError(401, 'Invalid refresh token.');
  }

  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.sid) {
    clearAuthCookies(res);
    throw new ApiError(401, 'Invalid refresh token claims.');
  }

  const incomingHash = hashToken(rawRefreshToken);
  const nextRefreshToken = generateRefreshToken({ _id: decoded.sub }, decoded.sid);
  const nextHash = hashToken(nextRefreshToken);
  const now = new Date();

  const updatedSession = await Session.findOneAndUpdate(
    {
      _id: decoded.sid,
      user: decoded.sub,
      tokenHash: incomingHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        tokenHash: nextHash,
        lastRotatedAt: now,
        expiresAt: new Date(Date.now() + env.refreshTokenMaxAgeMs),
      },
      $push: {
        usedTokenHashes: {
          $each: [incomingHash],
          $slice: -20,
        },
      },
    },
    {
      returnDocument: 'after',
      lean: true,
      projection: { _id: 1, user: 1 },
    }
  );

  if (!updatedSession) {
    const existingSession = await Session.findById(decoded.sid)
      .select('revokedAt usedTokenHashes')
      .lean();

    if (
      existingSession &&
      !existingSession.revokedAt &&
      existingSession.usedTokenHashes.includes(incomingHash)
    ) {
      await Session.updateOne(
        { _id: existingSession._id },
        {
          $set: {
            revokedAt: new Date(),
            revokedReason: 'refresh_token_reuse_detected',
          },
        }
      );
      clearAuthCookies(res);
      throw new ApiError(401, 'Refresh token reuse detected. Session has been revoked.');
    }

    clearAuthCookies(res);
    throw new ApiError(401, 'Refresh session is invalid, expired, or revoked.');
  }

  const user = await User.findById(updatedSession.user)
    .select('_id name email role createdAt')
    .lean();
  if (!user) {
    await Session.updateOne(
      { _id: updatedSession._id },
      { $set: { revokedAt: new Date(), revokedReason: 'user_not_found' } }
    );
    clearAuthCookies(res);
    throw new ApiError(401, 'Account associated with this session no longer exists.');
  }

  const newAccessToken = generateAccessToken(user, updatedSession._id);
  const existingCsrf = req.cookies?.[env.csrfCookieName];
  const csrfToken =
    existingCsrf && typeof existingCsrf === 'string' && existingCsrf.length >= 32
      ? existingCsrf
      : generateCsrfToken();

  setAuthCookies(res, {
    accessToken: newAccessToken,
    refreshToken: nextRefreshToken,
    csrfToken,
  });

  res.status(200).json({
    success: true,
    message: 'Session refreshed.',
    csrfToken,
    user: serializeUser(user),
  });
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefresh = req.cookies?.[env.refreshCookieName];
  const rawAccess = req.cookies?.[env.accessCookieName];

  let sessionId = null;

  if (rawRefresh) {
    try {
      const decoded = jwt.verify(rawRefresh, env.jwtRefreshSecret, { ignoreExpiration: true });
      sessionId = decoded?.sid || null;
    } catch {
      // Ignore invalid token signature on logout; still clear cookies
    }
  }

  if (!sessionId && rawAccess) {
    try {
      const decoded = jwt.verify(rawAccess, env.jwtAccessSecret, { ignoreExpiration: true });
      sessionId = decoded?.sid || null;
    } catch {
      // Ignore invalid token signature on logout; still clear cookies
    }
  }

  if (sessionId) {
    await Session.updateOne(
      { _id: sessionId, revokedAt: null },
      {
        $set: {
          revokedAt: new Date(),
          revokedReason: 'logout',
        },
      }
    );
  }

  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
});
