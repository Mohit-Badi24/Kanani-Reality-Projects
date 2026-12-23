import { resolveIncomingSourceStatus } from '../services/propertyStatusService.js';
import { validateAdapterContract } from './baseAdapter.js';

const DEFAULT_SYNTHETIC_SNAPSHOT = [
  {
    id: 'SYN-101',
    url: 'https://synthetic-feed.example.com/listings/syn-101',
    title: 'Aurelia Courtyard Residence',
    description: 'Three-bedroom residence with natural stone courtyard and double-height living room.',
    listingType: 'resale',
    propertyType: 'Apartment',
    locality: 'Navrangpura',
    city: 'Ahmedabad',
    priceInr: 14500000,
    displayPrice: '₹1.45 Cr',
    bhk: 3,
    bathrooms: 3,
    builtUpAreaSqFt: 1950,
    carpetAreaSqFt: 1520,
    furnishingStatus: 'Semi-Furnished',
    amenities: ['Covered Parking', 'Clubhouse', '24x7 Security'],
    possessionStatus: 'Ready to Move',
    galleryImages: [
      {
        url: 'https://synthetic-feed.example.com/media/syn-101-living.jpg',
        caption: 'Living Salon',
      },
      {
        url: 'https://synthetic-feed.example.com/media/syn-101-terrace.jpg',
        caption: 'Private Terrace',
      },
    ],
    floorPlans: [
      {
        url: 'https://synthetic-feed.example.com/media/syn-101-plan.png',
        caption: 'Typical 3 BHK Plan',
      },
    ],
    rawStatus: 'Available',
  },
  {
    id: 'SYN-102',
    url: 'https://synthetic-feed.example.com/listings/syn-102',
    title: 'Solstice Garden Villa',
    description: 'Corner twin villa in a gated landscaped community.',
    listingType: 'resale',
    propertyType: 'Villa',
    locality: 'Sindhu Bhavan Road',
    city: 'Ahmedabad',
    priceInr: 32500000,
    displayPrice: '₹3.25 Cr',
    bhk: 4,
    bathrooms: 4,
    builtUpAreaSqFt: 3400,
    carpetAreaSqFt: 2650,
    furnishingStatus: 'Furnished',
    amenities: ['Private Garden', 'Solar Backup', 'Gymnasium'],
    possessionStatus: 'Ready to Move',
    galleryImages: [
      {
        url: 'https://synthetic-feed.example.com/media/syn-102-facade.jpg',
        caption: 'Villa Exterior',
      },
    ],
    floorPlans: [],
    rawStatus: 'Available',
  },
  {
    id: 'SYN-103',
    url: 'https://synthetic-feed.example.com/listings/syn-103',
    title: 'Crestline Executive Suite',
    description: 'Furnished corporate lease suite near central transit corridor.',
    listingType: 'rental',
    propertyType: 'Apartment',
    locality: 'Prahlad Nagar',
    city: 'Ahmedabad',
    priceInr: 68000,
    displayPrice: '₹68,000 / month',
    bhk: 2,
    bathrooms: 2,
    builtUpAreaSqFt: 1320,
    carpetAreaSqFt: 1020,
    furnishingStatus: 'Furnished',
    amenities: ['Lift', 'Power Backup'],
    possessionStatus: 'Immediate',
    galleryImages: [
      {
        url: 'https://synthetic-feed.example.com/media/syn-103-suite.jpg',
        caption: 'Master Bedroom',
      },
    ],
    floorPlans: [],
    rawStatus: 'Available',
  },
];

/**
 * Create a deterministic synthetic adapter for automated synchronization verification
 * and safe dry/persistent staging without touching live third-party portals.
 */
