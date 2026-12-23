import Enquiry from '../models/Enquiry.js';
import Favorite from '../models/Favorite.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property, {
  APPROVAL_STATUSES,
  AVAILABILITY_STATUSES,
  LISTING_TYPES,
  PROPERTY_TYPES,
  extractSearchTokens,
} from '../models/Property.js';
import Review from '../models/Review.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildNormalizedCacheKey,
  invalidatePropertyCaches,
  propertyCache,
} from '../utils/cache.js';
import { parseOptionalNonNegativeNumber, parsePaginationParams } from '../utils/pagination.js';
import { validatePropertyPayload } from '../utils/validators.js';

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  area_desc: { areaSqFt: -1 },
};

const MAX_PRICE_FILTER = 100000000000;
const MAX_AREA_FILTER = 1000000;
const MAX_ROOM_FILTER = 50;

const PUBLIC_LIST_PROJECTION =
  'title description price propertyType listingType location bedrooms bathrooms areaSqFt imageUrl galleryImages floorPlanImages amenities availabilityStatus approvalStatus averageRating reviewCount createdAt updatedAt';

const OWNER_LIST_PROJECTION = `${PUBLIC_LIST_PROJECTION} rejectionReason reviewedAt`;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildPrefixRegexes = (searchText) => {
  const tokens = (searchText.toLowerCase().match(/[a-z0-9]{2,}/g) || []).slice(0, 6);
  return [...new Set(tokens)].map((token) => new RegExp(`^${escapeRegex(token)}`));
};

