import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const createLimitHandler = (message) => (_req, _res, next) => {
  next(new ApiError(429, message));
};

export const createAuthLimiter = ({
  windowMs = env.authRateLimitWindowMs,
  limit = env.authRateLimitMax,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many authentication attempts. Please try again later.'),
  });

export const createApiLimiter = ({
  windowMs = env.rateLimitWindowMs,
  limit = env.rateLimitMax,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.originalUrl === '/api/health',
    handler: createLimitHandler('Too many requests. Please slow down and try again shortly.'),
  });

export const createEnquiryLimiter = ({
  windowMs = 15 * 60 * 1000,
  limit = 12,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many enquiry submissions. Please try again later.'),
  });

export const createReviewLimiter = ({
  windowMs = 15 * 60 * 1000,
  limit = 20,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many review actions. Please try again shortly.'),
  });

export const authLimiter = createAuthLimiter();
export const apiLimiter = createApiLimiter();
export const enquiryLimiter = createEnquiryLimiter();
export const reviewLimiter = createReviewLimiter();
