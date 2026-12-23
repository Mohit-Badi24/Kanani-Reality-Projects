const TRACKED_FIELDS = [
  { key: 'title', get: (r) => r.title },
  { key: 'description', get: (r) => r.description },
  { key: 'listingType', get: (r) => r.listingType },
  { key: 'propertyType', get: (r) => r.propertyType },
  { key: 'city', get: (r) => r.location?.city },
  { key: 'locality', get: (r) => r.location?.locality },
  { key: 'projectOrSocietyName', get: (r) => r.location?.projectOrSocietyName },
  { key: 'address', get: (r) => r.location?.address },
  { key: 'pincode', get: (r) => r.location?.pincode },
  { key: 'bhk', get: (r) => r.specifications?.bhk },
  { key: 'bathrooms', get: (r) => r.specifications?.bathrooms },
  { key: 'balconies', get: (r) => r.specifications?.balconies },
  { key: 'areaValue', get: (r) => r.specifications?.areaValue ?? r.specifications?.areaMin },
  { key: 'furnishingStatus', get: (r) => r.specifications?.furnishingStatus },
  { key: 'possessionOrAvailability', get: (r) => r.specifications?.possessionOrAvailability },
  { key: 'amenities', get: (r) => (r.specifications?.amenities?.length ? r.specifications.amenities : null) },
  { key: 'originalDisplayPrice', get: (r) => r.pricing?.originalDisplayPrice },
  { key: 'numericPriceInr', get: (r) => r.pricing?.numericPriceInr ?? r.pricing?.minPriceInr },
  { key: 'maintenanceCharges', get: (r) => r.pricing?.maintenanceCharges },
  { key: 'mainImageUrl', get: (r) => r.media?.mainImageUrl },
  { key: 'galleryImageUrls', get: (r) => (r.media?.galleryImageUrls?.length ? r.media.galleryImageUrls : null) },
  { key: 'floorPlanImageUrls', get: (r) => (r.media?.floorPlanImageUrls?.length ? r.media.floorPlanImageUrls : null) },
];

const isPresent = (val) => val !== null && val !== undefined && val !== '';

export const validateNormalizedRecord = (record) => {
  const missingFields = [];
  const warnings = [];
  const suspiciousFields = [];

  for (const field of TRACKED_FIELDS) {
    if (!isPresent(field.get(record))) {
      missingFields.push(field.key);
    }
  }

  if (!record.title || record.title.length < 3) {
    warnings.push('Missing or too short property title');
  }
  if (!record.source?.originalListingUrl) {
    warnings.push('Missing original listing URL');
  }

  // Price sanity checks
  const price = record.pricing?.numericPriceInr;
  if (record.pricing?.priceOnRequest) {
    warnings.push('Price on Request — numericPriceInr is null');
  } else if (price === null && record.pricing?.minPriceInr === null) {
    warnings.push('Numeric INR price could not be parsed unambiguously');
  } else if (price !== null) {
    if (record.listingType === 'resale' && price < 300000) {
      suspiciousFields.push(`Unusually low sale price: ₹${price}`);
      warnings.push(`Suspiciously low resale price (₹${price})`);
    } else if (price > 2000000000) {
      suspiciousFields.push(`Unusually high price: ₹${price}`);
      warnings.push(`Suspiciously high price (₹${price})`);
    }
  }

  if (record.pricing?.priceParseNote && /differs|ambiguous|unable/i.test(record.pricing.priceParseNote)) {
    warnings.push(record.pricing.priceParseNote);
  }

  // Maintenance placeholder anomaly check (e.g., "₹0" or "₹1/ Monthly" seen on some owner listings)
  if (
    record.pricing?.maintenanceCharges &&
    /^₹\s*[01](?:\s*\/|\s*$)/i.test(record.pricing.maintenanceCharges)
  ) {
    suspiciousFields.push(`Placeholder maintenance charge: "${record.pricing.maintenanceCharges}"`);
    warnings.push(`Placeholder maintenance charge detected (${record.pricing.maintenanceCharges})`);
  }

  // Area sanity checks
  const sqFt = record.specifications?.normalizedAreaSqFt;
  if (sqFt === null && record.specifications?.areaMin === null) {
    warnings.push('Area size unavailable or non-numeric');
  } else if (sqFt !== null && (sqFt < 100 || sqFt > 100000)) {
    suspiciousFields.push(`Area outside typical range: ${sqFt} sq ft`);
    warnings.push(`Suspicious interior area (${sqFt} sq ft)`);
  }

  // Media checks
  if (!record.media?.mainImageUrl) {
    warnings.push('Missing main property image URL');
  }

  const totalTracked = TRACKED_FIELDS.length;
  const presentCount = totalTracked - missingFields.length;
  const completenessScore = Math.round((presentCount / totalTracked) * 100);

  let status = 'valid';
  if (!record.title || !record.source?.originalListingUrl || (!price && !record.pricing?.priceOnRequest && !record.pricing?.minPriceInr)) {
    status = 'incomplete';
  } else if (suspiciousFields.length > 0 || warnings.length > 0) {
    status = 'partial_or_flagged';
  }

  return {
    status,
    completenessScore,
    presentFieldCount: presentCount,
    totalTrackedFields: totalTracked,
    missingFields,
    suspiciousFields,
    warnings,
    readyForEstateDeskMapping: Boolean(
      record.estateDeskDraftMapping?.title &&
        record.estateDeskDraftMapping?.description &&
        Number.isFinite(record.estateDeskDraftMapping?.price) &&
        record.estateDeskDraftMapping?.location &&
        Number.isInteger(record.estateDeskDraftMapping?.bedrooms) &&
        Number.isFinite(record.estateDeskDraftMapping?.bathrooms) &&
        Number.isFinite(record.estateDeskDraftMapping?.areaSqFt) &&
        record.estateDeskDraftMapping?.imageUrl
    ),
  };
};

export const deduplicateRecords = (records) => {
  const unique = [];
  const seenUrls = new Set();
  const seenIds = new Set();
  const duplicates = [];

  for (const record of records) {
    if (!record) continue;
    const url = record.source?.originalListingUrl || '';
    const id = record.source?.sourceListingId || '';

    const dupUrl = Boolean(url && seenUrls.has(url));
    const dupId = Boolean(id && seenIds.has(id));

    if (dupUrl || dupId) {
      duplicates.push({
        sourceUrl: url,
        sourceListingId: id,
        reason: dupUrl && dupId ? 'duplicate_url_and_id' : dupUrl ? 'duplicate_url' : 'duplicate_id',
      });
      continue;
    }

    if (url) seenUrls.add(url);
    if (id) seenIds.add(id);
    unique.push(record);
  }

  return {
    uniqueRecords: unique,
    duplicateCount: duplicates.length,
    duplicates,
  };
};

export const computeFieldCompletenessSummary = (validatedRecords) => {
  const summary = {};
  const total = validatedRecords.length || 1;

  for (const field of TRACKED_FIELDS) {
    let count = 0;
    for (const item of validatedRecords) {
      if (isPresent(field.get(item.record))) count += 1;
    }
    summary[field.key] = {
      populated: count,
      total: validatedRecords.length,
      percentage: Math.round((count / total) * 100),
    };
  }

  return summary;
};
