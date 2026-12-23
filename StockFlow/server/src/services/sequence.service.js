import { Counter } from '../models/Counter.js';

/**
 * Returns current Indian Financial Year representation (e.g., '26-27' for FY 2026-2027)
 * Indian FY starts April 1st and ends March 31st.
 */
export const getFinancialYear = (date = new Date()) => {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 0 = Jan, 3 = Apr

  let startYear;
  let endYear;

  if (month >= 3) {
    // April or later
    startYear = year % 100;
    endYear = (year + 1) % 100;
  } else {
    // Jan - Mar belongs to previous FY
    startYear = (year - 1) % 100;
    endYear = year % 100;
  }

  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(startYear)}-${pad(endYear)}`;
};

/**
 * Atomically generates the next sequence number for a document type
 *
 * @param {string} businessId - Business tenant ID
 * @param {string} entity - e.g. 'INV', 'CN', 'PAY', 'GRN'
 * @param {mongoose.ClientSession} session - Optional MongoDB session
 * @returns {Promise<string>} e.g. "INV/26-27/0001"
 */
export const getNextSequenceNumber = async (businessId, entity, session = null) => {
  const fy = getFinancialYear();
  const counterKey = `${entity.toLowerCase()}_FY${fy}`;

  const counter = await Counter.findOneAndUpdate(
    { businessId, name: counterKey },
    { $inc: { seq: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  );

  const formattedSeq = String(counter.seq).padStart(4, '0');
  return `${entity}/${fy}/${formattedSeq}`;
};
