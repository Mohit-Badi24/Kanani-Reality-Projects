/**
 * Escapes regex special characters in user search inputs.
 * Bounding length to 100 characters prevents ReDoS and high memory consumption.
 *
 * @param {string} input - Raw user search string
 * @param {number} [maxLength=100] - Maximum allowed length
 * @returns {string} Sanitized and escaped regex pattern
 */
export const escapeRegex = (input, maxLength = 100) => {
  if (!input || typeof input !== 'string') return '';
  const bounded = input.trim().slice(0, maxLength);
  return bounded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
