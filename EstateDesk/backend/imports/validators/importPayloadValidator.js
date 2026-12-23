import { IMPORTED_LISTING_TYPES, SOURCE_STATUSES } from '../../models/ImportedProperty.js';
import { normalizePropertyAreas } from '../normalization/areaNormalizer.js';
import { evaluateDataQualityAndProvenance } from '../normalization/dataQualityService.js';
import { normalizePropertyLocation } from '../normalization/locationNormalizer.js';
import { validatePropertyMedia } from '../normalization/mediaValidator.js';
import { normalizePropertyPricing } from '../normalization/priceNormalizer.js';
import {
  normalizeExtendedSpecs,
  normalizePropertyClassification,
} from '../normalization/specificationNormalizer.js';
import { normalizeSourceUrl } from '../utils/normalizeSourceUrl.js';
import {
  generateSourceRecordKey,
  normalizeSourceListingId,
  normalizeSourceName,
} from '../utils/sourceRecordKey.js';

export const MAX_IMPORT_BATCH_SIZE = 100;

export const sanitizeText = (value, maxLength = 500) => {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[redacted-phone]')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
};

const parseNonNegativeFinite = (value, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  if (integer && !Number.isInteger(num)) return null;
  return num;
};

const mapEstateDeskPropertyType = (rawType, title = '') => {
  const combined = `${rawType || ''} ${title || ''}`.toLowerCase();
  if (/commercial|office|shop|showroom|retail/i.test(combined)) return 'Commercial';
  if (/villa|bungalow|weekend/i.test(combined)) return 'Villa';
  if (/\bhouse\b|tenement|row house|independent house/i.test(combined)) return 'House';
  return 'Apartment';
};

const mapEstateDeskListingType = (listingType) => {
  return listingType === 'rental' ? 'Rent' : 'Buy';
};

