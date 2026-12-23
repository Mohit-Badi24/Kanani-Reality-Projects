import PropertyHistory from '../../models/PropertyHistory.js';

const TRACKED_NORMALIZED_PATHS = [
  { path: 'title', changeType: 'title_change' },
  { path: 'description', changeType: 'specification_change' },
  { path: 'listingType', changeType: 'listing_type_change' },
  { path: 'propertyType', changeType: 'specification_change' },
  { path: 'location.country', changeType: 'location_change' },
  { path: 'location.state', changeType: 'location_change' },
  { path: 'location.city', changeType: 'location_change' },
  { path: 'location.locality', changeType: 'location_change' },
  { path: 'location.subLocality', changeType: 'location_change' },
  { path: 'location.projectOrSocietyName', changeType: 'location_change' },
  { path: 'location.address', changeType: 'location_change' },
  { path: 'location.pincode', changeType: 'location_change' },
  { path: 'location.postalCode', changeType: 'location_change' },
  { path: 'specifications.bhk', changeType: 'specification_change' },
  { path: 'specifications.bathrooms', changeType: 'specification_change' },
  { path: 'specifications.balconies', changeType: 'specification_change' },
  { path: 'specifications.parking', changeType: 'specification_change' },
  { path: 'specifications.builtUpArea', changeType: 'area_change' },
  { path: 'specifications.carpetArea', changeType: 'area_change' },
  { path: 'specifications.superBuiltUpArea', changeType: 'area_change' },
  { path: 'specifications.plotArea', changeType: 'area_change' },
  { path: 'specifications.areaValue', changeType: 'area_change' },
  { path: 'specifications.areaUnit', changeType: 'area_change' },
  { path: 'specifications.normalizedAreaSqFt', changeType: 'area_change' },
  { path: 'specifications.floorNumber', changeType: 'specification_change' },
  { path: 'specifications.totalFloors', changeType: 'specification_change' },
  { path: 'specifications.facing', changeType: 'specification_change' },
  { path: 'specifications.ageOfProperty', changeType: 'specification_change' },
  { path: 'specifications.furnishingStatus', changeType: 'specification_change' },
  { path: 'specifications.possessionOrAvailability', changeType: 'availability_change' },
  { path: 'specifications.amenities', changeType: 'specification_change' },
  { path: 'pricing.originalDisplayPrice', changeType: 'price_change' },
  { path: 'pricing.numericPriceInr', changeType: 'price_change' },
  { path: 'pricing.minPriceInr', changeType: 'price_change' },
  { path: 'pricing.maxPriceInr', changeType: 'price_change' },
  { path: 'pricing.pricePerSqFt', changeType: 'price_change' },
  { path: 'pricing.rentAmountInr', changeType: 'price_change' },
  { path: 'pricing.securityDepositInr', changeType: 'price_change' },
  { path: 'pricing.negotiable', changeType: 'price_change' },
  { path: 'pricing.priceOnRequest', changeType: 'price_change' },
  { path: 'pricing.maintenanceCharges', changeType: 'price_change' },
  { path: 'media.mainImageUrl', changeType: 'media_change' },
  { path: 'media.galleryImageUrls', changeType: 'media_change' },
  { path: 'media.floorPlanImageUrls', changeType: 'media_change' },
  { path: 'media.videoUrls', changeType: 'media_change' },
  { path: 'media.imageCaptions', changeType: 'media_change' },
];

const getNested = (obj, dotPath) => {
  return dotPath.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
};

const setNested = (obj, dotPath, value) => {
  const parts = dotPath.split('.');
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!curr[parts[i]] || typeof curr[parts[i]] !== 'object') {
      curr[parts[i]] = {};
    }
    curr = curr[parts[i]];
  }
  curr[parts[parts.length - 1]] = value;
};

const isEmptyValue = (val) => {
  if (val === null || val === undefined || val === '') return true;
  if (Array.isArray(val) && val.length === 0) return true;
  return false;
};

const areEqualValues = (a, b) => {
  if (a === b) return true;
  if ((a === undefined || a === null) && (b === undefined || b === null)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, idx) => areEqualValues(item, b[idx]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => areEqualValues(a[k], b[k]));
  }
  return false;
};

/**
 * Merges incoming normalized fields onto existing normalized state without ever overwriting
 * valid stored fields with empty/null/malformed values. Returns granular history diffs.
 */
export const computeSafeMergeAndChanges = ({
  existingDoc,
  incomingNormalized,
  incomingSourceStatus,
}) => {
  const plainNormalized = existingDoc.normalized?.toObject
    ? existingDoc.normalized.toObject()
    : JSON.parse(JSON.stringify(existingDoc.normalized || {}));
  const mergedNormalized = plainNormalized;
  const changes = [];

  for (const field of TRACKED_NORMALIZED_PATHS) {
    const prevVal = getNested(mergedNormalized, field.path);
    const nextVal = getNested(incomingNormalized, field.path);

    // Protect existing valid data against empty/missing incoming values
    if (!isEmptyValue(prevVal) && isEmptyValue(nextVal)) {
      continue;
    }

    // Preserve falsy boolean updates only when meaningfully changed
    if (nextVal === undefined) continue;

    if (!areEqualValues(prevVal, nextVal)) {
      // Avoid noisy null vs undefined history entries
      if (isEmptyValue(prevVal) && isEmptyValue(nextVal)) continue;

      setNested(mergedNormalized, field.path, nextVal);
      changes.push({
        changeType: field.changeType,
        fieldPath: `normalized.${field.path}`,
        previousValue: prevVal ?? null,
        newValue: nextVal ?? null,
      });
    }
  }

  // Update derived mapping hints quietly if parent category changed cleanly
  if (incomingNormalized.estateDeskPropertyType) {
    mergedNormalized.estateDeskPropertyType = incomingNormalized.estateDeskPropertyType;
  }
  if (incomingNormalized.estateDeskListingType) {
    mergedNormalized.estateDeskListingType = incomingNormalized.estateDeskListingType;
  }

  const prevStatus = existingDoc.sourceStatus;
  if (incomingSourceStatus && incomingSourceStatus !== prevStatus) {
    changes.push({
      changeType: 'source_status_change',
      fieldPath: 'sourceStatus',
      previousValue: prevStatus,
      newValue: incomingSourceStatus,
    });
  }

  return {
    mergedNormalized,
    changes,
    hasMeaningfulChanges: changes.length > 0,
  };
};

export const recordPropertyHistoryEntries = async ({
  importedProperty,
  changes = [],
  origin = 'importer',
  importBatchId = null,
  changedBy = null,
  note = '',
  changedAt = new Date(),
} = {}) => {
  if (!importedProperty?._id || !Array.isArray(changes) || changes.length === 0) {
    return [];
  }

  const docs = changes.map((c) => ({
    importedProperty: importedProperty._id,
    linkedPropertyId: importedProperty.linkedPropertyId || null,
    sourceSlug: importedProperty.sourceSlug,
    sourceRecordKey: importedProperty.sourceRecordKey,
    changeType: c.changeType,
    fieldPath: c.fieldPath,
    previousValue: c.previousValue ?? null,
    newValue: c.newValue ?? null,
    origin,
    importBatchId,
    changedBy,
    note: note || c.note || '',
    changedAt,
  }));

  return PropertyHistory.insertMany(docs);
};
