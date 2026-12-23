import { env } from '../../config/env.js';
import {
  createAuthorizedFeedClient,
  PartnerFeedError,
  validatePartnerFeedConfig,
} from '../clients/authorizedFeedClient.js';
import { resolveIncomingSourceStatus } from '../services/propertyStatusService.js';
import { validateAdapterContract } from './baseAdapter.js';

const DEFAULT_FIELD_PERMISSIONS = {
  storeDescription: true,
  publishDescription: true,
  storeImageReferences: true,
  publishImageReferences: true,
  storeFloorPlans: true,
  allowImageDownload: false,
  requireSourceAttribution: true,
};

/**
 * Validate documented JSON API envelope cleanly before iterating items.
 */
export const validatePartnerApiPageEnvelope = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new PartnerFeedError('Malformed Partner API payload: root JSON object expected.');
  }
  if (!Array.isArray(payload.data)) {
    throw new PartnerFeedError('Malformed Partner API payload: "data" array is required.');
  }
  const pagination = payload.pagination && typeof payload.pagination === 'object' ? payload.pagination : {};
  const meta = payload.meta && typeof payload.meta === 'object' ? payload.meta : {};

  return {
    items: payload.data,
    pagination: {
      page: Number(pagination.page) || 1,
      totalPages: Number.isFinite(Number(pagination.totalPages)) ? Number(pagination.totalPages) : null,
      hasNextPage: Boolean(pagination.hasNextPage),
      totalCount: Number.isFinite(Number(pagination.total)) ? Number(pagination.total) : null,
    },
    meta: {
      isIncremental: Boolean(meta.updatedSince || meta.incremental),
      confirmedEmptyBySource: Boolean(meta.confirmedEmpty),
    },
  };
};

/**
 * Factory for the authorized external Partner REST/JSON Feed adapter.
 * Defaults strictly to disabled until explicit env credentials, HTTPS URL, and authorization exist.
 */
