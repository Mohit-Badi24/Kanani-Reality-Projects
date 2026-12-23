import { ApiError } from './ApiError.js';

export const parsePaginationParams = (query = {}, { defaultLimit = 12, maxLimit = 50 } = {}) => {
  let page = 1;
  let limit = defaultLimit;

  if (query.page !== undefined && query.page !== '') {
    const rawPage = String(query.page).trim();
    if (!/^\d+$/.test(rawPage)) {
      throw new ApiError(400, "Query parameter 'page' must be a positive integer.");
    }
    page = Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new ApiError(400, "Query parameter 'page' must be at least 1.");
    }
  }

  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit).trim();
    if (!/^\d+$/.test(rawLimit)) {
      throw new ApiError(400, `Query parameter 'limit' must be an integer between 1 and ${maxLimit}.`);
    }
    limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxLimit) {
      throw new ApiError(400, `Query parameter 'limit' must be between 1 and ${maxLimit}.`);
    }
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

export const parseOptionalNonNegativeNumber = (value, fieldName, { integer = false } = {}) => {
  if (value === undefined || value === '') return null;
  if (typeof value === 'object') {
    throw new ApiError(400, `Query parameter '${fieldName}' must be a valid number.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || (integer && !Number.isInteger(num))) {
    throw new ApiError(
      400,
      `Query parameter '${fieldName}' must be a valid non-negative ${integer ? 'whole number' : 'number'}.`
    );
  }
  return num;
};
