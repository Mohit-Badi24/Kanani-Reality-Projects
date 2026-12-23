/**
 * Wraps asynchronous route handlers to eliminate repetitive try-catch blocks
 * and forward caught exceptions to Express's next() error middleware.
 */
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
