import { normalizePropertyAreas } from '../../../imports/normalization/areaNormalizer.js';
import {
  normalizePropertyPricing,
  parseIndianCurrencyToken,
} from '../../../imports/normalization/priceNormalizer.js';

const cleanText = (val) => {
  if (typeof val !== 'string') return null;
  const trimmed = val.replace(/\s+/g, ' ').trim();
  return trimmed || null;
};

// Scrub phone numbers and private emails from free-form text per privacy boundaries
export const scrubPersonalContactText = (text) => {
  const cleaned = cleanText(text);
  if (!cleaned) return null;
  return cleaned
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .replace(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, '[redacted-phone]');
};

export const parseSingleIndianPriceToInr = (token) => parseIndianCurrencyToken(token);

export const normalizePricing = ({ originalPriceText, jsonLdPrice, maintenanceRaw }) => {
  const result = normalizePropertyPricing({
    originalDisplayPrice: originalPriceText,
    jsonLdPrice,
    maintenanceRaw,
  });
  return {
    originalDisplayPrice: result.originalDisplayPrice,
    minPriceInr: result.minPriceInr,
    maxPriceInr: result.maxPriceInr,
    numericPriceInr: result.numericPriceInr,
    priceOnRequest: result.priceOnRequest,
    maintenanceCharges: result.maintenanceCharges,
    priceParseNote: result.priceParseNote,
  };
};

export const normalizeArea = ({ areaValueRaw, areaUnitRaw, areaKindRaw }) => {
  const result = normalizePropertyAreas({
    areaValueRaw,
    areaUnitRaw,
    areaKindRaw,
  });
  return {
    value: result.value,
    minValue: result.minValue,
    maxValue: result.maxValue,
    originalUnit: result.originalUnit,
    normalizedUnit: result.normalizedUnit,
    normalizedSqFt: result.normalizedAreaSqFt,
    areaCategory: cleanText(areaKindRaw),
    builtUpArea: result.builtUpArea,
    carpetArea: result.carpetArea,
    superBuiltUpArea: result.superBuiltUpArea,
    conversionNote: result.conversionNote,
  };
};