export const validateBatchEnvelope = ({ sourceName, sourceBaseUrl, records } = {}) => {
  const errors = [];
  const normalizedSource = normalizeSourceName(sourceName);
  if (!normalizedSource) {
    errors.push('A valid sourceName is required.');
  }

  if (sourceBaseUrl !== undefined && sourceBaseUrl !== null) {
    const urlCheck = normalizeSourceUrl(sourceBaseUrl);
    if (!urlCheck.valid) {
      errors.push(`Invalid sourceBaseUrl: ${urlCheck.error}`);
    }
  }

  if (!Array.isArray(records)) {
    errors.push('records must be an array.');
  } else if (records.length > MAX_IMPORT_BATCH_SIZE) {
    errors.push(`Batch size (${records.length}) exceeds maximum limit of ${MAX_IMPORT_BATCH_SIZE}.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    sourceSlug: normalizedSource,
  };
};

export const validateAndSanitizeImportRecord = (rawRecord, defaultSourceName) => {
  const errors = [];
  const warnings = [];

  if (!rawRecord || typeof rawRecord !== 'object') {
    return {
      isValid: false,
      errors: ['Record must be a non-null object.'],
      warnings: [],
      prepared: null,
    };
  }

  const rawSourceName = sanitizeText(
    rawRecord.source?.sourceName || rawRecord.sourceName || defaultSourceName,
    80
  );
  const sourceSlug = normalizeSourceName(rawSourceName);
  if (!sourceSlug) {
    errors.push('sourceName is required.');
  }

  const rawUrl = rawRecord.source?.originalListingUrl || rawRecord.sourceUrl;
  const urlValidation = normalizeSourceUrl(rawUrl);
  if (!urlValidation.valid) {
    errors.push(urlValidation.error);
  }

  const title = sanitizeText(rawRecord.title, 180);
  if (!title || title.length < 3) {
    errors.push('Property title must be at least 3 characters.');
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
      warnings,
      prepared: null,
    };
  }

  const sourceListingId = normalizeSourceListingId(
    rawRecord.source?.sourceListingId ?? rawRecord.sourceListingId
  );
  const sourceRecordKey = generateSourceRecordKey({
    sourceName: rawSourceName,
    sourceListingId,
    canonicalUrl: urlValidation.canonicalUrl,
  });

  // 1. Property classification & listing type normalization
  const typeResult = normalizePropertyClassification({
    propertyTypeRaw: rawRecord.propertyType,
    propertyCategoryRaw: rawRecord.propertyCategory,
    listingTypeRaw: rawRecord.listingType,
    title,
    sourceUrl: urlValidation.canonicalUrl,
  });
  const listingType = IMPORTED_LISTING_TYPES.includes(typeResult.listingType)
    ? typeResult.listingType
    : 'other';
  warnings.push(...typeResult.warnings);

  // 2. Location standardization (supports city/state/locality aliases without inventing coordinates)
  const locationResult = normalizePropertyLocation(
    {
      country: rawRecord.location?.country ?? rawRecord.country,
      state: rawRecord.location?.state ?? rawRecord.state,
      city: rawRecord.location?.city ?? rawRecord.city,
      locality: rawRecord.location?.locality ?? rawRecord.locality,
      subLocality: rawRecord.location?.subLocality ?? rawRecord.subLocality,
      projectOrSocietyName:
        rawRecord.location?.projectOrSocietyName ?? rawRecord.projectOrSocietyName,
      address: sanitizeText(rawRecord.location?.address ?? rawRecord.address, 400),
      postalCode: rawRecord.location?.postalCode ?? rawRecord.location?.pincode ?? rawRecord.pincode,
      latitude: rawRecord.location?.latitude ?? rawRecord.latitude,
      longitude: rawRecord.location?.longitude ?? rawRecord.longitude,
    },
    rawRecord.locationAliasOverrides || {}
  );
  warnings.push(...locationResult.warnings);

  // 3. Areas & Extended Specifications normalization
  const specsInput = rawRecord.specifications || {};
  const areaResult = normalizePropertyAreas({
    areaValueRaw: specsInput.areaValue,
    areaMinRaw: specsInput.areaMin,
    areaMaxRaw: specsInput.areaMax,
    areaUnitRaw: specsInput.areaUnit,
    areaKindRaw: specsInput.areaKind,
    builtUpAreaRaw: specsInput.builtUpArea,
    carpetAreaRaw: specsInput.carpetArea,
    superBuiltUpAreaRaw: specsInput.superBuiltUpArea,
    plotAreaRaw: specsInput.plotArea,
    normalizedAreaSqFtRaw: specsInput.normalizedAreaSqFt,
  });
  warnings.push(...areaResult.warnings);

  const specsResult = normalizeExtendedSpecs(
    {
      bhk: specsInput.bhk ?? rawRecord.bhk,
      bathrooms: specsInput.bathrooms ?? rawRecord.bathrooms,
      balconies: specsInput.balconies ?? rawRecord.balconies,
      parking: specsInput.parking ?? rawRecord.parking,
      floorNumber: specsInput.floorNumber ?? rawRecord.floorNumber,
      totalFloors: specsInput.totalFloors ?? rawRecord.totalFloors,
      facing: specsInput.facing ?? rawRecord.facing,
      ageOfProperty: specsInput.ageOfProperty ?? rawRecord.ageOfProperty,
      furnishingStatus: sanitizeText(specsInput.furnishingStatus, 60),
      possessionOrAvailability: sanitizeText(specsInput.possessionOrAvailability, 80),
    },
    title
  );
  warnings.push(...specsResult.warnings);

  const rawAmenities = Array.isArray(specsInput.amenities) ? specsInput.amenities : [];
  const amenities = [
    ...new Set(rawAmenities.map((item) => sanitizeText(item, 60)).filter(Boolean)),
  ].slice(0, 30);

  // 4. Advanced Indian Pricing Normalization
  const pricingInput = rawRecord.pricing || {};
  const priceResult = normalizePropertyPricing({
    originalDisplayPrice: pricingInput.originalDisplayPrice ?? rawRecord.originalPriceText,
    numericPriceInr: pricingInput.numericPriceInr,
    minPriceInr: pricingInput.minPriceInr,
    maxPriceInr: pricingInput.maxPriceInr,
    rentAmountRaw: pricingInput.rentAmountInr ?? pricingInput.rentAmount,
    securityDepositRaw: pricingInput.securityDepositInr ?? pricingInput.securityDeposit,
    maintenanceRaw: pricingInput.maintenanceCharges,
    jsonLdPrice: rawRecord.originalSourceValues?.jsonLdPrice,
    listingType,
    normalizedAreaSqFt: areaResult.normalizedAreaSqFt,
    negotiableRaw: pricingInput.negotiable,
  });
  warnings.push(...priceResult.warnings);

  // 5. Media URL & Metadata Validation (marks remote URLs strictly unverified_reference)
  const mediaResult = validatePropertyMedia(rawRecord.media || {}, { sourceSlug });
  warnings.push(...mediaResult.warnings);

  // 6. Source status resolution
  const rawStatusSignal = sanitizeText(
    rawRecord.sourceStatus ||
      rawRecord.specifications?.availabilityIndicator ||
      rawRecord.specifications?.possessionOrAvailability,
    60
  )?.toLowerCase();

  let explicitSourceStatus = 'available';
  if (rawStatusSignal && SOURCE_STATUSES.includes(rawStatusSignal)) {
    explicitSourceStatus = rawStatusSignal;
  } else if (rawStatusSignal && /\bsold\b/.test(rawStatusSignal)) {
    explicitSourceStatus = 'sold';
  } else if (rawStatusSignal && /\brented\b|\bleased out\b/.test(rawStatusSignal)) {
    explicitSourceStatus = 'rented';
  } else if (
    rawRecord.sourceFetchFailed ||
    rawRecord.ambiguousStructure ||
    priceResult.invalidFields.length > 0 ||
    areaResult.conflictingFields.length > 0
  ) {
    explicitSourceStatus = 'pending_verification';
  } else if (
    !priceResult.originalDisplayPrice &&
    priceResult.numericPriceInr === null &&
    priceResult.minPriceInr === null &&
    !/\bavailable\b|\bready to move\b|\bunder construction\b/i.test(rawStatusSignal || '')
  ) {
    explicitSourceStatus = 'pending_verification';
    warnings.push('No price or availability confirmation supplied — flagged pending_verification');
  }

  // Merge caller warnings cleanly
  if (Array.isArray(rawRecord.validationWarnings)) {
    for (const w of rawRecord.validationWarnings) {
      const cleanedWarn = sanitizeText(w, 200);
      if (cleanedWarn && !warnings.includes(cleanedWarn)) {
        warnings.push(cleanedWarn);
      }
    }
  }

  const dedupedWarnings = [...new Set(warnings)];
  const description = sanitizeText(rawRecord.description, 4000);
  const extractedAt = rawRecord.source?.extractedAt
    ? new Date(rawRecord.source.extractedAt)
    : new Date();
  const sourcePublicationDate = rawRecord.sourcePublicationDate
    ? new Date(rawRecord.sourcePublicationDate)
    : null;

  const normalizedPayload = {
    title,
    description,
    listingType,
    propertyCategory: typeResult.propertyCategory,
    propertyType: typeResult.propertyType,
    transactionType: typeResult.transactionType,
    estateDeskPropertyType: typeResult.estateDeskPropertyType,
    estateDeskListingType: typeResult.estateDeskListingType,
    location: locationResult.normalizedLocation,
    specifications: {
      bhk: specsResult.bhk,
      bathrooms: specsResult.bathrooms,
      balconies: specsResult.balconies,
      parking: specsResult.parking,
      builtUpArea: areaResult.builtUpArea,
      carpetArea: areaResult.carpetArea,
      superBuiltUpArea: areaResult.superBuiltUpArea,
      plotArea: areaResult.plotArea,
      areaValue: areaResult.value,
      areaMin: areaResult.minValue,
      areaMax: areaResult.maxValue,
      areaUnit: areaResult.originalUnit,
      normalizedAreaSqFt: areaResult.normalizedAreaSqFt,
      furnishingStatus: specsResult.furnishingStatus,
      floorNumber: specsResult.floorNumber,
      totalFloors: specsResult.totalFloors,
      facing: specsResult.facing,
      ageOfProperty: specsResult.ageOfProperty,
      possessionOrAvailability: specsResult.possessionOrAvailability,
      amenities,
    },
    pricing: {
      originalDisplayPrice: priceResult.originalDisplayPrice,
      minPriceInr: priceResult.minPriceInr,
      maxPriceInr: priceResult.maxPriceInr,
      numericPriceInr: priceResult.numericPriceInr,
      pricePerSqFt: priceResult.pricePerSqFt,
      rentAmountInr: priceResult.rentAmountInr,
      securityDepositInr: priceResult.securityDepositInr,
      negotiable: priceResult.negotiable,
      priceOnRequest: priceResult.priceOnRequest,
      maintenanceCharges: priceResult.maintenanceCharges,
    },
    media: mediaResult.normalizedMedia,
  };

  // 7. Transparent Data Quality Scoring (0-100) + Field-Level Confidence & Provenance
  const qualityReport = evaluateDataQualityAndProvenance({
    sourceSlug,
    sourceListingId,
    sourceUrl: urlValidation.canonicalUrl,
    normalized: normalizedPayload,
    originalValues: {
      title: rawRecord.title,
      priceText: rawRecord.originalSourceValues?.priceText ?? pricingInput.originalDisplayPrice,
      bhkRaw: rawRecord.originalSourceValues?.bhkRaw ?? specsInput.bhk,
      propertyTypeRaw: rawRecord.propertyType,
      areaValueRaw: rawRecord.originalSourceValues?.areaValueRaw ?? specsInput.areaValue,
      areaUnitRaw: rawRecord.originalSourceValues?.areaUnitRaw ?? specsInput.areaUnit,
      mainImageUrl: rawRecord.media?.mainImageUrl,
    },
    priceResult,
    areaResult,
    locationResult,
    typeResult,
    specsResult,
    mediaResult,
    extractedAt: Number.isNaN(extractedAt.getTime()) ? new Date() : extractedAt,
  });

  return {
    isValid: true,
    errors: [],
    warnings: dedupedWarnings,
    prepared: {
      sourceName: rawSourceName,
      sourceSlug,
      sourceListingId,
      sourceUrl: urlValidation.canonicalUrl,
      sourceRecordKey,
      sourceStatus: explicitSourceStatus,
      sourcePublicationDate:
        sourcePublicationDate && !Number.isNaN(sourcePublicationDate.getTime())
          ? sourcePublicationDate
          : null,
      extractionTimestamp: Number.isNaN(extractedAt.getTime()) ? new Date() : extractedAt,
      completenessScore: qualityReport.score,
      validationWarnings: dedupedWarnings,
      dataQuality: {
        score: qualityReport.score,
        missingFields: qualityReport.missingFields,
        invalidFields: qualityReport.invalidFields,
        conflictingFields: qualityReport.conflictingFields,
        routingState: qualityReport.routingState,
        breakdown: qualityReport.breakdown,
      },
      normalizationDetails: qualityReport.normalizationDetails,
      fieldProvenance: qualityReport.fieldProvenance,
      normalized: normalizedPayload,
      rawSourceData:
        rawRecord.originalSourceValues ||
        rawRecord.rawSourceData ||
        { title, originalDisplayPrice: priceResult.originalDisplayPrice },
    },
  };
};