export const createSyntheticSourceAdapter = ({
  sourceName = 'Synthetic Test',
  sourceSlug = 'synthetic_test',
  sourceBaseUrl = 'https://synthetic-feed.example.com',
  records = DEFAULT_SYNTHETIC_SNAPSHOT,
  pageSize = 2,
  allowPersistentImport = true,
  defaultScenario = 'complete',
  scope = 'synthetic:ahmedabad:all',
} = {}) => {
  const adapter = {
    sourceName,
    sourceSlug,
    sourceBaseUrl,
    allowPersistentImport,

    getScanScope(options = {}) {
      const activeRecords = Array.isArray(options.records) ? options.records : records;
      const effectivePageSize = Math.max(1, Number(options.pageSize) || pageSize);
      const scenario = options.scenario || defaultScenario;
      if (scenario === 'empty_suspicious' || scenario === 'failed') {
        return {
          scope,
          expectedPages: 1,
          pageSize: effectivePageSize,
        };
      }
      return {
        scope,
        expectedPages: Math.max(1, Math.ceil(activeRecords.length / effectivePageSize)),
        pageSize: effectivePageSize,
      };
    },

    async fetchListingPage({ page = 1, options = {} }) {
      const scenario = options.scenario || defaultScenario;
      const activeRecords = Array.isArray(options.records) ? options.records : records;
      const effectivePageSize = Math.max(1, Number(options.pageSize) || pageSize);

      if (scenario === 'failed') {
        throw new Error('Synthetic source outage: upstream listing feed returned HTTP 503.');
      }

      if (scenario === 'empty_suspicious') {
        return {
          items: [],
          pageNumber: page,
          hasNextPage: false,
          totalExpectedCount: 0,
          confirmedEmptyBySource: Boolean(options.confirmedEmptyBySource),
          truncated: false,
        };
      }

      if (scenario === 'partial' && page >= (options.failAtPage || 2)) {
        throw new Error(`Synthetic partial interruption at page ${page}.`);
      }

      const startIndex = (page - 1) * effectivePageSize;
      const slice = activeRecords.slice(startIndex, startIndex + effectivePageSize);
      const hasNextPage = startIndex + effectivePageSize < activeRecords.length;

      return {
        items: slice.map((item) => ({
          id: item.id,
          url: item.url,
          summaryTitle: item.title,
          raw: item,
        })),
        pageNumber: page,
        hasNextPage,
        totalExpectedCount: activeRecords.length,
        confirmedEmptyBySource: Boolean(options.confirmedEmptyBySource),
        truncated: false,
      };
    },

    async fetchPropertyDetails({ summaryRecord, options = {} }) {
      const scenario = options.scenario || defaultScenario;
      const failIds = Array.isArray(options.failDetailIds) ? options.failDetailIds : [];
      const raw = summaryRecord.raw || summaryRecord;

      if (
        (scenario === 'detail_timeout' &&
          (failIds.length > 0 ? failIds.includes(raw.id) : raw.id === 'SYN-102')) ||
        failIds.includes(raw.id)
      ) {
        return {
          ok: false,
          error: `Detail page timeout for listing ${raw.id}`,
          sourceListingId: raw.id,
          sourceUrl: raw.url,
        };
      }

      return {
        ok: true,
        detailRecord: raw,
      };
    },

    normalizeObservation({ rawRecord }) {
      const galleryList = Array.isArray(rawRecord.galleryImages) ? rawRecord.galleryImages : [];
      const floorList = Array.isArray(rawRecord.floorPlans) ? rawRecord.floorPlans : [];

      return {
        sourceListingId: rawRecord.id ?? null,
        sourceUrl: rawRecord.url,
        title: rawRecord.title,
        description: rawRecord.description ?? null,
        listingType: rawRecord.listingType ?? 'resale',
        propertyType: rawRecord.propertyType ?? 'Apartment',
        location: {
          locality: rawRecord.locality ?? null,
          city: rawRecord.city ?? 'Ahmedabad',
          address: rawRecord.fullAddress ?? null,
          pincode: rawRecord.pincode ?? null,
        },
        pricing: {
          numericPriceInr: rawRecord.priceInr ?? null,
          originalDisplayPrice: rawRecord.displayPrice ?? null,
        },
        specifications: {
          bhk: rawRecord.bhk ?? null,
          bathrooms: rawRecord.bathrooms ?? null,
          areaValue: rawRecord.builtUpAreaSqFt ?? rawRecord.carpetAreaSqFt ?? null,
          areaUnit: rawRecord.builtUpAreaSqFt || rawRecord.carpetAreaSqFt ? 'sq ft' : null,
          normalizedAreaSqFt: rawRecord.builtUpAreaSqFt ?? rawRecord.carpetAreaSqFt ?? null,
          builtUpArea: rawRecord.builtUpAreaSqFt ?? null,
          carpetArea: rawRecord.carpetAreaSqFt ?? null,
          furnishingStatus: rawRecord.furnishingStatus ?? null,
          amenities: Array.isArray(rawRecord.amenities) ? rawRecord.amenities : [],
          possessionOrAvailability: rawRecord.possessionStatus ?? null,
        },
        media: {
          mainImageUrl: rawRecord.mainImageUrl ?? galleryList[0]?.url ?? null,
          galleryImageUrls: galleryList.map((img) => img.url).filter(Boolean),
          floorPlanImageUrls: floorList.map((fp) => fp.url).filter(Boolean),
          imageCaptions: [...galleryList, ...floorList]
            .filter((item) => item?.url && item?.caption)
            .map((item) => ({ url: item.url, caption: item.caption })),
        },
        sourceStatus: rawRecord.rawStatus ?? 'Available',
        rawSourceData: rawRecord,
      };
    },

    mapSourceStatus(rawStatus) {
      const normalized = String(rawStatus || '').trim().toLowerCase();
      if (/\bsold\b/.test(normalized)) return 'sold';
      if (/\brented\b|\bleased\b/.test(normalized)) return 'rented';
      if (/\bremoved\b|\bdeleted\b|\bwithdrawn\b/.test(normalized)) return 'removed';
      if (/\bavailable\b|\bactive\b|\bready\b/.test(normalized)) return 'available';
      return resolveIncomingSourceStatus({ preparedStatus: normalized || 'available' });
    },
  };

  return validateAdapterContract(adapter);
};

export const syntheticSourceAdapter = createSyntheticSourceAdapter();
export { DEFAULT_SYNTHETIC_SNAPSHOT };