const runSearchAndPaginate = async ({
  baseFilter,
  trimmedSearch,
  normalizedSort,
  skip,
  limit,
  projection,
  populateOwner = false,
}) => {
  const sortOrder = SORT_MAP[normalizedSort] || SORT_MAP.newest;
  const hasTextSearch = trimmedSearch.length > 0;

  const runListQuery = async (filter, { useTextScoreSort = false } = {}) => {
    let query = Property.find(filter).select(projection);
    let effectiveSort = sortOrder;

    if (populateOwner) {
      query = query.populate('createdBy', 'name email role');
    }

    if (useTextScoreSort) {
      query = query.select({ score: { $meta: 'textScore' } });
      effectiveSort = { score: { $meta: 'textScore' }, createdAt: -1 };
    }

    return Promise.all([
      query.sort(effectiveSort).skip(skip).limit(limit).maxTimeMS(5000).lean(),
      Property.countDocuments(filter).maxTimeMS(5000),
    ]);
  };

  let properties;
  let total;

  if (!hasTextSearch) {
    [properties, total] = await runListQuery(baseFilter);
  } else {
    const textFilter = { ...baseFilter, $text: { $search: trimmedSearch } };
    [properties, total] = await runListQuery(textFilter, {
      useTextScoreSort: normalizedSort === 'relevance',
    });

    if (total === 0) {
      const prefixRegexes = buildPrefixRegexes(trimmedSearch);
      if (prefixRegexes.length > 0) {
        const prefixFilter = { ...baseFilter, searchTokens: { $in: prefixRegexes } };
        [properties, total] = await runListQuery(prefixFilter);
      }
    }
  }

  return {
    properties,
    pagination: {
      total,
      page: Math.floor(skip / limit) + 1,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const getProperties = asyncHandler(async (req, res) => {
  const {
    search,
    location,
    propertyType,
    listingType,
    availabilityStatus,
    approvalStatus,
    minPrice,
    maxPrice,
    minBedrooms,
    minBathrooms,
    minArea,
    maxArea,
    scope,
    sort = 'newest',
  } = req.query;

  const isAdminScope = scope === 'admin';
  if (isAdminScope) {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required for management scope.');
    }
    if (req.user.role !== 'admin') {
      throw new ApiError(403, 'Administrator access is required for management scope.');
    }
  }

  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 12,
    maxLimit: 50,
  });

  const baseFilter = {};
  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  const trimmedLocation = typeof location === 'string' ? location.trim() : '';

  if (trimmedSearch.length > 120) {
    throw new ApiError(400, "Query parameter 'search' cannot exceed 120 characters.");
  }
  if (trimmedLocation.length > 120) {
    throw new ApiError(400, "Query parameter 'location' cannot exceed 120 characters.");
  }

  if (propertyType && propertyType !== 'All') {
    if (!PROPERTY_TYPES.includes(propertyType)) {
      throw new ApiError(400, `Invalid propertyType. Allowed: ${PROPERTY_TYPES.join(', ')}`);
    }
    baseFilter.propertyType = propertyType;
  }

  if (listingType && listingType !== 'All') {
    if (!LISTING_TYPES.includes(listingType)) {
      throw new ApiError(400, `Invalid listingType. Allowed: ${LISTING_TYPES.join(', ')}`);
    }
    baseFilter.listingType = listingType;
  }

  if (availabilityStatus && availabilityStatus !== 'All') {
    if (!AVAILABILITY_STATUSES.includes(availabilityStatus)) {
      throw new ApiError(
        400,
        `Invalid availabilityStatus. Allowed: ${AVAILABILITY_STATUSES.join(', ')}`
      );
    }
    if (isAdminScope) {
      baseFilter.availabilityStatus = availabilityStatus;
    } else if (availabilityStatus !== 'Available') {
      // Public property search only exposes Approved + Available listings
      baseFilter.availabilityStatus = { $in: ['Available'], $eq: availabilityStatus };
    } else {
      baseFilter.availabilityStatus = 'Available';
    }
  } else if (!isAdminScope) {
    baseFilter.availabilityStatus = 'Available';
  }

  if (isAdminScope) {
    if (approvalStatus && approvalStatus !== 'All') {
      if (!APPROVAL_STATUSES.includes(approvalStatus)) {
        throw new ApiError(
          400,
          `Invalid approvalStatus. Allowed: ${APPROVAL_STATUSES.join(', ')}`
        );
      }
      baseFilter.approvalStatus = approvalStatus;
    }
  } else {
    baseFilter.approvalStatus = 'Approved';
  }

  if (trimmedLocation.length > 0) {
    baseFilter.location = { $regex: escapeRegex(trimmedLocation), $options: 'i' };
  }

  const parsedMinPrice = parseOptionalNonNegativeNumber(minPrice, 'minPrice');
  const parsedMaxPrice = parseOptionalNonNegativeNumber(maxPrice, 'maxPrice');
  const parsedMinBedrooms = parseOptionalNonNegativeNumber(minBedrooms, 'minBedrooms', {
    integer: true,
  });
  const parsedMinBathrooms = parseOptionalNonNegativeNumber(minBathrooms, 'minBathrooms', {
    integer: true,
  });
  const parsedMinArea = parseOptionalNonNegativeNumber(minArea, 'minArea');
  const parsedMaxArea = parseOptionalNonNegativeNumber(maxArea, 'maxArea');

  if (parsedMinPrice !== null && parsedMinPrice > MAX_PRICE_FILTER) {
    throw new ApiError(400, "Query parameter 'minPrice' exceeds the allowed limit.");
  }
  if (parsedMaxPrice !== null && parsedMaxPrice > MAX_PRICE_FILTER) {
    throw new ApiError(400, "Query parameter 'maxPrice' exceeds the allowed limit.");
  }
  if (parsedMinPrice !== null && parsedMaxPrice !== null && parsedMinPrice > parsedMaxPrice) {
    throw new ApiError(400, "'minPrice' cannot be greater than 'maxPrice'.");
  }

  if (parsedMinBedrooms !== null && parsedMinBedrooms > MAX_ROOM_FILTER) {
    throw new ApiError(400, `Query parameter 'minBedrooms' cannot exceed ${MAX_ROOM_FILTER}.`);
  }
  if (parsedMinBathrooms !== null && parsedMinBathrooms > MAX_ROOM_FILTER) {
    throw new ApiError(400, `Query parameter 'minBathrooms' cannot exceed ${MAX_ROOM_FILTER}.`);
  }

  if (parsedMinArea !== null && parsedMinArea > MAX_AREA_FILTER) {
    throw new ApiError(400, `Query parameter 'minArea' cannot exceed ${MAX_AREA_FILTER}.`);
  }
  if (parsedMaxArea !== null && parsedMaxArea > MAX_AREA_FILTER) {
    throw new ApiError(400, `Query parameter 'maxArea' cannot exceed ${MAX_AREA_FILTER}.`);
  }
  if (parsedMinArea !== null && parsedMaxArea !== null && parsedMinArea > parsedMaxArea) {
    throw new ApiError(400, "'minArea' cannot be greater than 'maxArea'.");
  }

  if (parsedMinPrice !== null) {
    baseFilter.price = { ...baseFilter.price, $gte: parsedMinPrice };
  }
  if (parsedMaxPrice !== null) {
    baseFilter.price = { ...baseFilter.price, $lte: parsedMaxPrice };
  }
  if (parsedMinBedrooms !== null) {
    baseFilter.bedrooms = { $gte: parsedMinBedrooms };
  }
  if (parsedMinBathrooms !== null) {
    baseFilter.bathrooms = { $gte: parsedMinBathrooms };
  }
  if (parsedMinArea !== null) {
    baseFilter.areaSqFt = { ...baseFilter.areaSqFt, $gte: parsedMinArea };
  }
  if (parsedMaxArea !== null) {
    baseFilter.areaSqFt = { ...baseFilter.areaSqFt, $lte: parsedMaxArea };
  }

  const normalizedSort = SORT_MAP[sort] || sort === 'relevance' ? sort : 'newest';

  if (isAdminScope) {
    const payload = await runSearchAndPaginate({
      baseFilter,
      trimmedSearch,
      normalizedSort,
      skip,
      limit,
      projection: OWNER_LIST_PROJECTION,
      populateOwner: true,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      ...payload,
    });
    return;
  }

  const cacheKey = buildNormalizedCacheKey('properties:list', {
    search: trimmedSearch,
    location: trimmedLocation,
    propertyType: baseFilter.propertyType,
    listingType: baseFilter.listingType,
    availabilityStatus: availabilityStatus || 'Available',
    minPrice: parsedMinPrice,
    maxPrice: parsedMaxPrice,
    minBedrooms: parsedMinBedrooms,
    minBathrooms: parsedMinBathrooms,
    minArea: parsedMinArea,
    maxArea: parsedMaxArea,
    sort: normalizedSort,
    page,
    limit,
  });

  const { value: payload } = await propertyCache.getOrSet(
    cacheKey,
    () =>
      runSearchAndPaginate({
        baseFilter,
        trimmedSearch,
        normalizedSort,
        skip,
        limit,
        projection: PUBLIC_LIST_PROJECTION,
      }),
    30000
  );

  res.setHeader('Cache-Control', 'public, max-age=15');
  res.status(200).json({
    success: true,
    ...payload,
  });
});