export const normalizeBhk = (rawBhk) => {
  if (rawBhk === null || rawBhk === undefined) return null;
  if (typeof rawBhk === 'number' && Number.isFinite(rawBhk) && rawBhk >= 0) {
    return rawBhk;
  }
  const match = /(\d+(?:\.\d+)?)/.exec(String(rawBhk));
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

export const normalizePropertyType = (rawType, title = '') => {
  const sourceType = cleanText(rawType);
  const combined = `${sourceType || ''} ${title || ''}`.toLowerCase();

  let estateDeskType = 'Apartment';
  if (/commercial|office|shop|showroom|retail/i.test(combined)) {
    estateDeskType = 'Commercial';
  } else if (/villa|bungalow|weekend home/i.test(combined)) {
    estateDeskType = 'Villa';
  } else if (/\bhouse\b|tenement|row house|independent house/i.test(combined)) {
    estateDeskType = 'House';
  }

  return {
    sourcePropertyType: sourceType || 'Flat',
    estateDeskPropertyType: estateDeskType,
  };
};

export const normalizeListingType = (rawListingType, url = '') => {
  const raw = (cleanText(rawListingType) || '').toLowerCase();
  const combined = `${raw} ${url}`.toLowerCase();

  if (combined.includes('rent') || combined.includes('lease')) {
    return { sourceListingType: 'rental', estateDeskListingType: 'Rent' };
  }
  if (raw.includes('new project') || raw.includes('new booking')) {
    return { sourceListingType: 'new_project', estateDeskListingType: 'Buy' };
  }
  if (raw.includes('resale') || combined.includes('-pid-')) {
    return { sourceListingType: 'resale', estateDeskListingType: 'Buy' };
  }
  return { sourceListingType: 'other', estateDeskListingType: 'Buy' };
};

export const normalizeVitalSpaceRecord = (parsed, { extractedAt = new Date().toISOString() } = {}) => {
  const title = cleanText(parsed.title);
  const description = scrubPersonalContactText(parsed.description);
  const pricing = normalizePricing({
    originalPriceText: parsed.originalPriceText,
    jsonLdPrice: parsed.jsonLdPrice,
    maintenanceRaw: parsed.maintenanceRaw,
  });
  const area = normalizeArea({
    areaValueRaw: parsed.areaValueRaw,
    areaUnitRaw: parsed.areaUnitRaw,
    areaKindRaw: parsed.areaKindRaw,
  });
  const bhk = normalizeBhk(parsed.bhkRaw);
  const propertyTypes = normalizePropertyType(parsed.propertyTypeRaw, title);
  const listingTypes = normalizeListingType(parsed.listingTypeRaw, parsed.sourceUrl);

  const locality = cleanText(parsed.locality);
  const city = cleanText(parsed.city) || 'Ahmedabad';
  const locationDisplay = [locality, city].filter(Boolean).join(', ');

  const availabilityStatus = parsed.soldIndicator ? 'Sold' : 'Available';

  return {
    title,
    description,
    listingType: listingTypes.sourceListingType,
    propertyType: propertyTypes.sourcePropertyType,
    location: {
      city,
      locality,
      projectOrSocietyName: cleanText(parsed.projectOrSocietyName),
      address: scrubPersonalContactText(parsed.address),
      pincode: cleanText(parsed.pincode),
    },
    specifications: {
      bhk,
      bathrooms: Number.isFinite(parsed.bathroomsRaw) ? parsed.bathroomsRaw : null,
      balconies: Number.isFinite(parsed.balconiesRaw) ? parsed.balconiesRaw : null,
      parking: Number.isFinite(parsed.parkingRaw) ? parsed.parkingRaw : null,
      builtUpArea: area.builtUpArea,
      carpetArea: area.carpetArea,
      superBuiltUpArea: area.superBuiltUpArea,
      areaValue: area.value,
      areaMin: area.minValue,
      areaMax: area.maxValue,
      areaUnit: area.originalUnit,
      normalizedAreaSqFt: area.normalizedSqFt,
      furnishingStatus: cleanText(parsed.furnishingRaw),
      possessionOrAvailability: cleanText(parsed.possessionRaw),
      availabilityIndicator: parsed.soldIndicator ? 'Sold Out' : 'Available',
      amenities: Array.isArray(parsed.amenities)
        ? [...new Set(parsed.amenities.map(cleanText).filter(Boolean))]
        : [],
    },
    pricing: {
      originalDisplayPrice: pricing.originalDisplayPrice,
      minPriceInr: pricing.minPriceInr,
      maxPriceInr: pricing.maxPriceInr,
      numericPriceInr: pricing.numericPriceInr,
      priceOnRequest: pricing.priceOnRequest,
      maintenanceCharges: pricing.maintenanceCharges,
      priceParseNote: pricing.priceParseNote,
    },
    media: {
      mainImageUrl: cleanText(parsed.mainImageUrl),
      galleryImageUrls: Array.isArray(parsed.galleryImageUrls) ? parsed.galleryImageUrls : [],
      floorPlanImageUrls: Array.isArray(parsed.floorPlanImageUrls) ? parsed.floorPlanImageUrls : [],
      imageCaptions: Array.isArray(parsed.imageCaptions) ? parsed.imageCaptions : [],
      imageReuseNote: 'URL reference only — not downloaded or republished due to source copyright terms.',
    },
    source: {
      sourceName: 'Vital Space',
      sourceWebsiteUrl: 'https://vitalspace.in',
      originalListingUrl: cleanText(parsed.sourceUrl),
      sourceListingId: cleanText(parsed.sourceListingId),
      structureType: parsed.structureType || 'resale_pid',
      extractedAt,
    },
    originalSourceValues: {
      title: parsed.title ?? null,
      priceText: parsed.originalPriceText ?? null,
      jsonLdPrice: parsed.jsonLdPrice ?? null,
      bhkRaw: parsed.bhkRaw ?? null,
      areaValueRaw: parsed.areaValueRaw ?? null,
      areaUnitRaw: parsed.areaUnitRaw ?? null,
      areaKindRaw: parsed.areaKindRaw ?? null,
      maintenanceRaw: parsed.maintenanceRaw ?? null,
    },
    estateDeskDraftMapping: {
      title,
      description,
      price: pricing.numericPriceInr,
      propertyType: propertyTypes.estateDeskPropertyType,
      listingType: listingTypes.estateDeskListingType,
      location: locationDisplay,
      bedrooms: bhk !== null ? Math.floor(bhk) : null,
      bathrooms: Number.isFinite(parsed.bathroomsRaw) ? parsed.bathroomsRaw : null,
      areaSqFt: area.normalizedSqFt,
      imageUrl: cleanText(parsed.mainImageUrl),
      availabilityStatus,
      amenities: Array.isArray(parsed.amenities) ? parsed.amenities.slice(0, 20) : [],
    },
  };
};
