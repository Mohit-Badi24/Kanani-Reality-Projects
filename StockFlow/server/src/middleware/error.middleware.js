import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { env } from '../config/env.js';

/**
 * Centralized Global Error Handling Middleware
 */
export const errorHandler = (err, req, res, next) => {
  let error = err;

  // 1. Convert non-ApiError instances into structured ApiError
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    const message = error.message || 'Internal Server Error';

    // Handle Mongoose Bad ObjectId (CastError)
    if (error.name === 'CastError') {
      error = ApiError.badRequest(`Invalid resource identifier: ${error.value}`);
    }
    // Handle Mongoose Duplicate Key Error (E11000)
    else if (error.code === 11000) {
      const field = Object.keys(error.keyValue || {})[0] || 'field';
      error = ApiError.conflict(`Duplicate value entered for unique index: ${field}`, [
        { field, message: `${field} must be unique` },
      ]);
    }
    // Handle Mongoose Schema Validation Error
    else if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors || {}).map((val) => ({
        field: val.path,
        message: val.message,
      }));
      error = ApiError.unprocessable('Database validation error', errors);
    }
    // Handle JWT Verification Errors
    else if (error.name === 'JsonWebTokenError') {
      error = ApiError.unauthorized('Invalid authentication token');
    } else if (error.name === 'TokenExpiredError') {
      error = ApiError.unauthorized('Authentication token has expired');
    } else {
      error = new ApiError(statusCode, message, [], err.stack);
    }
  }

  // 2. Log internal errors (500)
  if (error.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} - ${error.message}`, error);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} - ${error.statusCode} ${error.message}`);
  }

  // 3. Send uniform JSON response
  const responsePayload = {
    success: false,
    statusCode: error.statusCode,
    message: error.message,
    errors: error.errors || [],
    timestamp: new Date().toISOString(),
    ...(env.NODE_ENV === 'development' && { stack: error.stack }),
  };

  res.status(error.statusCode).json(responsePayload);
};
