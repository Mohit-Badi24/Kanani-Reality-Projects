/**
 * Money and Fixed-Scale Metric Precision Utilities
 * All financial values are represented in non-negative integer paise (1 INR = 100 paise).
 * All physical quantities support up to 3 decimal places (milli-units: g, ml, mm, 1/1000 pcs).
 */

/**
 * Multiplies a decimal quantity by an integer price in paise without floating-point drift.
 * Uses BigInt scaling (milli-units * paise) with exact half-up rounding.
 *
 * @param {number} quantity - Quantity with up to 3 decimal places (e.g., 1.455 kg)
 * @param {number} pricePaise - Integer unit price in paise (e.g., 25000 paise = ₹250.00)
 * @returns {number} Integer gross line amount in paise
 */
export const multiplyQuantityByPrice = (quantity, pricePaise) => {
  if (quantity < 0 || pricePaise < 0) {
    throw new Error('Quantity and price must be non-negative');
  }

  // Scale quantity to integer milli-units (e.g., 1.455 -> 1455)
  const qMilli = BigInt(Math.round(quantity * 1000));
  const pPaise = BigInt(Math.round(pricePaise));

  // Integer division with 500n added to implement exact half-up rounding
  const grossPaise = (qMilli * pPaise + 500n) / 1000n;
  return Number(grossPaise);
};

/**
 * Calculates document-level whole rupee round-off adjustment.
 *
 * @param {number} totalPaise - Sum of taxable value and total tax in paise
 * @returns {{ roundOffPaise: number, grandTotalPaise: number }}
 */
export const calculateRoundOff = (totalPaise) => {
  const remainder = totalPaise % 100;
  let roundOffPaise = 0;

  if (remainder >= 50) {
    roundOffPaise = 100 - remainder; // Add remainder up to next Rupee
  } else if (remainder > 0) {
    roundOffPaise = -remainder; // Deduct remainder down to current Rupee
  }

  const grandTotalPaise = totalPaise + roundOffPaise;
  return { roundOffPaise, grandTotalPaise };
};