export const getMyProperties = asyncHandler(async (req, res) => {
  const { approvalStatus, availabilityStatus } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 12,
    maxLimit: 50,
  });

  const filter = { createdBy: req.user._id };

  if (approvalStatus && approvalStatus !== 'All') {
    if (!APPROVAL_STATUSES.includes(approvalStatus)) {
      throw new ApiError(400, `Invalid approvalStatus. Allowed: ${APPROVAL_STATUSES.join(', ')}`);
    }
    filter.approvalStatus = approvalStatus;
  }

  if (availabilityStatus && availabilityStatus !== 'All') {
    if (!AVAILABILITY_STATUSES.includes(availabilityStatus)) {
      throw new ApiError(
        400,
        `Invalid availabilityStatus. Allowed: ${AVAILABILITY_STATUSES.join(', ')}`
      );
    }
    filter.availabilityStatus = availabilityStatus;
  }

  const [properties, total] = await Promise.all([
    Property.find(filter)
      .select(OWNER_LIST_PROJECTION)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    Property.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    success: true,
    properties,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getPropertyStats = asyncHandler(async (_req, res) => {
  const { value: stats } = await propertyCache.getOrSet(
    'properties:stats',
    async () => {
      const [aggregated] = await Property.aggregate([
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalProperties: { $sum: 1 },
                  availableCount: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ['$availabilityStatus', 'Available'] },
                            { $eq: ['$approvalStatus', 'Approved'] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  approvedCount: {
                    $sum: { $cond: [{ $eq: ['$approvalStatus', 'Approved'] }, 1, 0] },
                  },
                  pendingApprovalCount: {
                    $sum: { $cond: [{ $eq: ['$approvalStatus', 'Pending Approval'] }, 1, 0] },
                  },
                  rejectedCount: {
                    $sum: { $cond: [{ $eq: ['$approvalStatus', 'Rejected'] }, 1, 0] },
                  },
                  draftCount: {
                    $sum: { $cond: [{ $eq: ['$approvalStatus', 'Draft'] }, 1, 0] },
                  },
                  buyCount: {
                    $sum: { $cond: [{ $eq: ['$listingType', 'Buy'] }, 1, 0] },
                  },
                  rentCount: {
                    $sum: { $cond: [{ $eq: ['$listingType', 'Rent'] }, 1, 0] },
                  },
                  soldOrRentedCount: {
                    $sum: { $cond: [{ $in: ['$availabilityStatus', ['Sold', 'Rented']] }, 1, 0] },
                  },
                },
              },
            ],
            byType: [
              { $match: { approvalStatus: 'Approved', availabilityStatus: 'Available' } },
              { $group: { _id: '$propertyType', count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
          },
        },
      ]).option({ maxTimeMS: 5000 });

      const summary = aggregated?.summary?.[0] || {};
      const byType = aggregated?.byType || [];

      return {
        totalProperties: summary.totalProperties || 0,
        availableCount: summary.availableCount || 0,
        approvedCount: summary.approvedCount || 0,
        pendingApprovalCount: summary.pendingApprovalCount || 0,
        rejectedCount: summary.rejectedCount || 0,
        draftCount: summary.draftCount || 0,
        buyCount: summary.buyCount || 0,
        rentCount: summary.rentCount || 0,
        soldOrRentedCount: summary.soldOrRentedCount || 0,
        byType: byType.map((item) => ({ type: item._id, count: item.count })),
      };
    },
    60000
  );

  res.setHeader('Cache-Control', 'public, max-age=30');
  res.status(200).json({
    success: true,
    stats,
  });
});

