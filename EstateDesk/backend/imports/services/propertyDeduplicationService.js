import ImportedProperty from '../../models/ImportedProperty.js';

const tokenizeForSimilarity = (text) => {
  if (typeof text !== 'string') return [];
  return [...new Set((text.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(Boolean))];
};

export const deduplicateBatchRecords = (preparedRecords = []) => {
  const uniqueBatch = [];
  const duplicatesInBatch = [];

  const seenRecordKeys = new Set();
  const seenUrls = new Set();
  const seenListingIds = new Set();

  for (const item of preparedRecords) {
    const key = item.sourceRecordKey;
    const urlKey = `${item.sourceSlug}:${item.sourceUrl}`;
    const idKey = item.sourceListingId ? `${item.sourceSlug}:${item.sourceListingId}` : null;

    if (
      seenRecordKeys.has(key) ||
      seenUrls.has(urlKey) ||
      (idKey && seenListingIds.has(idKey))
    ) {
      duplicatesInBatch.push({
        sourceRecordKey: key,
        sourceUrl: item.sourceUrl,
        sourceListingId: item.sourceListingId,
        reason: seenRecordKeys.has(key)
          ? 'duplicate_source_record_key_in_batch'
          : seenUrls.has(urlKey)
          ? 'duplicate_canonical_url_in_batch'
          : 'duplicate_source_listing_id_in_batch',
      });
      continue;
    }

    seenRecordKeys.add(key);
    seenUrls.add(urlKey);
    if (idKey) seenListingIds.add(idKey);
    uniqueBatch.push(item);
  }

  return {
    uniqueBatch,
    duplicatesInBatch,
  };
};

export const findExistingImportedProperty = async (prepared) => {
  const orConditions = [
    { sourceRecordKey: prepared.sourceRecordKey },
    { sourceSlug: prepared.sourceSlug, sourceUrl: prepared.sourceUrl },
  ];

  if (prepared.sourceListingId) {
    orConditions.push({
      sourceSlug: prepared.sourceSlug,
      sourceListingId: prepared.sourceListingId,
    });
  }

  return ImportedProperty.findOne({ $or: orConditions });
};

/**
 * Flags possible cross-source duplicates (different sourceSlug, matching city + locality,
 * compatible BHK/area/price bands, and title/project tokens) for manual admin review.
 * Never auto-merges records and avoids false positives when only city + price match.
 */
export const detectCrossSourceMatches = async (prepared) => {
  const city = prepared.normalized?.location?.city;
  const locality = prepared.normalized?.location?.locality;
  const bhk = prepared.normalized?.specifications?.bhk;
  const incomingPrice = prepared.normalized?.pricing?.numericPriceInr ?? prepared.normalized?.pricing?.minPriceInr;
  const incomingArea = prepared.normalized?.specifications?.normalizedAreaSqFt;

  if (!city || !locality) return [];

  const query = {
    sourceSlug: { $ne: prepared.sourceSlug },
    'normalized.location.city': new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    'normalized.location.locality': new RegExp(`^${locality.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  };
  if (Number.isFinite(bhk)) {
    query['normalized.specifications.bhk'] = bhk;
  }

  const candidates = await ImportedProperty.find(query)
    .select(
      'sourceName sourceRecordKey normalized.title normalized.location.projectOrSocietyName normalized.location.subLocality normalized.pricing.numericPriceInr normalized.specifications.normalizedAreaSqFt'
    )
    .limit(20)
    .lean();

  if (candidates.length === 0) return [];

  const incomingTokens = new Set(
    tokenizeForSimilarity(
      `${prepared.normalized.title || ''} ${prepared.normalized.location.projectOrSocietyName || ''}`
    )
  );

  const withinTolerance = (a, b, maxRatio = 0.25) => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return true;
    const diffRatio = Math.abs(a - b) / Math.max(a, b);
    return diffRatio <= maxRatio;
  };

  const matches = [];
  for (const candidate of candidates) {
    const candidateTokens = tokenizeForSimilarity(
      `${candidate.normalized?.title || ''} ${candidate.normalized?.location?.projectOrSocietyName || ''}`
    );
    const shared = candidateTokens.filter((t) => incomingTokens.has(t));
    if (shared.length < 2) {
      continue; // Strict guard: never flag false positives from city + price alone
    }

    const candPrice = candidate.normalized?.pricing?.numericPriceInr;
    const candArea = candidate.normalized?.specifications?.normalizedAreaSqFt;

    if (!withinTolerance(incomingPrice, candPrice, 0.25)) continue;
    if (!withinTolerance(incomingArea, candArea, 0.25)) continue;

    matches.push({
      matchedRecordId: candidate._id,
      matchedSourceName: candidate.sourceName,
      matchedSourceRecordKey: candidate.sourceRecordKey,
      reason: `Multi-signal match: city (${city}), locality (${locality}), compatible price/area, shared tokens (${shared.join(', ')})`,
      flaggedAt: new Date(),
    });
  }

  return matches;
};
