import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

/**
 * Double-Submit Cookie CSRF Protection Middleware
 *
 * Compares the 'X-XSRF-TOKEN' header sent by the client against the
 * 'XSRF-TOKEN' cookie issued by the server. If they do not match, the
 * request is rejected as an unauthorized cross-site submission.
 */
export const verifyCsrf = (req, res, next) => {
  // Safe read-only HTTP methods do not mutate state and are exempt from CSRF
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const cookieToken = req.cookies && (req.cookies['XSRF-TOKEN'] || req.cookies['xsrf-token']);
  const headerToken = req.headers && (req.headers['x-xsrf-token'] || req.headers['x-csrf-token']);

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new ApiError(403, 'CSRF verification failed: Missing or invalid XSRF token'));
  }

  next();
};
