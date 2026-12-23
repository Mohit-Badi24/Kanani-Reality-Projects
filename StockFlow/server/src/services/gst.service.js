import { multiplyQuantityByPrice } from '../utils/money.js';

/**
 * Evaluates contextual Place of Supply (POS) and computes GST line items
 */
export const calculateLineGST = ({
  unitPricePaise,
  quantity,
  discountPaise = 0,
  gstRate = 0,
  isTaxInclusive = false,
  businessRegistrationType = 'REGULAR_GST',
  businessStateCode,
  placeOfSupplyStateCode,
}) => {
  // 1. Non-GST Registration Handling (Unregistered or Composition Scheme)
  if (businessRegistrationType === 'UNREGISTERED' || businessRegistrationType === 'COMPOSITION_GST') {
    const grossPaise = multiplyQuantityByPrice(quantity, unitPricePaise);
    const taxableValuePaise = Math.max(0, grossPaise - discountPaise);

    return {
      taxableValuePaise,
      gstRate: 0,
      cgstRate: 0,
      cgstAmountPaise: 0,
      sgstRate: 0,
      sgstAmountPaise: 0,
      igstRate: 0,
      igstAmountPaise: 0,
      totalTaxPaise: 0,
      lineTotalPaise: taxableValuePaise,
      isInterState: false,
    };
  }

  // 2. Determine Intra-State vs Inter-State Supply based on Place of Supply (POS)
  const isInterState = String(businessStateCode).trim() !== String(placeOfSupplyStateCode).trim();

  let taxableValuePaise = 0;
  let totalTaxPaise = 0;

  if (isTaxInclusive) {
    // Model B: Tax-Inclusive (Reverse calculation from final customer price)
    const grossInwardPaise = Math.max(0, multiplyQuantityByPrice(quantity, unitPricePaise) - discountPaise);
    const divisor = 10000 + Math.round(gstRate * 100);
    taxableValuePaise = Math.round((grossInwardPaise * 10000) / divisor);
    totalTaxPaise = grossInwardPaise - taxableValuePaise;
  } else {
    // Model A: Tax-Exclusive (GST added on top of base selling price)
    const grossBasePaise = multiplyQuantityByPrice(quantity, unitPricePaise);
    taxableValuePaise = Math.max(0, grossBasePaise - discountPaise);
    totalTaxPaise = Math.round((taxableValuePaise * gstRate) / 100);
  }

  // 3. Tax Distribution
  let cgstRate = 0;
  let cgstAmountPaise = 0;
  let sgstRate = 0;
  let sgstAmountPaise = 0;
  let igstRate = 0;
  let igstAmountPaise = 0;

  if (isInterState) {
    igstRate = gstRate;
    igstAmountPaise = totalTaxPaise;
  } else {
    cgstRate = gstRate / 2;
    sgstRate = gstRate / 2;
    cgstAmountPaise = Math.round(totalTaxPaise / 2);
    sgstAmountPaise = totalTaxPaise - cgstAmountPaise; // Exact integer remainder
  }

  const lineTotalPaise = taxableValuePaise + totalTaxPaise;

  return {
    taxableValuePaise,
    gstRate,
    cgstRate,
    cgstAmountPaise,
    sgstRate,
    sgstAmountPaise,
    igstRate,
    igstAmountPaise,
    totalTaxPaise,
    lineTotalPaise,
    isInterState,
  };
};