export const getPropertyById = asyncHandler(async (req, res) => {
  const isAuthenticated = Boolean(req.user);

  if (!isAuthenticated) {
    const cacheKey = `properties:detail:${req.params.id}`;
    const { value: publicProperty } = await propertyCache.getOrSet(
      cacheKey,
      async () => {
        const doc = await Property.findById(req.params.id)
          .select('-__v -searchTokens -rejectionReason -reviewedBy -reviewedAt')
          .populate('createdBy', 'name')
          .maxTimeMS(5000)
          .lean();

        if (!doc || doc.approvalStatus !== 'Approved') {
          throw new ApiError(404, 'Property not found.');
        }

        return {
          ...doc,
          createdBy: doc.createdBy?.name ? { name: doc.createdBy.name } : null,
          isOwner: false,
        };
      },
      60000
    );

    res.setHeader('Cache-Control', 'public, max-age=15');
    res.status(200).json({
      success: true,
      property: publicProperty,
    });
    return;
  }

  const doc = await Property.findById(req.params.id)
    .select('-__v -searchTokens')
    .populate('createdBy', 'name')
    .maxTimeMS(5000)
    .lean();

  if (!doc) {
    throw new ApiError(404, 'Property not found.');
  }

  const ownerId = doc.createdBy?._id?.toString() || null;
  const requesterId = req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  const isOwner = Boolean(ownerId && ownerId === requesterId);

  if (doc.approvalStatus !== 'Approved' && !isAdmin && !isOwner) {
    throw new ApiError(404, 'Property not found.');
  }

  const sanitized = {
    ...doc,
    createdBy: doc.createdBy?.name ? { name: doc.createdBy.name } : null,
    isOwner,
  };

  if (!isAdmin && !isOwner) {
    delete sanitized.rejectionReason;
    delete sanitized.reviewedBy;
    delete sanitized.reviewedAt;
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    success: true,
    property: sanitized,
  });
});

export const createProperty = asyncHandler(async (req, res) => {
  const { isValid, errors, data } = validatePropertyPayload(req.body, { isUpdate: false });
  if (!isValid) {
    throw new ApiError(400, 'Please fix the property validation errors.', errors);
  }

  const isAdmin = req.user.role === 'admin';
  let resolvedApprovalStatus = isAdmin ? 'Approved' : 'Pending Approval';

  if (data.approvalStatus) {
    if (!isAdmin && (data.approvalStatus === 'Approved' || data.approvalStatus === 'Rejected')) {
      throw new ApiError(403, 'Only administrators can approve or reject property listings.');
    }
    resolvedApprovalStatus = data.approvalStatus;
  }

  const property = await Property.create({
    ...data,
    approvalStatus: resolvedApprovalStatus,
    rejectionReason: '',
    reviewedBy: resolvedApprovalStatus === 'Approved' ? req.user._id : null,
    reviewedAt: resolvedApprovalStatus === 'Approved' ? new Date() : null,
    createdBy: req.user._id,
  });

  invalidatePropertyCaches();

  res.status(201).json({
    success: true,
    message:
      resolvedApprovalStatus === 'Pending Approval'
        ? 'Property submitted for administrator approval.'
        : resolvedApprovalStatus === 'Draft'
        ? 'Property saved as draft.'
        : 'Property created and published successfully.',
    property,
  });
});

