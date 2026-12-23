import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env.js';

/**
 * Generate Access Token, Refresh Token, and Anti-CSRF Token
 */
export const generateTokens = (user, membership = null) => {
  const rawBusinessId = membership?.businessId?._id || membership?.businessId;
  const accessPayload = {
    sub: user._id.toString(),
    email: user.email,
    businessId: rawBusinessId ? rawBusinessId.toString() : null,
    role: membership?.role || null,
  };

  const accessToken = jwt.sign(accessPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });

  const refreshPayload = {
    sub: user._id.toString(),
  };

  const refreshToken = jwt.sign(refreshPayload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });

  // Generate a random anti-CSRF token for double-submit verification
  const csrfToken = crypto.randomBytes(32).toString('hex');

  return { accessToken, refreshToken, csrfToken };
};

/**
 * Set Secure HttpOnly Refresh Cookie and readable XSRF-TOKEN Cookie
 */
export const setAuthCookies = (res, refreshToken, csrfToken) => {
  const isProduction = env.NODE_ENV === 'production';

  // 1. Refresh Token: Strictly HttpOnly to block XSS credential theft
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth', // Scoped exclusively to auth renewal/logout endpoints
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  // 2. Anti-CSRF Token: Readable by JavaScript so client can echo in custom header
  res.cookie('XSRF-TOKEN', csrfToken, {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

/**
 * Clear Authentication Cookies on Logout
 */
export const clearAuthCookies = (res) => {
  const isProduction = env.NODE_ENV === 'production';
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth',
  });
  res.clearCookie('XSRF-TOKEN', {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'strict',
  });
};
