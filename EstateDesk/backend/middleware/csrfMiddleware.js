import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const getAllowedOrigins = () =>
  env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const extractRequestOrigin = (req) => {
  if (req.headers.origin) {
    return req.headers.origin.trim();
  }
  if (req.headers.referer) {
    try {
      return new URL(req.headers.referer).origin;
    } catch {
      return 'INVALID_REFERER';
    }
  }
  return null;
};

export const verifyTrustedOrigin = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const requestOrigin = extractRequestOrigin(req);
  if (requestOrigin) {
    const allowedOrigins = getAllowedOrigins();
    if (requestOrigin === 'INVALID_REFERER' || !allowedOrigins.includes(requestOrigin)) {
      return next(new ApiError(403, 'Request origin is not trusted.'));
    }
  }

  next();
};

const tokensMatch = (cookieToken, headerToken) => {
  if (typeof cookieToken !== 'string' || typeof headerToken !== 'string') return false;
  if (!cookieToken || !headerToken) return false;
  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const verifyCsrf = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  // Enforce trusted origin when Origin/Referer header is present
  const requestOrigin = extractRequestOrigin(req);
  if (requestOrigin) {
    const allowedOrigins = getAllowedOrigins();
    if (requestOrigin === 'INVALID_REFERER' || !allowedOrigins.includes(requestOrigin)) {
      return next(new ApiError(403, 'Request origin is not trusted.'));
    }
  }

  const cookieToken = req.cookies?.[env.csrfCookieName];
  const headerToken = req.headers['x-csrf-token'];

  if (!tokensMatch(cookieToken, headerToken)) {
    return next(new ApiError(403, 'Invalid or missing CSRF token.'));
  }

  next();
};

export const verifyCsrfIfSessionCookiePresent = (req, res, next) => {
  const hasAuthCookie = Boolean(
    req.cookies?.[env.accessCookieName] ||
      req.cookies?.[env.refreshCookieName] ||
      req.cookies?.[env.csrfCookieName]
  );

  if (!hasAuthCookie) {
    return verifyTrustedOrigin(req, res, next);
  }

  return verifyCsrf(req, res, next);
};
