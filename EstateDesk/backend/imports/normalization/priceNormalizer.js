const UNIT_MULTIPLIERS = {
  cr: 10000000,
  crore: 10000000,
  crores: 10000000,
  lac: 100000,
  lacs: 100000,
  lakh: 100000,
  lakhs: 100000,
  k: 1000,
  thousand: 1000,
};

const MAX_REASONABLE_INR = 20000000000; // ₹2,000 Crore ceiling sanity bound
const MIN_REASONABLE_SALE_INR = 100000; // ₹1 Lakh minimum sanity floor for resale/property sale
const MIN_REASONABLE_RENT_INR = 1000;
const MAX_REASONABLE_RENT_INR = 50000000;

const cleanText = (value) => {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/\s+/g, ' ').trim();
  return cleaned || null;
};

/**
 * Parse a single Indian monetary token such as "₹85 Lakh", "Rs. 75,00,000", "1.25 Cr", "85 Lac".
 * Strictly differentiates Lakh (1e5) from Crore (1e7) and rejects malformed/ambiguous expressions.
 */
export const parseIndianCurrencyToken = (rawToken) => {
  if (typeof rawToken === 'number') {
    if (!Number.isFinite(rawToken) || rawToken <= 0 || rawToken > MAX_REASONABLE_INR) return null;
    return Math.round(rawToken);
  }
  if (typeof rawToken !== 'string' || !rawToken.trim()) return null;

  let cleaned = rawToken
    .replace(/(?:rs\.?|inr|₹|price\s*:?|rent\s*:?|deposit\s*:?)/gi, ' ')
    .replace(/\/\s*(?:month|mo|pm|year|yr|sq\s*ft|sqft)\b/gi, ' ')
    .replace(/,/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Reject expressions with conflicting multiple units or algebraic garbage
  const unitMatches = cleaned.match(/\b(cr|crore|crores|lac|lacs|lakh|lakhs|k|thousand)\b/gi);
  if (unitMatches && unitMatches.length > 1) {
    return null;
  }

  const match = /^(-?\d+(?:\.\d+)?)\s*(cr|crore|crores|lac|lacs|lakh|lakhs|k|thousand)?$/i.exec(
    cleaned
  );
  if (!match) return null;

  const numeric = Number(match[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;

  const unit = match[2]?.toLowerCase();
  const multiplier = unit ? UNIT_MULTIPLIERS[unit] : 1;
  if (!multiplier) return null;

  const result = Math.round(numeric * multiplier);
  if (!Number.isFinite(result) || result <= 0 || result > MAX_REASONABLE_INR) {
    return null;
  }

  return result;
};

/**
 * Normalize pricing across sale, rent, deposit, maintenance, ranges, PoR, and negotiable flags.
 * Never converts missing or ambiguous prices to 0.
 */
export const normalizePropertyPricing = ({
  originalDisplayPrice = null,
  numericPriceInr = null,
  minPriceInr = null,
  maxPriceInr = null,
  rentAmountRaw = null,
  securityDepositRaw = null,
  maintenanceRaw = null,
  jsonLdPrice = null,
  listingType = 'other',
  normalizedAreaSqFt = null,
  negotiableRaw = null,
} = {}) => {
  const warnings = [];
  const invalidFields = [];
  const display = cleanText(originalDisplayPrice);
  const maintenanceCharges = cleanText(maintenanceRaw);

  const combinedHint = `${display || ''} ${cleanText(negotiableRaw) || ''}`.toLowerCase();
  const negotiable =
    negotiableRaw === true ||
    /\bnegotiable\b|\bono\b/.test(combinedHint);
  const isRentContext =
    listingType === 'rental' ||
    /\brent\b|\/\s*(?:mo|month|pm)\b|\bper\s*month\b|\blease\b/i.test(display || '');

  const isPriceOnRequest =
    Boolean(display) &&
    /\b(price\s+on\s+request|on\s+request|call\s+for\s+price|poa|request\s+price)\b/i.test(display);

  // Explicit numeric rejection for negative or zero passed directly
  if (numericPriceInr !== null && numericPriceInr !== undefined && numericPriceInr !== '') {
    const numCheck = Number(numericPriceInr);
    if (!Number.isFinite(numCheck) || numCheck <= 0 || numCheck > MAX_REASONABLE_INR) {
      invalidFields.push('pricing.numericPriceInr');
      warnings.push('Rejected invalid, zero, negative, or out-of-range numericPriceInr.');
    }
  }

  let resolvedNumericInr =
    Number.isFinite(Number(numericPriceInr)) &&
    Number(numericPriceInr) > 0 &&
    Number(numericPriceInr) <= MAX_REASONABLE_INR
      ? Math.round(Number(numericPriceInr))
      : null;

  let resolvedMinInr =
    Number.isFinite(Number(minPriceInr)) &&
    Number(minPriceInr) > 0 &&
    Number(minPriceInr) <= MAX_REASONABLE_INR
      ? Math.round(Number(minPriceInr))
      : null;

  let resolvedMaxInr =
    Number.isFinite(Number(maxPriceInr)) &&
    Number(maxPriceInr) > 0 &&
    Number(maxPriceInr) <= MAX_REASONABLE_INR
      ? Math.round(Number(maxPriceInr))
      : null;

  let priceParseNote = null;
  let conversionMethod = 'direct_numeric';

  if (isPriceOnRequest) {
    resolvedNumericInr = null;
    resolvedMinInr = null;
    resolvedMaxInr = null;
    conversionMethod = 'price_on_request';
    priceParseNote = 'Listing specifies Price on Request; numeric INR intentionally null.';
    warnings.push('Price on Request — numericPriceInr left null');
  } else if (display && resolvedNumericInr === null && resolvedMinInr === null) {
    // Strip trailing labels like "Negotiable", "Fixed", "(All Inclusive)" before currency token split
    const stripped = display
      .replace(/\(.*?\)/g, ' ')
      .replace(/\b(?:negotiable|approx\.?|onwards|fixed|starting\s+from)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const rangeParts = stripped.split(/\s*(?:-|to)\s*/i).map((p) => p.trim()).filter(Boolean);
    if (rangeParts.length === 2) {
      const low = parseIndianCurrencyToken(rangeParts[0]);
      const high = parseIndianCurrencyToken(rangeParts[1]);
      if (low !== null && high !== null && high >= low) {
        resolvedMinInr = low;
        resolvedMaxInr = high;
        conversionMethod = 'parsed_indian_range';
        priceParseNote = `Parsed INR range cleanly: ₹${low.toLocaleString('en-IN')} - ₹${high.toLocaleString('en-IN')}`;
      } else {
        conversionMethod = 'unparseable_range';
        invalidFields.push('pricing.originalDisplayPrice');
        warnings.push(`Ambiguous or invalid price range text: "${display}"`);
      }
    } else if (stripped) {
      const single = parseIndianCurrencyToken(stripped);
      if (single !== null) {
        resolvedNumericInr = single;
        resolvedMinInr = single;
        resolvedMaxInr = single;
        conversionMethod = 'parsed_indian_text';
        priceParseNote = `Normalized "${display}" to ₹${single.toLocaleString('en-IN')}`;
      } else if (!/^\s*negotiable\s*$/i.test(display)) {
        conversionMethod = 'unparseable_text';
        warnings.push(`Unable to parse displayed price text into INR: "${display}"`);
      } else {
        conversionMethod = 'negotiable_only';
        warnings.push('Listing marked Negotiable without a numeric asking figure.');
      }
    }
  }

  // Optional JSON-LD cross-check
  const ldNum = Number(jsonLdPrice);
  if (!isPriceOnRequest && Number.isFinite(ldNum) && ldNum > 0 && ldNum <= MAX_REASONABLE_INR) {
    const roundedLd = Math.round(ldNum);
    if (resolvedNumericInr === null && resolvedMinInr === null) {
      resolvedNumericInr = roundedLd;
      resolvedMinInr = roundedLd;
      resolvedMaxInr = roundedLd;
      conversionMethod = 'json_ld_fallback';
      priceParseNote = 'Populated numericPriceInr from structured JSON-LD offer.';
    } else if (resolvedNumericInr !== null && Math.abs(resolvedNumericInr - roundedLd) > 10000) {
      warnings.push(
        `Text price (₹${resolvedNumericInr.toLocaleString('en-IN')}) differs from JSON-LD offer (₹${roundedLd.toLocaleString('en-IN')}).`
      );
    }
  }

  // Rental vs Sale classification & sanity thresholds
  let rentAmountInr = parseIndianCurrencyToken(rentAmountRaw);
  if (isRentContext && resolvedNumericInr !== null && rentAmountInr === null) {
    rentAmountInr = resolvedNumericInr;
  }

  if (resolvedNumericInr !== null) {
    if (isRentContext) {
      if (resolvedNumericInr < MIN_REASONABLE_RENT_INR || resolvedNumericInr > MAX_REASONABLE_RENT_INR) {
        warnings.push(`Unusual monthly rental amount (₹${resolvedNumericInr.toLocaleString('en-IN')}).`);
      }
    } else if (
      (listingType === 'resale' || listingType === 'new_project') &&
      resolvedNumericInr < MIN_REASONABLE_SALE_INR
    ) {
      warnings.push(
        `Suspiciously low property sale price (₹${resolvedNumericInr.toLocaleString('en-IN')}); verify whether price is per sq ft or monthly rent.`
      );
    }
  }

  const securityDepositInr = parseIndianCurrencyToken(securityDepositRaw);

  if (maintenanceCharges && /^₹?\s*[01](?:\s*\/|\s*$)/i.test(maintenanceCharges)) {
    warnings.push(`Placeholder maintenance charge detected (${maintenanceCharges}).`);
  }

  let pricePerSqFt = null;
  if (
    !isRentContext &&
    resolvedNumericInr !== null &&
    Number.isFinite(Number(normalizedAreaSqFt)) &&
    Number(normalizedAreaSqFt) >= 50
  ) {
    pricePerSqFt = Math.round(resolvedNumericInr / Number(normalizedAreaSqFt));
  }

  let confidence = 'unknown';
  if (invalidFields.length > 0) {
    confidence = 'low';
  } else if (resolvedNumericInr !== null && warnings.length === 0) {
    confidence = conversionMethod === 'direct_numeric' || conversionMethod === 'parsed_indian_text' ? 'high' : 'medium';
  } else if (resolvedMinInr !== null || isPriceOnRequest) {
    confidence = 'medium';
  }

  return {
    originalDisplayPrice: display,
    numericPriceInr: resolvedNumericInr,
    minPriceInr: resolvedMinInr,
    maxPriceInr: resolvedMaxInr,
    priceOnRequest: isPriceOnRequest,
    maintenanceCharges,
    rentAmountInr,
    securityDepositInr,
    pricePerSqFt,
    negotiable,
    transactionKind: isRentContext ? 'rent' : 'sale',
    priceParseNote,
    conversionMethod,
    confidence,
    warnings,
    invalidFields,
  };
};
