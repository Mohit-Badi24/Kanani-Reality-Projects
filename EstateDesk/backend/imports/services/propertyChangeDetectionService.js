import { normalizeSourceUrl } from '../utils/normalizeSourceUrl.js';
import { computeSafeMergeAndChanges } from './propertyHistoryService.js';

const normalizeStringForComparison = (val) => {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim().toLowerCase();
};

const canonicalizeMediaUrl = (url) => {
  if (typeof url !== 'string' || !url.trim()) return null;
  const check = normalizeSourceUrl(url);
  return check.valid ? check.canonicalUrl : url.trim();
};

const areStringListsEquivalent = (a = [], b = []) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const normA = [...new Set(a.map(normalizeStringForComparison).filter(Boolean))].sort();
  const normB = [...new Set(b.map(normalizeStringForComparison).filter(Boolean))].sort();
  if (normA.length !== normB.length) return false;
  return normA.every((item, idx) => item === normB[idx]);
};

const areUrlListsEquivalent = (a = [], b = []) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const normA = [...new Set(a.map(canonicalizeMediaUrl).filter(Boolean))];
  const normB = [...new Set(b.map(canonicalizeMediaUrl).filter(Boolean))];
  if (normA.length !== normB.length) return false;
  return normA.every((url, idx) => url === normB[idx]);
};

const areCaptionListsEquivalent = (a = [], b = []) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  const normalizeCaptionList = (list) =>
    list
      .map((item) => ({
        url: canonicalizeMediaUrl(item?.url) || '',
        caption: normalizeStringForComparison(item?.caption || ''),
      }))
      .sort((x, y) => x.url.localeCompare(y.url));
  const left = normalizeCaptionList(a);
  const right = normalizeCaptionList(b);
  return left.every((item, idx) => item.url === right[idx].url && item.caption === right[idx].caption);
};

/**
 * Prepares incoming normalized data so whitespace, casing, and URL tracking params
 * do not trigger noisy duplicate history records while keeping valid changes crisp.
 */
const buildNoiseResistantIncomingPayload = (existingDoc, incomingNormalized) => {
  const existing = existingDoc.normalized?.toObject
    ? existingDoc.normalized.toObject()
    : JSON.parse(JSON.stringify(existingDoc.normalized || {}));
  const incoming = JSON.parse(JSON.stringify(incomingNormalized || {}));

  const preserveIfStringEquivalent = (objExisting, objIncoming, key) => {
    if (!objExisting || !objIncoming) return;
    if (
      typeof objExisting[key] === 'string' &&
      objExisting[key].trim() &&
      typeof objIncoming[key] === 'string' &&
      normalizeStringForComparison(objExisting[key]) === normalizeStringForComparison(objIncoming[key])
    ) {
      objIncoming[key] = objExisting[key];
    }
  };

  preserveIfStringEquivalent(existing, incoming, 'title');
  preserveIfStringEquivalent(existing, incoming, 'description');
  preserveIfStringEquivalent(existing, incoming, 'propertyType');
  preserveIfStringEquivalent(existing, incoming, 'listingType');

  if (existing.location && incoming.location) {
    for (const locKey of ['city', 'locality', 'projectOrSocietyName', 'address']) {
      preserveIfStringEquivalent(existing.location, incoming.location, locKey);
    }
  }

  if (existing.specifications && incoming.specifications) {
    for (const specKey of ['areaUnit', 'furnishingStatus', 'possessionOrAvailability']) {
      preserveIfStringEquivalent(existing.specifications, incoming.specifications, specKey);
    }
    if (areStringListsEquivalent(existing.specifications.amenities, incoming.specifications.amenities)) {
      incoming.specifications.amenities = existing.specifications.amenities;
    }
  }

  if (existing.pricing && incoming.pricing) {
    preserveIfStringEquivalent(existing.pricing, incoming.pricing, 'originalDisplayPrice');
    preserveIfStringEquivalent(existing.pricing, incoming.pricing, 'maintenanceCharges');
  }

  if (existing.media && incoming.media) {
    if (
      existing.media.mainImageUrl &&
      incoming.media.mainImageUrl &&
      canonicalizeMediaUrl(existing.media.mainImageUrl) ===
        canonicalizeMediaUrl(incoming.media.mainImageUrl)
    ) {
      incoming.media.mainImageUrl = existing.media.mainImageUrl;
    }
    if (areUrlListsEquivalent(existing.media.galleryImageUrls, incoming.media.galleryImageUrls)) {
      incoming.media.galleryImageUrls = existing.media.galleryImageUrls;
    }
    if (areUrlListsEquivalent(existing.media.floorPlanImageUrls, incoming.media.floorPlanImageUrls)) {
      incoming.media.floorPlanImageUrls = existing.media.floorPlanImageUrls;
    }
    if (areCaptionListsEquivalent(existing.media.imageCaptions, incoming.media.imageCaptions)) {
      incoming.media.imageCaptions = existing.media.imageCaptions;
    }
  }

  return incoming;
};

/**
 * Compare normalized incoming property observation against existing ImportedProperty.
 * Reuses computeSafeMergeAndChanges while eliminating formatting false positives and
 * calculating price & availability summary flags.
 */
export const detectPropertyChangesAndMerge = ({
  existingDoc,
  incomingNormalized,
  incomingSourceStatus,
}) => {
  const cleanIncoming = buildNoiseResistantIncomingPayload(existingDoc, incomingNormalized);

  const mergeResult = computeSafeMergeAndChanges({
    existingDoc,
    incomingNormalized: cleanIncoming,
    incomingSourceStatus,
  });

  const existingPricing = existingDoc.normalized?.pricing || {};
  const nextPricing = mergeResult.mergedNormalized?.pricing || {};

  // Enrich price_change history entries with structured INR + display context when available
  const enrichedChanges = mergeResult.changes.map((change) => {
    if (change.changeType === 'price_change' && change.fieldPath === 'normalized.pricing.numericPriceInr') {
      return {
        ...change,
        note: `INR price updated (${existingPricing.originalDisplayPrice || existingPricing.numericPriceInr || 'n/a'} -> ${nextPricing.originalDisplayPrice || nextPricing.numericPriceInr || 'n/a'})`,
      };
    }
    return change;
  });

  const hasPriceChange = enrichedChanges.some(
    (c) =>
      c.changeType === 'price_change' &&
      (c.fieldPath === 'normalized.pricing.numericPriceInr' ||
        c.fieldPath === 'normalized.pricing.originalDisplayPrice' ||
        c.fieldPath === 'normalized.pricing.minPriceInr' ||
        c.fieldPath === 'normalized.pricing.maxPriceInr')
  );

  const hasAvailabilityChange = enrichedChanges.some(
    (c) => c.changeType === 'source_status_change' || c.changeType === 'availability_change'
  );

  return {
    mergedNormalized: mergeResult.mergedNormalized,
    changes: enrichedChanges,
    hasMeaningfulChanges: enrichedChanges.length > 0,
    hasPriceChange,
    hasAvailabilityChange,
    nextSourceStatus: incomingSourceStatus || existingDoc.sourceStatus,
  };
};