export const createAuthorizedPartnerAdapter = ({
  sourceName = env.partnerFeed?.sourceName || 'Authorized Partner Feed',
  sourceSlug = 'authorized_partner_feed',
  sourceBaseUrl = env.partnerFeed?.baseUrl || 'https://partner-api.invalid',
  integrationType = 'partner_api',
  enabled = env.partnerFeed?.enabled || false,
  allowPersistentImport = Boolean(env.partnerFeed?.enabled && env.partnerFeed?.allowPersistentImport),
  apiKey = env.partnerFeed?.apiKey || '',
  authHeader = env.partnerFeed?.authHeader || 'X-API-Key',
  authScheme = '',
  rateLimitMs = env.partnerFeed?.rateLimitMs || 500,
  timeoutMs = env.partnerFeed?.timeoutMs || 8000,
  maxRetries = env.partnerFeed?.maxRetries ?? 2,
  allowHttpForTests = false,
  fetchFn = globalThis.fetch,
  authorizationBasis = env.partnerFeed?.enabled
    ? 'Configured via environment credentials and partner API agreement'
    : 'Pending documented partner API agreement & credentials (live sync disabled)',
  authorizationStatus = env.partnerFeed?.enabled ? 'authorized' : 'pending_authorization',
  fieldPermissions = {
    ...DEFAULT_FIELD_PERMISSIONS,
    storeDescription: env.partnerFeed?.storeDescription ?? true,
    publishDescription: env.partnerFeed?.publishDescription ?? true,
    storeImageReferences: env.partnerFeed?.storeImageReferences ?? true,
    publishImageReferences: env.partnerFeed?.publishImageReferences ?? true,
  },
  listEndpoint = '/v1/listings',
  detailEndpointPrefix = '/v1/listings',
  supportsIncremental = true,
  supportsDetailFetch = false,
} = {}) => {
  const client = createAuthorizedFeedClient({
    enabled,
    baseUrl: sourceBaseUrl,
    apiKey,
    authHeader,
    authScheme,
    rateLimitMs,
    timeoutMs,
    maxRetries,
    allowHttpForTests,
    fetchFn,
  });

  const configSummary = validatePartnerFeedConfig({
    enabled,
    baseUrl: sourceBaseUrl,
    apiKey,
    authHeader,
    allowHttpForTests,
  });

  const effectivePersistentAllowed = Boolean(allowPersistentImport && configSummary.liveEnabled);

  const adapter = {
    sourceName,
    sourceSlug,
    sourceBaseUrl: configSummary.baseUrl || sourceBaseUrl || 'https://partner-api.invalid',
    allowPersistentImport: effectivePersistentAllowed,
    integrationType,
    isConfigured: configSummary.isConfigured,
    liveEnabled: configSummary.liveEnabled,
    configurationIssues: configSummary.issues,
    authorization: {
      status: effectivePersistentAllowed ? authorizationStatus : 'pending_authorization',
      basis: authorizationBasis,
      documentedRateLimitRpm: rateLimitMs > 0 ? Math.floor(60000 / rateLimitMs) : null,
      fieldPermissions: { ...DEFAULT_FIELD_PERMISSIONS, ...fieldPermissions },
    },

    getScanScope(options = {}) {
      const isIncremental = Boolean(supportsIncremental && options.updatedSince);
      return {
        scope: isIncremental
          ? `${sourceSlug}:incremental:${options.updatedSince}`
          : `${sourceSlug}:full_snapshot`,
        expectedPages: options.expectedPages ?? null,
        pageSize: options.pageSize ?? 25,
        incrementalOnly: isIncremental,
      };
    },

    async fetchListingPage({ page = 1, options = {} }) {
      const query = {
        page,
        limit: options.pageSize || 25,
      };
      if (supportsIncremental && options.updatedSince) {
        query.updatedSince = options.updatedSince;
      }

      const rawPayload = await client.requestJson(listEndpoint, { query });
      const parsed = validatePartnerApiPageEnvelope(rawPayload);

      return {
        items: parsed.items.map((item) => ({
          id: item.listingId ?? item.id ?? null,
          url: item.canonicalUrl ?? item.listingUrl ?? `${adapter.sourceBaseUrl}/listings/${item.listingId ?? item.id}`,
          raw: item,
        })),
        pageNumber: parsed.pagination.page,
        hasNextPage: parsed.pagination.hasNextPage,
        totalExpectedCount: parsed.pagination.totalCount,
        confirmedEmptyBySource: parsed.meta.confirmedEmptyBySource,
        isIncremental: parsed.meta.isIncremental || Boolean(supportsIncremental && options.updatedSince),
        truncated: false,
      };
    },

    async fetchPropertyDetails({ summaryRecord }) {
      const raw = summaryRecord.raw || {};
      if (!supportsDetailFetch || !summaryRecord.id) {
        return {
          ok: true,
          detailRecord: raw,
        };
      }

      try {
        const detailPayload = await client.requestJson(
          `${detailEndpointPrefix}/${encodeURIComponent(summaryRecord.id)}`
        );
        const detailRecord =
          detailPayload && typeof detailPayload.data === 'object' && detailPayload.data
            ? detailPayload.data
            : detailPayload;
        return {
          ok: true,
          detailRecord: { ...raw, ...detailRecord },
        };
      } catch (err) {
        if (err?.statusCode === 401 || err?.statusCode === 403) {
          throw err; // Auth/permission issues abort rather than masking per-item errors
        }
        return {
          ok: false,
          error: err.message || 'Partner detail endpoint failed.',
          sourceListingId: summaryRecord.id,
          sourceUrl: summaryRecord.url,
        };
      }
    },

    normalizeObservation({ rawRecord }) {
      const perms = adapter.authorization.fieldPermissions;
      const warnings = [];

      // Enforce documented field-level permissions before normalization & storage
      let description = rawRecord.description ?? null;
      if (!perms.storeDescription && description) {
        description = null;
        warnings.push('Description omitted from storage per partner source license.');
      }

      const rawGallery = Array.isArray(rawRecord.media?.images)
        ? rawRecord.media.images
        : Array.isArray(rawRecord.images)
        ? rawRecord.images
        : [];
      const rawFloorPlans = Array.isArray(rawRecord.media?.floorPlans)
        ? rawRecord.media.floorPlans
        : Array.isArray(rawRecord.floorPlans)
        ? rawRecord.floorPlans
        : [];

      let mainImageUrl = rawRecord.media?.coverImageUrl ?? rawGallery[0]?.url ?? rawGallery[0] ?? null;
      let galleryImageUrls = rawGallery
        .map((entry) => (typeof entry === 'string' ? entry : entry?.url))
        .filter(Boolean);
      let imageCaptions = rawGallery
        .filter((entry) => entry && typeof entry === 'object' && entry.url && entry.caption)
        .map((entry) => ({ url: entry.url, caption: entry.caption }));

      if (!perms.storeImageReferences) {
        mainImageUrl = null;
        galleryImageUrls = [];
        imageCaptions = [];
        warnings.push('External image references omitted per partner source license.');
      }

      let floorPlanImageUrls = rawFloorPlans
        .map((entry) => (typeof entry === 'string' ? entry : entry?.url))
        .filter(Boolean);
      if (!perms.storeFloorPlans || !perms.storeImageReferences) {
        floorPlanImageUrls = [];
      }

      const loc = rawRecord.location || {};
      const specs = rawRecord.specifications || {};
      const pricing = rawRecord.pricing || {};

      // Clean raw snapshot to strictly exclude any accidental credential-bearing metadata
      const safeRawSnapshot = {
        listingId: rawRecord.listingId ?? rawRecord.id ?? null,
        title: rawRecord.title ?? null,
        status: rawRecord.status ?? rawRecord.availabilityStatus ?? null,
        publishedAt: rawRecord.publishedAt ?? null,
        updatedAt: rawRecord.updatedAt ?? null,
      };

      return {
        sourceListingId: rawRecord.listingId ?? rawRecord.id ?? null,
        sourceUrl:
          rawRecord.canonicalUrl ??
          rawRecord.listingUrl ??
          `${adapter.sourceBaseUrl}/listings/${rawRecord.listingId ?? rawRecord.id}`,
        sourcePublicationDate: rawRecord.publishedAt ?? null,
        title: rawRecord.title,
        description,
        propertyCategory: rawRecord.propertyCategory ?? null,
        propertyType: rawRecord.propertyType ?? null,
        listingType: rawRecord.listingType ?? null,
        location: {
          country: loc.country ?? 'India',
          state: loc.state ?? null,
          city: loc.city ?? null,
          locality: loc.locality ?? null,
          subLocality: loc.subLocality ?? null,
          projectOrSocietyName: loc.projectOrSocietyName ?? loc.projectName ?? null,
          address: loc.address ?? null,
          postalCode: loc.postalCode ?? loc.pincode ?? null,
          latitude: loc.latitude ?? null,
          longitude: loc.longitude ?? null,
        },
        specifications: {
          bhk: specs.bedrooms ?? specs.bhk ?? null,
          bathrooms: specs.bathrooms ?? null,
          balconies: specs.balconies ?? null,
          parking: specs.parking ?? null,
          builtUpArea: specs.builtUpArea ?? null,
          carpetArea: specs.carpetArea ?? null,
          superBuiltUpArea: specs.superBuiltUpArea ?? null,
          plotArea: specs.plotArea ?? null,
          areaValue: specs.areaValue ?? specs.builtUpArea ?? specs.carpetArea ?? specs.plotArea ?? null,
          areaUnit: specs.areaUnit ?? 'sq ft',
          furnishingStatus: specs.furnishingStatus ?? specs.furnishing ?? null,
          floorNumber: specs.floorNumber ?? null,
          totalFloors: specs.totalFloors ?? null,
          facing: specs.facing ?? null,
          ageOfProperty: specs.ageOfProperty ?? null,
          possessionOrAvailability: specs.possessionStatus ?? null,
          amenities: Array.isArray(specs.amenities) ? specs.amenities : [],
        },
        pricing: {
          originalDisplayPrice: pricing.displayText ?? pricing.originalPriceText ?? null,
          numericPriceInr: pricing.salePriceInr ?? pricing.numericPriceInr ?? null,
          rentAmountInr: pricing.rentAmountInr ?? null,
          securityDepositInr: pricing.securityDepositInr ?? null,
          maintenanceCharges: pricing.maintenanceCharges ?? null,
          negotiable: Boolean(pricing.negotiable),
        },
        media: {
          mainImageUrl,
          galleryImageUrls,
          floorPlanImageUrls,
          imageCaptions,
        },
        sourceStatus: rawRecord.status ?? rawRecord.availabilityStatus ?? 'active',
        validationWarnings: warnings,
        rawSourceData: safeRawSnapshot,
      };
    },

    mapSourceStatus(rawStatus) {
      const normalized = String(rawStatus || '').trim().toLowerCase();
      if (/\bsold\b/.test(normalized)) return 'sold';
      if (/\brented\b|\bleased\b/.test(normalized)) return 'rented';
      if (/\bwithdrawn\b|\bdeleted\b|\bremoved\b|\binactive\b/.test(normalized)) return 'removed';
      if (/\bavailable\b|\bactive\b|\blive\b/.test(normalized)) return 'available';
      return resolveIncomingSourceStatus({ preparedStatus: normalized || 'pending_verification' });
    },
  };

  return validateAdapterContract(adapter);
};

export const authorizedPartnerAdapter = createAuthorizedPartnerAdapter();
