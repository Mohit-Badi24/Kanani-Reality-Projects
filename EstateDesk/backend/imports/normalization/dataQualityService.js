/**
 * Transparent, deterministic Data Quality Scoring & Field-Level Provenance engine.
 * Formula total = 100 points across 6 explicit pillars; zero AI/fabricated confidence scores.
 */

export const DATA_QUALITY_WEIGHTS = {
  titleAndDescription: 15, // Title (10) + Description (5)
  location: 15, // City (5) + Locality (6) + Address/PostalCode (4)
  pricing: 20, // Valid unambiguous INR price or PoR (20); range/PoR partial (14)
  specifications: 20, // PropertyType (5) + BHK fit (5) + Normalized Area (6) + Rich specs (4)
  media: 10, // Main image URL (6) + Gallery/FloorPlan/Metadata (4)
  provenanceAndValidity: 20, // Source ID+URL (10) + Clean validity with zero invalid/conflicting penalties (10)
};

/**
 * Evaluate transparent quality score (0-100), separated missing vs invalid vs conflicting fields,
 * and build per-field provenance/confidence diagnostics.
 */
export const evaluateDataQualityAndProvenance = ({
  sourceSlug,
  sourceListingId,
  sourceUrl,
  normalized,
  originalValues = {},
  priceResult,
  areaResult,
  locationResult,
  typeResult,
  specsResult,
  mediaResult,
  extractedAt = new Date(),
} = {}) => {
  const missingFields = [];
  const invalidFields = [
    ...(priceResult?.invalidFields || []),
    ...(areaResult?.invalidFields || []),
    ...(locationResult?.invalidFields || []),
    ...(specsResult?.invalidFields || []),
    ...(mediaResult?.invalidFields || []),
  ];
  const conflictingFields = [
    ...(areaResult?.conflictingFields || []),
    ...(specsResult?.conflictingFields || []),
  ];

  const isPresent = (val) => val !== null && val !== undefined && val !== '' && (!Array.isArray(val) || val.length > 0);

  // Check trackable completeness without penalizing legitimate optional omissions as invalid
  const fieldChecks = [
    { key: 'title', val: normalized?.title },
    { key: 'description', val: normalized?.description },
    { key: 'propertyType', val: normalized?.propertyType },
    { key: 'location.city', val: normalized?.location?.city },
    { key: 'location.locality', val: normalized?.location?.locality },
    { key: 'pricing.numericPriceInr', val: normalized?.pricing?.numericPriceInr ?? normalized?.pricing?.minPriceInr },
    { key: 'specifications.bhk', val: normalized?.specifications?.bhk },
    { key: 'specifications.normalizedAreaSqFt', val: normalized?.specifications?.normalizedAreaSqFt },
    { key: 'media.mainImageUrl', val: normalized?.media?.mainImageUrl },
  ];
  for (const check of fieldChecks) {
    if (!isPresent(check.val)) {
      missingFields.push(check.key);
    }
  }

  // 1. Title & Description (max 15)
  let titleScore = 0;
  if (normalized?.title && normalized.title.length >= 6) titleScore += 10;
  else if (normalized?.title) titleScore += 5;
  if (normalized?.description && normalized.description.length >= 20) titleScore += 5;
  else if (normalized?.description) titleScore += 2;

  // 2. Location (max 15)
  let locationScore = 0;
  if (normalized?.location?.city) locationScore += 5;
  if (normalized?.location?.locality) locationScore += 6;
  if (normalized?.location?.address || normalized?.location?.postalCode) locationScore += 4;

  // 3. Pricing (max 20)
  let priceScore = 0;
  if (priceResult?.numericPriceInr && (priceResult?.invalidFields?.length || 0) === 0) {
    priceScore = priceResult.warnings.length === 0 ? 20 : 16;
  } else if (priceResult?.minPriceInr && priceResult?.maxPriceInr) {
    priceScore = 15;
  } else if (priceResult?.priceOnRequest) {
    priceScore = 12;
  }

  // 4. Specifications (max 20)
  let specScore = 0;
  const isLandOrCommercial =
    normalized?.propertyCategory === 'Land' || normalized?.propertyCategory === 'Commercial';
  if (typeResult?.propertyType) specScore += 5;
  if (normalized?.specifications?.bhk !== null && normalized?.specifications?.bhk !== undefined) {
    specScore += 5;
  } else if (isLandOrCommercial && typeResult?.propertyType) {
    specScore += 5; // Optional BHK for commercial/land categories
  }
  if (normalized?.specifications?.normalizedAreaSqFt) {
    specScore += (areaResult?.conflictingFields?.length || 0) === 0 ? 6 : 2;
  } else if (normalized?.specifications?.areaMin) {
    specScore += 4;
  }
  const richCount = [
    normalized?.specifications?.bathrooms,
    normalized?.specifications?.furnishingStatus,
    normalized?.specifications?.possessionOrAvailability,
    normalized?.specifications?.amenities?.length ? true : null,
  ].filter(Boolean).length;
  specScore += Math.min(4, richCount);

  // 5. Media (max 10)
  let mediaScore = 0;
  if (normalized?.media?.mainImageUrl) mediaScore += 6;
  if ((normalized?.media?.galleryImageUrls?.length || 0) > 1 || (normalized?.media?.floorPlanImageUrls?.length || 0) > 0) {
    mediaScore += 4;
  }

  // 6. Provenance & Validity (max 20)
  let provScore = 0;
  if (sourceUrl) provScore += 6;
  if (sourceListingId) provScore += 4;
  const penaltyCount = invalidFields.length + conflictingFields.length * 2;
  provScore += Math.max(0, 10 - penaltyCount * 3);

  const breakdown = [
    { category: 'Title & Description', earned: titleScore, max: 15 },
    { category: 'Location', earned: locationScore, max: 15 },
    { category: 'Pricing (INR)', earned: priceScore, max: 20 },
    { category: 'Specifications', earned: specScore, max: 20 },
    { category: 'Media References', earned: mediaScore, max: 10 },
    { category: 'Provenance & Validity', earned: provScore, max: 20 },
  ];

  const totalScore = Math.max(
    0,
    Math.min(100, breakdown.reduce((sum, row) => sum + row.earned, 0))
  );

  // Evidence-based field provenance entries (concise, avoids duplicating raw payload blobs)
  const timestamp = extractedAt instanceof Date ? extractedAt : new Date(extractedAt);
  const fieldProvenance = [
    {
      fieldPath: 'title',
      originalValue: originalValues.title ?? normalized?.title ?? null,
      normalizedValue: normalized?.title ?? null,
      sourceSlug,
      extractionMethod: 'sanitized_text',
      extractedAt: timestamp,
      confidence: normalized?.title?.length >= 6 ? 'high' : normalized?.title ? 'medium' : 'unknown',
      validationStatus: normalized?.title ? 'valid' : 'missing',
    },
    {
      fieldPath: 'pricing.numericPriceInr',
      originalValue: originalValues.priceText ?? normalized?.pricing?.originalDisplayPrice ?? null,
      normalizedValue: normalized?.pricing?.numericPriceInr ?? normalized?.pricing?.minPriceInr ?? null,
      sourceSlug,
      extractionMethod: priceResult?.conversionMethod || 'unknown',
      extractedAt: timestamp,
      confidence: priceResult?.confidence || 'unknown',
      validationStatus: (priceResult?.invalidFields?.length || 0) > 0
        ? 'invalid'
        : normalized?.pricing?.numericPriceInr || normalized?.pricing?.minPriceInr
        ? priceResult?.warnings?.length > 0 ? 'warning' : 'valid'
        : 'missing',
    },
    {
      fieldPath: 'location',
      originalValue: locationResult?.originalLocationValues || null,
      normalizedValue: {
        city: normalized?.location?.city || null,
        locality: normalized?.location?.locality || null,
        subLocality: normalized?.location?.subLocality || null,
        postalCode: normalized?.location?.postalCode || null,
      },
      sourceSlug,
      extractionMethod: locationResult?.appliedAliases?.length ? 'alias_standardized' : 'text_normalized',
      extractedAt: timestamp,
      confidence: locationResult?.confidence || 'unknown',
      validationStatus: (locationResult?.invalidFields?.length || 0) > 0
        ? 'warning'
        : normalized?.location?.city
        ? 'valid'
        : 'missing',
    },
    {
      fieldPath: 'specifications.area',
      originalValue: {
        value: originalValues.areaValueRaw ?? normalized?.specifications?.areaValue ?? null,
        unit: originalValues.areaUnitRaw ?? normalized?.specifications?.areaUnit ?? null,
      },
      normalizedValue: normalized?.specifications?.normalizedAreaSqFt ?? null,
      sourceSlug,
      extractionMethod: areaResult?.conversionNote ? 'unit_converted' : 'direct_sq_ft',
      extractedAt: timestamp,
      confidence: areaResult?.confidence || 'unknown',
      validationStatus: (areaResult?.conflictingFields?.length || 0) > 0 || (areaResult?.invalidFields?.length || 0) > 0
        ? 'invalid'
        : normalized?.specifications?.normalizedAreaSqFt
        ? 'valid'
        : 'missing',
    },
    {
      fieldPath: 'specifications.bhk_and_type',
      originalValue: {
        bhkRaw: originalValues.bhkRaw ?? normalized?.specifications?.bhk ?? null,
        propertyTypeRaw: originalValues.propertyTypeRaw ?? normalized?.propertyType ?? null,
      },
      normalizedValue: {
        bhk: normalized?.specifications?.bhk ?? null,
        propertyType: normalized?.propertyType ?? null,
        propertyCategory: normalized?.propertyCategory ?? null,
      },
      sourceSlug,
      extractionMethod: specsResult?.bhkMethod || 'direct',
      extractedAt: timestamp,
      confidence: typeResult?.confidence === 'unknown' ? 'unknown' : specsResult?.bhkConfidence || typeResult?.confidence || 'unknown',
      validationStatus: (specsResult?.invalidFields?.length || 0) > 0 || (specsResult?.conflictingFields?.length || 0) > 0
        ? 'warning'
        : typeResult?.propertyType
        ? 'valid'
        : 'missing',
    },
    {
      fieldPath: 'media',
      originalValue: originalValues.mainImageUrl ?? normalized?.media?.mainImageUrl ?? null,
      normalizedValue: {
        mainImageUrl: normalized?.media?.mainImageUrl ?? null,
        galleryCount: normalized?.media?.galleryImageUrls?.length || 0,
        floorPlanCount: normalized?.media?.floorPlanImageUrls?.length || 0,
        verificationStatus: normalized?.media?.verificationStatus || 'missing',
      },
      sourceSlug,
      extractionMethod: 'url_syntax_and_ssrf_validated',
      extractedAt: timestamp,
      confidence: mediaResult?.confidence || 'unknown',
      validationStatus: (mediaResult?.invalidFields?.length || 0) > 0
        ? 'warning'
        : normalized?.media?.mainImageUrl
        ? 'valid'
        : 'missing',
    },
  ];

  // Determine routing readiness (never auto-approves or auto-publishes!)
  const hasCriticalConflictOrInvalid = conflictingFields.length > 0 || (priceResult?.invalidFields?.length || 0) > 0;
  const routingState = hasCriticalConflictOrInvalid
    ? 'needs_verification'
    : missingFields.length > 4 || totalScore < 45
    ? 'incomplete_review'
    : 'ready_for_admin_review';

  return {
    score: totalScore,
    missingFields: [...new Set(missingFields)],
    invalidFields: [...new Set(invalidFields)],
    conflictingFields: [...new Set(conflictingFields)],
    breakdown,
    routingState,
    fieldProvenance,
    normalizationDetails: {
      priceNote: priceResult?.priceParseNote || null,
      areaConversionNote: areaResult?.conversionNote || null,
      locationAliasesApplied: locationResult?.appliedAliases || [],
      bhkExtractionMethod: specsResult?.bhkMethod || null,
      mediaVerificationStatus: normalized?.media?.verificationStatus || 'missing',
    },
  };
};