export const updateProperty = asyncHandler(async (req, res) => {
  const existing = await Property.findById(req.params.id)
    .select('title location description createdBy approvalStatus')
    .lean();

  if (!existing) {
    throw new ApiError(404, 'Property not found.');
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = existing.createdBy?.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner) {
    throw new ApiError(403, 'You do not have permission to edit this property.');
  }

  const { isValid, errors, data } = validatePropertyPayload(req.body, { isUpdate: true });
  if (!isValid) {
    throw new ApiError(400, 'Please fix the property validation errors.', errors);
  }

  if (Object.keys(data).length === 0) {
    throw new ApiError(400, 'No valid property fields provided for update.');
  }

  if (!isAdmin && (data.approvalStatus === 'Approved' || data.approvalStatus === 'Rejected')) {
    throw new ApiError(403, 'Only administrators can approve or reject property listings.');
  }

  const updatePayload = { ...data };

  if (!isAdmin) {
    // Non-admin edits cannot bypass admin approval
    updatePayload.approvalStatus =
      data.approvalStatus === 'Draft' ? 'Draft' : 'Pending Approval';
    updatePayload.rejectionReason = '';
    updatePayload.reviewedBy = null;
    updatePayload.reviewedAt = null;
  }

  if ('title' in data || 'location' in data || 'description' in data) {
    updatePayload.searchTokens = extractSearchTokens({
      title: data.title ?? existing.title,
      location: data.location ?? existing.location,
      description: data.description ?? existing.description,
    });
  }

  const property = await Property.findByIdAndUpdate(req.params.id, updatePayload, {
    returnDocument: 'after',
    runValidators: true,
  })
    .select('-__v -searchTokens')
    .populate('createdBy', 'name')
    .lean();

  if (!property) {
    throw new ApiError(404, 'Property not found.');
  }

  invalidatePropertyCaches(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Property updated successfully.',
    property: {
      ...property,
      createdBy: property.createdBy?.name ? { name: property.createdBy.name } : null,
      isOwner,
    },
  });
});

export const updatePropertyApproval = asyncHandler(async (req, res) => {
  const { approvalStatus, rejectionReason = '' } = req.body || {};

  if (!['Approved', 'Rejected', 'Pending Approval'].includes(approvalStatus)) {
    throw new ApiError(
      400,
      'Approval status must be Approved, Rejected, or Pending Approval.'
    );
  }

  const trimmedReason = typeof rejectionReason === 'string' ? rejectionReason.trim() : '';
  if (approvalStatus === 'Rejected' && trimmedReason.length < 5) {
    throw new ApiError(
      400,
      'Please provide a clear rejection reason (at least 5 characters).',
      { rejectionReason: 'Rejection reason must be at least 5 characters.' }
    );
  }
  if (trimmedReason.length > 500) {
    throw new ApiError(400, 'Rejection reason cannot exceed 500 characters.');
  }

  const property = await Property.findByIdAndUpdate(
    req.params.id,
    {
      approvalStatus,
      rejectionReason: approvalStatus === 'Rejected' ? trimmedReason : '',
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
    },
    { returnDocument: 'after', runValidators: true }
  )
    .select('-__v -searchTokens')
    .populate('createdBy', 'name')
    .lean();

  if (!property) {
    throw new ApiError(404, 'Property not found.');
  }

  invalidatePropertyCaches(req.params.id);

  res.status(200).json({
    success: true,
    message: `Property listing ${approvalStatus.toLowerCase()}.`,
    property: {
      ...property,
      createdBy: property.createdBy?.name ? { name: property.createdBy.name } : null,
    },
  });
});

export const deleteProperty = asyncHandler(async (req, res) => {
  const existing = await Property.findById(req.params.id).select('createdBy').lean();

  if (!existing) {
    throw new ApiError(404, 'Property not found.');
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = existing.createdBy?.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner) {
    throw new ApiError(403, 'You do not have permission to delete this property.');
  }

  await Property.findByIdAndDelete(req.params.id);
  await Promise.all([
    Favorite.deleteMany({ property: req.params.id }),
    Review.deleteMany({ property: req.params.id }),
    Enquiry.deleteMany({ property: req.params.id }),
    ImportedProperty.updateMany(
      { linkedPropertyId: req.params.id },
      { $set: { linkedPropertyId: null, linkedAt: null } }
    ),
  ]);

  invalidatePropertyCaches(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Property deleted successfully.',
  });
});
