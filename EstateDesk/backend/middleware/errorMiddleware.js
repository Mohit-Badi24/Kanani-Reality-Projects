import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const isDatabaseUnavailableError = (err) => {
  if (!err) return false;
  if (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoNetworkTimeoutError' ||
    err.name === 'MongoWaitQueueTimeoutError' ||
    err.name === 'MongoNotConnectedError' ||
    err.code === 50 ||
    err.codeName === 'MaxTimeMSExpired'
  ) {
    return true;
  }

  if (err.name === 'MongooseError' && typeof err.message === 'string') {
    return /buffering timed out|client must be connected|not connected/i.test(err.message);
  }

  return false;
};

export const notFoundHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    details = Object.fromEntries(
      Object.entries(err.errors).map(([field, error]) => [field, error.message])
    );
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for field '${err.path}'.`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `An account with this ${duplicateField} already exists.`;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token.';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Session expired. Please log in again.';
  } else if (isDatabaseUnavailableError(err)) {
    statusCode = 503;
    message = 'Database service is temporarily unavailable. Please try again shortly.';
  }

  if (statusCode >= 500) {
    console.error('Server Error:', err);
  }

  const responseBody = {
    success: false,
    message,
    ...(details ? { errors: details } : {}),
    ...(env.nodeEnv === 'development' && statusCode >= 500 ? { stack: err.stack } : {}),
  };

  res.status(statusCode).json(responseBody);
};
