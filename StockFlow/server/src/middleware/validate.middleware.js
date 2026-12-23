import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

/**
 * Higher-order middleware to validate incoming request data using Zod schemas.
 * Validates req.body, req.query, and req.params simultaneously.
 *
 * @param {import('zod').ZodSchema} schema - Zod object schema
 */
export const validate = (schema) => (req, res, next) => {
  try {
    const parsed = schema.parse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    // Replace request data with parsed/sanitized versions
    if (parsed.body) req.body = parsed.body;
    if (parsed.query) req.query = parsed.query;
    if (parsed.params) req.params = parsed.params;

    next();
  } catch (error) {
    if (error instanceof ZodError) {
      const formattedErrors = error.issues.map((issue) => ({
        field: issue.path.join('.').replace(/^(body|query|params)\./, ''),
        location: issue.path[0],
        message: issue.message,
      }));

      next(new ApiError(422, 'Request validation failed', formattedErrors));
    } else {
      next(error);
    }
  }
};
