import mongoose from 'mongoose';
import { getRegisteredAdapter, listRegisteredAdapters } from '../imports/adapters/adapterRegistry.js';
import { runVitalSpaceDryRunImport } from '../imports/adapters/vitalSpaceAdapter.js';
import { recordPropertyHistoryEntries } from '../imports/services/propertyHistoryService.js';
import { importPropertyBatch } from '../imports/services/propertyImportService.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import { getSyncLockStatus, listSyncLocks } from '../imports/services/syncLockService.js';
import { syncSchedulerService } from '../imports/services/syncSchedulerService.js';
import ImportedProperty, {
  ADMIN_REVIEW_STATUSES,
  SOURCE_STATUSES,
} from '../models/ImportedProperty.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import PropertyHistory, {
  HISTORY_CHANGE_TYPES,
  HISTORY_ORIGINS,
} from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { invalidatePropertyCaches } from '../utils/cache.js';
import { parsePaginationParams } from '../utils/pagination.js';
import { validatePropertyPayload } from '../utils/validators.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getImportSources = asyncHandler(async (_req, res) => {
  const sources = await PropertySource.find().sort({ updatedAt: -1 }).lean();
  res.status(200).json({
    success: true,
    sources,
  });
});

export const getImportLogs = asyncHandler(async (req, res) => {
  const { sourceSlug } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = {};
  if (sourceSlug && sourceSlug !== 'All') {
    filter.sourceSlug = String(sourceSlug).trim().toLowerCase();
  }

  const [logs, total] = await Promise.all([
    PropertyImportLog.find(filter)
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    PropertyImportLog.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.status(200).json({
    success: true,
    logs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getImportedProperties = asyncHandler(async (req, res) => {
  const {
    adminReviewStatus,
    sourceStatus,
    sourceSlug,
    propertyType,
    listingType,
    sortBy = 'latest_import',
    search,
  } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = {};

  if (adminReviewStatus && adminReviewStatus !== 'All') {
    if (!ADMIN_REVIEW_STATUSES.includes(adminReviewStatus)) {
      throw new ApiError(
        400,
        `Invalid adminReviewStatus. Allowed: ${ADMIN_REVIEW_STATUSES.join(', ')}`
      );
    }
    filter.adminReviewStatus = adminReviewStatus;
  }

  if (sourceStatus && sourceStatus !== 'All') {
    if (!SOURCE_STATUSES.includes(sourceStatus)) {
      throw new ApiError(400, `Invalid sourceStatus. Allowed: ${SOURCE_STATUSES.join(', ')}`);
    }
    filter.sourceStatus = sourceStatus;
  }

  if (sourceSlug && sourceSlug !== 'All') {
    filter.sourceSlug = String(sourceSlug).trim().toLowerCase();
  }

  if (propertyType && propertyType !== 'All') {
    const allowedPropertyTypes = ['Apartment', 'Villa', 'House', 'Commercial'];
    if (!allowedPropertyTypes.includes(propertyType)) {
      throw new ApiError(400, `Invalid propertyType. Allowed: ${allowedPropertyTypes.join(', ')}`);
    }
    filter['normalized.estateDeskPropertyType'] = propertyType;
  }

  if (listingType && listingType !== 'All') {
    const trimmedListing = String(listingType).trim();
    if (['Buy', 'Rent'].includes(trimmedListing)) {
      filter['normalized.estateDeskListingType'] = trimmedListing;
    } else if (['resale', 'new_project', 'rental', 'other'].includes(trimmedListing)) {
      filter['normalized.listingType'] = trimmedListing;
    } else {
      throw new ApiError(400, 'Invalid listingType filter.');
    }
  }

  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  if (trimmedSearch.length > 100) {
    throw new ApiError(400, 'Search query cannot exceed 100 characters.');
  }
  if (trimmedSearch.length > 0) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [
      { 'normalized.title': regex },
      { 'normalized.location.locality': regex },
      { 'normalized.location.city': regex },
      { sourceName: regex },
      { sourceSlug: regex },
      { sourceListingId: regex },
    ];
  }

  const sortMap = {
    latest_import: { lastImportedAt: -1, _id: -1 },
    price_asc: { 'normalized.pricing.numericPriceInr': 1, lastImportedAt: -1 },
    price_desc: { 'normalized.pricing.numericPriceInr': -1, lastImportedAt: -1 },
    last_seen: { lastSeenAt: -1, lastImportedAt: -1 },
    title_asc: { 'normalized.title': 1, _id: 1 },
  };
  const resolvedSort = sortMap[sortBy] || sortMap.latest_import;

  const [properties, total] = await Promise.all([
    ImportedProperty.find(filter)
      .select('-rawSourceData')
      .sort(resolvedSort)
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    ImportedProperty.countDocuments(filter).maxTimeMS(5000),
  ]);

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

export const getImportedPropertyById = asyncHandler(async (req, res) => {
  const doc = await ImportedProperty.findById(req.params.id)
    .populate('linkedPropertyId', 'title price location approvalStatus availabilityStatus')
    .populate('reviewedBy', 'name email')
    .maxTimeMS(5000)
    .lean();

  if (!doc) {
    throw new ApiError(404, 'Imported property record not found.');
  }

  const history = await PropertyHistory.find({ importedProperty: doc._id })
    .sort({ changedAt: -1 })
    .limit(100)
    .maxTimeMS(5000)
    .lean();

  res.status(200).json({
    success: true,
    importedProperty: doc,
    history,
  });
});

export const submitImportBatch = asyncHandler(async (req, res) => {
  const {
    sourceName,
    sourceBaseUrl,
    records,
    dryRun = true,
    scanSucceeded = false,
    seenRecordKeys = null,
    failedObservations = [],
  } = req.body || {};

  const result = await importPropertyBatch({
    sourceName,
    sourceBaseUrl,
    records,
    dryRun: Boolean(dryRun),
    triggeredBy: req.user._id,
    scanSucceeded: Boolean(scanSucceeded),
    seenRecordKeys,
    failedObservations,
  });

  res.status(dryRun ? 200 : 201).json({
    success: true,
    importResult: result,
  });
});

export const triggerVitalSpaceDryRun = asyncHandler(async (req, res) => {
  const result = await runVitalSpaceDryRunImport({
    triggeredBy: req.user._id,
    dryRun: true,
  });

  res.status(200).json({
    success: true,
    importResult: result,
  });
});

export const reviewImportedProperty = asyncHandler(async (req, res) => {
  const { adminReviewStatus, rejectionReason = '' } = req.body || {};
  if (!['approved', 'rejected', 'pending_review'].includes(adminReviewStatus)) {
    throw new ApiError(
      400,
      'adminReviewStatus must be one of: approved, rejected, pending_review.'
    );
  }

  const trimmedReason = typeof rejectionReason === 'string' ? rejectionReason.trim() : '';
  if (trimmedReason.length > 500) {
    throw new ApiError(400, 'Rejection reason cannot exceed 500 characters.');
  }

  const doc = await ImportedProperty.findById(req.params.id);
  if (!doc) {
    throw new ApiError(404, 'Imported property record not found.');
  }

  const prevReviewStatus = doc.adminReviewStatus;
  doc.adminReviewStatus = adminReviewStatus;
  doc.adminReviewReason = adminReviewStatus === 'rejected' ? trimmedReason : '';
  doc.reviewedBy = req.user._id;
  doc.reviewedAt = new Date();
  await doc.save();

  if (prevReviewStatus !== adminReviewStatus) {
    await recordPropertyHistoryEntries({
      importedProperty: doc,
      changes: [
        {
          changeType: 'admin_review_change',
          fieldPath: 'adminReviewStatus',
          previousValue: prevReviewStatus,
          newValue: adminReviewStatus,
        },
      ],
      origin: 'admin',
      changedBy: req.user._id,
      note: trimmedReason || `Admin updated review status to ${adminReviewStatus}.`,
    });
  }

  res.status(200).json({
    success: true,
    message: `Imported record marked as ${adminReviewStatus}.`,
    importedProperty: doc,
  });
});

export const confirmImportedPropertyStatus = asyncHandler(async (req, res) => {
  const { sourceStatus, note = '', confirm } = req.body || {};
  const ALLOWED_MANUAL_STATUSES = ['available', 'sold', 'rented', 'removed'];

  if (confirm !== true) {
    throw new ApiError(400, 'Explicit confirmation (confirm: true) is required for manual status updates.');
  }

  if (!ALLOWED_MANUAL_STATUSES.includes(sourceStatus)) {
    throw new ApiError(
      400,
      `sourceStatus must be one of: ${ALLOWED_MANUAL_STATUSES.join(', ')}.`
    );
  }

  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  if (trimmedNote.length > 400) {
    throw new ApiError(400, 'Status verification note cannot exceed 400 characters.');
  }

  const doc = await ImportedProperty.findById(req.params.id);
  if (!doc) {
    throw new ApiError(404, 'Imported property record not found.');
  }

  const prevStatus = doc.sourceStatus;
  const now = new Date();
  doc.sourceStatus = sourceStatus;
  doc.lastCheckedAt = now;
  if (sourceStatus === 'available') {
    doc.consecutiveMissingScans = 0;
    doc.firstMissingAt = null;
    doc.lastImportError = null;
    if (doc.importStatus === 'pending_verification') {
      doc.importStatus = 'updated';
    }
  }
  await doc.save();

  if (prevStatus !== sourceStatus) {
    await recordPropertyHistoryEntries({
      importedProperty: doc,
      changes: [
        {
          changeType: 'source_status_change',
          fieldPath: 'sourceStatus',
          previousValue: prevStatus,
          newValue: sourceStatus,
        },
      ],
      origin: 'admin',
      changedBy: req.user._id,
      note:
        trimmedNote ||
        `Admin manually verified availability transition from ${prevStatus} to ${sourceStatus}.`,
      changedAt: now,
    });
  }

  res.status(200).json({
    success: true,
    message: `Imported listing status confirmed as ${sourceStatus}.`,
    importedProperty: doc,
  });
});

export const linkOrPublishImportedProperty = asyncHandler(async (req, res) => {
  const { existingPropertyId = null, createNewProperty = false, overrides = {} } = req.body || {};

  const importedDoc = await ImportedProperty.findById(req.params.id);
  if (!importedDoc) {
    throw new ApiError(404, 'Imported property record not found.');
  }

  if (importedDoc.adminReviewStatus !== 'approved') {
    throw new ApiError(
      400,
      'Imported record must be approved by an administrator before linking or publishing to EstateDesk.'
    );
  }

  let linkedProperty;

  if (existingPropertyId) {
    if (!mongoose.Types.ObjectId.isValid(String(existingPropertyId))) {
      throw new ApiError(400, 'Invalid existingPropertyId.');
    }
    linkedProperty = await Property.findById(existingPropertyId);
    if (!linkedProperty) {
      throw new ApiError(404, 'Target EstateDesk property listing not found.');
    }
  } else if (createNewProperty) {
    const norm = importedDoc.normalized;
    const sourceCfg = await PropertySource.findOne({ sourceSlug: importedDoc.sourceSlug }).lean();
    let regAdapter = null;
    try {
      regAdapter = getRegisteredAdapter(importedDoc.sourceSlug);
    } catch {
      regAdapter = null;
    }
    const fieldPerms =
      sourceCfg?.authorization?.fieldPermissions || regAdapter?.authorization?.fieldPermissions || {};
    const canPublishDesc = fieldPerms.publishDescription !== false;
    const canPublishImages = fieldPerms.publishImageReferences !== false;
    const requiresAttribution = fieldPerms.requireSourceAttribution !== false;

    if (!canPublishImages && !overrides.imageUrl) {
      throw new ApiError(
        400,
        'Partner license prohibits publishing external image references; provide an authorized overrides.imageUrl to publish.'
      );
    }

    const attributionSuffix = requiresAttribution
      ? ` (Source: ${importedDoc.sourceName})`
      : '';
    const safeDefaultDesc = `${norm.title} located in ${
      [norm.location?.locality, norm.location?.city].filter(Boolean).join(', ') || 'India'
    }.${attributionSuffix}`;

    const candidatePayload = {
      title: overrides.title ?? norm.title,
      description: overrides.description ?? (canPublishDesc ? norm.description || safeDefaultDesc : safeDefaultDesc),
      price: overrides.price ?? norm.pricing?.numericPriceInr ?? norm.pricing?.minPriceInr,
      propertyType: overrides.propertyType ?? norm.estateDeskPropertyType ?? 'Apartment',
      listingType: overrides.listingType ?? norm.estateDeskListingType ?? 'Buy',
      location:
        overrides.location ??
        ([norm.location?.locality, norm.location?.city].filter(Boolean).join(', ') || 'Ahmedabad'),
      bedrooms: overrides.bedrooms ?? Math.floor(norm.specifications?.bhk ?? 2),
      bathrooms: overrides.bathrooms ?? norm.specifications?.bathrooms ?? 2,
      areaSqFt:
        overrides.areaSqFt ??
        norm.specifications?.normalizedAreaSqFt ??
        norm.specifications?.areaValue ??
        1000,
      imageUrl: overrides.imageUrl ?? (canPublishImages ? norm.media?.mainImageUrl : null),
      galleryImages: canPublishImages
        ? (norm.media?.galleryImageUrls || []).slice(0, 10).map((url) => ({ url, caption: '' }))
        : [],
      floorPlanImages: canPublishImages
        ? (norm.media?.floorPlanImageUrls || []).slice(0, 5).map((url) => ({ url, caption: '' }))
        : [],
      amenities: (norm.specifications?.amenities || []).slice(0, 20),
      availabilityStatus:
        importedDoc.sourceStatus === 'sold'
          ? 'Sold'
          : importedDoc.sourceStatus === 'rented'
          ? 'Rented'
          : 'Available',
    };

    const { isValid, errors, data } = validatePropertyPayload(candidatePayload, {
      isUpdate: false,
    });
    if (!isValid) {
      throw new ApiError(
        400,
        'Imported record is missing required fields for EstateDesk Property creation.',
        errors
      );
    }

    linkedProperty = await Property.create({
      ...data,
      searchTokens: extractSearchTokens(data),
      approvalStatus: 'Approved',
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
      createdBy: req.user._id,
    });

    invalidatePropertyCaches();
  } else {
    throw new ApiError(
      400,
      'Provide either existingPropertyId or createNewProperty: true to link this record.'
    );
  }

  const prevLinked = importedDoc.linkedPropertyId;
  importedDoc.linkedPropertyId = linkedProperty._id;
  importedDoc.linkedAt = new Date();
  await importedDoc.save();

  await recordPropertyHistoryEntries({
    importedProperty: importedDoc,
    changes: [
      {
        changeType: 'admin_review_change',
        fieldPath: 'linkedPropertyId',
        previousValue: prevLinked ? prevLinked.toString() : null,
        newValue: linkedProperty._id.toString(),
      },
    ],
    origin: 'admin',
    changedBy: req.user._id,
    note: createNewProperty
      ? 'Created and linked new EstateDesk property after admin approval.'
      : 'Linked approved imported record to existing EstateDesk property.',
  });

  res.status(200).json({
    success: true,
    message: 'Imported property linked successfully.',
    importedProperty: importedDoc,
    linkedProperty,
  });
});

export const getSyncSystemStatus = asyncHandler(async (_req, res) => {
  const [
    sources,
    locks,
    overviewAgg,
    recentRuns,
    recentActivity,
    recentPriceChanges,
  ] = await Promise.all([
    PropertySource.find().sort({ updatedAt: -1 }).lean(),
    listSyncLocks(),
    ImportedProperty.aggregate([
      {
        $facet: {
          bySourceStatus: [{ $group: { _id: '$sourceStatus', count: { $sum: 1 } } }],
          byReviewStatus: [{ $group: { _id: '$adminReviewStatus', count: { $sum: 1 } } }],
          bySource: [
            {
              $group: {
                _id: '$sourceSlug',
                sourceName: { $first: '$sourceName' },
                total: { $sum: 1 },
                available: {
                  $sum: { $cond: [{ $eq: ['$sourceStatus', 'available'] }, 1, 0] },
                },
                pendingReview: {
                  $sum: { $cond: [{ $eq: ['$adminReviewStatus', 'pending_review'] }, 1, 0] },
                },
                pendingVerification: {
                  $sum: { $cond: [{ $eq: ['$sourceStatus', 'pending_verification'] }, 1, 0] },
                },
              },
            },
            { $sort: { total: -1 } },
          ],
          totalCount: [{ $count: 'total' }],
          qualitySummary: [
            {
              $group: {
                _id: null,
                high: { $sum: { $cond: [{ $gte: ['$completenessScore', 80] }, 1, 0] } },
                medium: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $gte: ['$completenessScore', 50] },
                          { $lt: ['$completenessScore', 80] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                low: { $sum: { $cond: [{ $lt: ['$completenessScore', 50] }, 1, 0] } },
                avgScore: { $avg: '$completenessScore' },
              },
            },
          ],
        },
      },
    ]),
    PropertyImportLog.find().sort({ startedAt: -1 }).limit(6).maxTimeMS(5000).lean(),
    PropertyImportLog.aggregate([
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$startedAt' },
          },
          runs: { $sum: 1 },
          discovered: { $sum: '$discoveredCount' },
          inserted: { $sum: '$insertedCount' },
          updated: { $sum: '$updatedCount' },
          failed: { $sum: '$failedCount' },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 10 },
      { $sort: { _id: 1 } },
    ]),
    PropertyHistory.find({
      changeType: 'price_change',
      fieldPath: 'normalized.pricing.numericPriceInr',
    })
      .sort({ changedAt: -1 })
      .limit(8)
      .populate('importedProperty', 'normalized.title sourceName sourceSlug normalized.location.locality normalized.location.city')
      .maxTimeMS(5000)
      .lean(),
  ]);

  const facet = overviewAgg[0] || {};
  const countsByStatus = Object.fromEntries(SOURCE_STATUSES.map((s) => [s, 0]));
  for (const row of facet.bySourceStatus || []) {
    if (row?._id && countsByStatus[row._id] !== undefined) {
      countsByStatus[row._id] = row.count;
    }
  }

  const countsByReviewStatus = Object.fromEntries(ADMIN_REVIEW_STATUSES.map((s) => [s, 0]));
  for (const row of facet.byReviewStatus || []) {
    if (row?._id && countsByReviewStatus[row._id] !== undefined) {
      countsByReviewStatus[row._id] = row.count;
    }
  }

  const totalImportedProperties = facet.totalCount?.[0]?.total || 0;
  const activeSourcesCount = sources.filter((s) => s.enabled).length;

  const qualityRow = facet.qualitySummary?.[0] || {};

  res.status(200).json({
    success: true,
    scheduler: syncSchedulerService.getStatus(),
    adapters: listRegisteredAdapters(),
    sources,
    locks,
    totalImportedProperties,
    activeSourcesCount,
    countsByStatus,
    countsByReviewStatus,
    dataQualityDistribution: {
      high: qualityRow.high || 0,
      medium: qualityRow.medium || 0,
      low: qualityRow.low || 0,
      averageScore: qualityRow.avgScore ? Math.round(qualityRow.avgScore) : 0,
    },
    sourceBreakdown: (facet.bySource || []).map((row) => ({
      sourceSlug: row._id,
      sourceName: row.sourceName,
      total: row.total,
      available: row.available,
      pendingReview: row.pendingReview,
      pendingVerification: row.pendingVerification,
    })),
    recentRuns,
    recentActivity: recentActivity.map((item) => ({
      date: item._id,
      runs: item.runs,
      discovered: item.discovered,
      inserted: item.inserted,
      updated: item.updated,
      failed: item.failed,
    })),
    recentPriceChanges,
  });
});

export const getSyncRuns = asyncHandler(async (req, res) => {
  const { sourceSlug, executionStatus, triggerType, statusGroup } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = {};
  if (sourceSlug && sourceSlug !== 'All') {
    filter.sourceSlug = String(sourceSlug).trim().toLowerCase();
  }
  if (statusGroup === 'attention') {
    filter.$or = [
      { executionStatus: { $in: ['failed', 'partial', 'recovered_interrupted'] } },
      { failedCount: { $gt: 0 } },
      { duplicateCount: { $gt: 0 } },
      { 'errorSummaries.0': { $exists: true } },
    ];
  } else if (executionStatus && executionStatus !== 'All') {
    filter.executionStatus = String(executionStatus).trim();
  }
  if (triggerType && triggerType !== 'All') {
    filter.triggerType = String(triggerType).trim();
  }

  const [runs, total] = await Promise.all([
    PropertyImportLog.find(filter)
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    PropertyImportLog.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.status(200).json({
    success: true,
    runs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getSourceSyncStatus = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const [source, lockStatus, recentRuns, breakdown] = await Promise.all([
    PropertySource.findOne({ sourceSlug: slug }).lean(),
    getSyncLockStatus(slug),
    PropertyImportLog.find({ sourceSlug: slug }).sort({ startedAt: -1 }).limit(5).lean(),
    ImportedProperty.aggregate([
      { $match: { sourceSlug: slug } },
      { $group: { _id: '$sourceStatus', count: { $sum: 1 } } },
    ]),
  ]);

  const registered = listRegisteredAdapters().find((a) => a.sourceSlug === slug);
  if (!source && !registered) {
    throw new ApiError(404, `Property source "${slug}" not found.`);
  }

  const countsByStatus = Object.fromEntries(SOURCE_STATUSES.map((s) => [s, 0]));
  for (const row of breakdown) {
    if (row?._id && countsByStatus[row._id] !== undefined) {
      countsByStatus[row._id] = row.count;
    }
  }

  res.status(200).json({
    success: true,
    source: source || null,
    adapter: registered || null,
    lockStatus,
    recentRuns,
    countsByStatus,
  });
});

export const triggerSourceSync = asyncHandler(async (req, res) => {
  const {
    sourceSlug,
    dryRun = false,
    scenario,
    pageSize,
    failAtPage,
    failDetailIds,
    confirmedEmptyBySource,
    records,
    updatedSince,
    lockTtlMs,
  } = req.body || {};

  if (!sourceSlug || typeof sourceSlug !== 'string') {
    throw new ApiError(400, 'sourceSlug is required to trigger synchronization.');
  }

  const normalizedSlug = sourceSlug.trim().toLowerCase();
  const options = {};
  const registeredAdapter = getRegisteredAdapter(normalizedSlug);

  if (
    registeredAdapter?.integrationType === 'partner_api' ||
    registeredAdapter?.integrationType === 'json_feed'
  ) {
    if (updatedSince !== undefined && updatedSince !== null && updatedSince !== '') {
      const parsedDate = new Date(updatedSince);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new ApiError(400, 'updatedSince must be a valid ISO-8601 date string.');
      }
      options.updatedSince = parsedDate.toISOString();
    }
    if (pageSize !== undefined) {
      const parsedPageSize = Number(pageSize);
      if (!Number.isInteger(parsedPageSize) || parsedPageSize < 1 || parsedPageSize > 100) {
        throw new ApiError(400, 'pageSize must be an integer between 1 and 100.');
      }
      options.pageSize = parsedPageSize;
    }
  }

  if (normalizedSlug === 'synthetic_test') {
    const allowedScenarios = new Set([
      'complete',
      'partial',
      'failed',
      'empty_suspicious',
      'detail_timeout',
    ]);
    if (scenario !== undefined) {
      if (!allowedScenarios.has(scenario)) {
        throw new ApiError(400, 'Invalid synthetic test scenario.');
      }
      options.scenario = scenario;
    }
    if (pageSize !== undefined) {
      const parsedPageSize = Number(pageSize);
      if (!Number.isInteger(parsedPageSize) || parsedPageSize < 1 || parsedPageSize > 50) {
        throw new ApiError(400, 'pageSize must be an integer between 1 and 50.');
      }
      options.pageSize = parsedPageSize;
    }
    if (failAtPage !== undefined) {
      const parsedFailPage = Number(failAtPage);
      if (!Number.isInteger(parsedFailPage) || parsedFailPage < 1) {
        throw new ApiError(400, 'failAtPage must be a positive integer.');
      }
      options.failAtPage = parsedFailPage;
    }
    if (Array.isArray(failDetailIds)) {
      options.failDetailIds = failDetailIds.slice(0, 20).map((id) => String(id));
    }
    if (confirmedEmptyBySource !== undefined) {
      options.confirmedEmptyBySource = Boolean(confirmedEmptyBySource);
    }
    if (Array.isArray(records)) {
      if (records.length > 100) {
        throw new ApiError(400, 'Synthetic trigger records cannot exceed 100 items.');
      }
      options.records = records;
    }
  }

  const result = await syncSource({
    sourceSlug: normalizedSlug,
    triggeredBy: req.user._id,
    triggerType: dryRun ? 'dry_run_poc' : 'manual_sync',
    dryRun: Boolean(dryRun),
    options,
    lockTtlMs,
  });

  if (result.skipped && result.reason === 'lock_held') {
    return res.status(409).json({
      success: false,
      message: 'Synchronization skipped because another execution holds the active source lock.',
      result,
    });
  }

  res.status(200).json({
    success: true,
    result,
  });
});

export const updateSourceScheduleConfig = asyncHandler(async (req, res) => {
  const {
    scheduleEnabled,
    syncIntervalMinutes,
    removalThresholdScans,
    removalVerificationWindowHours,
  } = req.body || {};

  const updatedSource = await syncSchedulerService.updateSourceSchedule({
    sourceSlug: req.params.slug,
    scheduleEnabled,
    syncIntervalMinutes,
    removalThresholdScans,
    removalVerificationWindowHours,
  });

  res.status(200).json({
    success: true,
    source: updatedSource,
  });
});

export const getImportHistory = asyncHandler(async (req, res) => {
  const {
    sourceSlug,
    changeType,
    origin,
    sourceRecordKey,
    importedPropertyId,
    dateFrom,
    dateTo,
    search,
  } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 20,
    maxLimit: 100,
  });

  const filter = {};
  if (sourceSlug && sourceSlug !== 'All') {
    filter.sourceSlug = String(sourceSlug).trim().toLowerCase();
  }
  if (changeType && changeType !== 'All') {
    if (!HISTORY_CHANGE_TYPES.includes(changeType)) {
      throw new ApiError(400, `Invalid changeType. Allowed: ${HISTORY_CHANGE_TYPES.join(', ')}`);
    }
    filter.changeType = changeType;
  }
  if (origin && origin !== 'All') {
    if (!HISTORY_ORIGINS.includes(origin)) {
      throw new ApiError(400, `Invalid origin. Allowed: ${HISTORY_ORIGINS.join(', ')}`);
    }
    filter.origin = origin;
  }
  if (sourceRecordKey) {
    filter.sourceRecordKey = String(sourceRecordKey).trim();
  }
  if (importedPropertyId) {
    if (!mongoose.Types.ObjectId.isValid(importedPropertyId)) {
      throw new ApiError(400, 'Invalid importedPropertyId.');
    }
    filter.importedProperty = importedPropertyId;
  }
  if (dateFrom || dateTo) {
    filter.changedAt = {};
    if (dateFrom) {
      const fromDate = new Date(dateFrom);
      if (Number.isNaN(fromDate.getTime())) {
        throw new ApiError(400, 'Invalid dateFrom format.');
      }
      filter.changedAt.$gte = fromDate;
    }
    if (dateTo) {
      const toDate = new Date(dateTo);
      if (Number.isNaN(toDate.getTime())) {
        throw new ApiError(400, 'Invalid dateTo format.');
      }
      toDate.setHours(23, 59, 59, 999);
      filter.changedAt.$lte = toDate;
    }
  }

  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  if (trimmedSearch.length > 100) {
    throw new ApiError(400, 'Search query cannot exceed 100 characters.');
  }
  if (trimmedSearch.length > 0) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    const matchingPropertyIds = await ImportedProperty.find({
      $or: [{ 'normalized.title': regex }, { sourceRecordKey: regex }],
    })
      .select('_id')
      .limit(100)
      .lean();
    const idList = matchingPropertyIds.map((p) => p._id);
    filter.$or = [
      { sourceRecordKey: regex },
      { importBatchId: regex },
      ...(idList.length > 0 ? [{ importedProperty: { $in: idList } }] : []),
    ];
  }

  const [history, total] = await Promise.all([
    PropertyHistory.find(filter)
      .sort({ changedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate(
        'importedProperty',
        'normalized.title sourceName sourceSlug normalized.location.locality normalized.location.city'
      )
      .populate('changedBy', 'name email')
      .maxTimeMS(5000)
      .lean(),
    PropertyHistory.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.status(200).json({
    success: true,
    history,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getPendingVerificationProperties = asyncHandler(async (req, res) => {
  const { sourceSlug } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = { sourceStatus: 'pending_verification' };
  if (sourceSlug && sourceSlug !== 'All') {
    filter.sourceSlug = String(sourceSlug).trim().toLowerCase();
  }

  const [properties, total] = await Promise.all([
    ImportedProperty.find(filter)
      .sort({ lastCheckedAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('-rawSourceData')
      .maxTimeMS(5000)
      .lean(),
    ImportedProperty.countDocuments(filter).maxTimeMS(5000),
  ]);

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
