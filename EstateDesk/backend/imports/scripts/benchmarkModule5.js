import '../../config/env.js';
import mongoose from 'mongoose';
import { performance } from 'node:perf_hooks';
import { createSyntheticSourceAdapter } from '../adapters/syntheticSourceAdapter.js';
import { syncSource } from '../services/propertySyncService.js';
import ImportedProperty from '../../models/ImportedProperty.js';
import PropertyHistory from '../../models/PropertyHistory.js';
import PropertyImportLog from '../../models/PropertyImportLog.js';
import PropertySource from '../../models/PropertySource.js';
import SyncLock from '../../models/SyncLock.js';

const ISOLATED_DB_URI =
  process.env.MODULE5_TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/estatedesk_module5_perf';

const summarizeExplain = (explainResult) => {
  const stats = explainResult?.executionStats || {};
  const stageTree = JSON.stringify(explainResult?.queryPlanner?.winningPlan || {});
  const hasCollScan = stageTree.includes('"COLLSCAN"');
  const hasIxScan = stageTree.includes('"IXSCAN"');
  const hasInMemorySort = stageTree.includes('"SORT"');
  return {
    plan: hasIxScan ? (hasInMemorySort ? 'IXSCAN + SORT' : 'IXSCAN') : hasCollScan ? 'COLLSCAN' : 'OTHER',
    inMemorySort: hasInMemorySort,
    executionTimeMillis: stats.executionTimeMillis ?? null,
    totalKeysExamined: stats.totalKeysExamined ?? 0,
    totalDocsExamined: stats.totalDocsExamined ?? 0,
    nReturned: stats.nReturned ?? 0,
  };
};

const buildBulkRecords = (count = 2500) => {
  const cities = ['Ahmedabad', 'Surat', 'Vadodara', 'Gandhinagar'];
  const localities = ['Bopal', 'Navrangpura', 'Sindhu Bhavan Road', 'Prahlad Nagar', 'Satellite'];
  const sources = [
    { sourceName: 'Synthetic Alpha', sourceSlug: 'syn_alpha' },
    { sourceName: 'Synthetic Beta', sourceSlug: 'syn_beta' },
    { sourceName: 'Synthetic Gamma', sourceSlug: 'syn_gamma' },
  ];
  const statuses = ['available', 'available', 'available', 'sold', 'rented', 'not_seen', 'removed', 'pending_verification'];
  const reviewStatuses = ['pending_review', 'approved', 'rejected'];
  const propTypes = ['Apartment', 'Villa', 'House', 'Commercial'];
  const listTypes = ['resale', 'new_project', 'rental'];

  const now = Date.now();
  const docs = [];

  for (let i = 0; i < count; i += 1) {
    const src = sources[i % sources.length];
    const city = cities[i % cities.length];
    const locality = localities[i % localities.length];
    const pType = propTypes[i % propTypes.length];
    const lType = listTypes[i % listTypes.length];
    const sourceStatus = statuses[i % statuses.length];
    const adminReviewStatus = reviewStatuses[i % reviewStatuses.length];
    const price = lType === 'rental' ? 25000 + (i % 80) * 1500 : 4500000 + (i % 150) * 350000;
    const bhk = 1 + (i % 5);
    const area = 750 + (i % 30) * 120;
    const ts = new Date(now - i * 60000);

    docs.push({
      sourceName: src.sourceName,
      sourceSlug: src.sourceSlug,
      sourceListingId: `perf-${i}`,
      sourceUrl: `https://perf-feed.example.com/${src.sourceSlug}/item-${i}`,
      sourceRecordKey: `${src.sourceSlug}:id:perf-${i}`,
      firstImportedAt: ts,
      lastImportedAt: ts,
      lastSeenAt: ts,
      lastCheckedAt: ts,
      lastSuccessfulSyncAt: ts,
      importStatus: 'imported',
      sourceStatus,
      adminReviewStatus,
      completenessScore: 88,
      normalized: {
        title: `${locality} ${pType} Residence #${i}`,
        description: `Synthetic benchmark property ${i} in ${locality}, ${city}.`,
        listingType: lType,
        propertyType: pType,
        estateDeskPropertyType: pType,
        estateDeskListingType: lType === 'rental' ? 'Rent' : 'Buy',
        location: { city, locality, address: `${locality}, ${city}` },
        specifications: {
          bhk,
          bathrooms: Math.max(1, bhk - 1),
          builtUpArea: area,
          carpetArea: Math.round(area * 0.78),
          normalizedAreaSqFt: area,
          amenities: ['Parking', 'Lift'],
        },
        pricing: {
          numericPriceInr: price,
          minPriceInr: price,
          maxPriceInr: price,
          originalDisplayPrice: `₹${price}`,
        },
        media: {
          mainImageUrl: `https://perf-feed.example.com/media/${i}.jpg`,
          galleryImageUrls: [`https://perf-feed.example.com/media/${i}.jpg`],
          floorPlanImageUrls: [],
        },
      },
      rawSourceData: { id: `perf-${i}` },
    });
  }
  return docs;
};

const run = async () => {
  await mongoose.connect(ISOLATED_DB_URI, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
  });

  if (!['estatedesk_module5_perf', 'estatedesk_module5_e2e'].includes(mongoose.connection.name)) {
    throw new Error(`Refusing to run benchmark on non-isolated database: ${mongoose.connection.name}`);
  }

  try {
    await mongoose.connection.dropDatabase();
    await Promise.all([
      ImportedProperty.syncIndexes(),
      PropertyHistory.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertySource.syncIndexes(),
      SyncLock.syncIndexes(),
    ]);

    const tSeed0 = performance.now();
    const bulkDocs = buildBulkRecords(2500);
    await ImportedProperty.insertMany(bulkDocs, { ordered: false });

    const sampleImported = await ImportedProperty.find().limit(500).select('_id sourceSlug sourceRecordKey').lean();
    const historyDocs = sampleImported.map((doc, idx) => ({
      importedProperty: doc._id,
      sourceSlug: doc.sourceSlug,
      sourceRecordKey: doc.sourceRecordKey,
      changeType: idx % 2 === 0 ? 'price_change' : 'source_status_change',
      fieldPath: idx % 2 === 0 ? 'normalized.pricing.numericPriceInr' : 'sourceStatus',
      previousValue: idx % 2 === 0 ? 8500000 : 'available',
      newValue: idx % 2 === 0 ? 8200000 : 'sold',
      origin: 'source_observation',
      importBatchId: `perf-batch-${idx % 10}`,
      changedAt: new Date(Date.now() - idx * 30000),
    }));
    await PropertyHistory.insertMany(historyDocs);

    const logDocs = Array.from({ length: 40 }, (_, i) => ({
      sourceName: i % 2 === 0 ? 'Synthetic Alpha' : 'Synthetic Beta',
      sourceSlug: i % 2 === 0 ? 'syn_alpha' : 'syn_beta',
      importBatchId: `perf-log-${i}`,
      executionId: `exec-${i}`,
      triggerType: 'manual_sync',
      mode: 'persistent',
      startedAt: new Date(Date.now() - i * 3600000),
      completedAt: new Date(Date.now() - i * 3600000 + 5000),
      discoveredCount: 500,
      insertedCount: 20,
      updatedCount: 15,
      failedCount: i % 5 === 0 ? 2 : 0,
      executionStatus: i % 5 === 0 ? 'partial' : 'completed',
    }));
    await PropertyImportLog.insertMany(logDocs);
    const seedMs = +(performance.now() - tSeed0).toFixed(2);

    // Explain plans + timed measurements
    const eLatest = summarizeExplain(
      await ImportedProperty.find({})
        .select('-rawSourceData')
        .sort({ lastImportedAt: -1, _id: -1 })
        .skip(0)
        .limit(12)
        .explain('executionStats')
    );

    const eLatestPage50 = summarizeExplain(
      await ImportedProperty.find({})
        .select('-rawSourceData')
        .sort({ lastImportedAt: -1, _id: -1 })
        .skip(600)
        .limit(12)
        .explain('executionStats')
    );

    const eBySource = summarizeExplain(
      await ImportedProperty.find({ sourceSlug: 'syn_alpha' })
        .select('-rawSourceData')
        .sort({ lastImportedAt: -1, _id: -1 })
        .limit(12)
        .explain('executionStats')
    );

    const eByReviewAndStatus = summarizeExplain(
      await ImportedProperty.find({ adminReviewStatus: 'pending_review', sourceStatus: 'available' })
        .select('-rawSourceData')
        .sort({ lastImportedAt: -1, _id: -1 })
        .limit(12)
        .explain('executionStats')
    );

    const eByPrice = summarizeExplain(
      await ImportedProperty.find({})
        .select('-rawSourceData')
        .sort({ 'normalized.pricing.numericPriceInr': -1, lastImportedAt: -1 })
        .limit(12)
        .explain('executionStats')
    );

    const eHistory = summarizeExplain(
      await PropertyHistory.find({}).sort({ changedAt: -1 }).limit(15).explain('executionStats')
    );

    const eLogs = summarizeExplain(
      await PropertyImportLog.find({}).sort({ startedAt: -1 }).limit(15).explain('executionStats')
    );

    // Measure actual aggregation + search timings
    const tAgg0 = performance.now();
    await ImportedProperty.aggregate([
      {
        $facet: {
          bySourceStatus: [{ $group: { _id: '$sourceStatus', count: { $sum: 1 } } }],
          byReviewStatus: [{ $group: { _id: '$adminReviewStatus', count: { $sum: 1 } } }],
          bySource: [
            {
              $group: {
                _id: '$sourceSlug',
                total: { $sum: 1 },
                available: { $sum: { $cond: [{ $eq: ['$sourceStatus', 'available'] }, 1, 0] } },
              },
            },
          ],
          totalCount: [{ $count: 'total' }],
        },
      },
    ]);
    const aggMs = +(performance.now() - tAgg0).toFixed(2);

    const tSearch0 = performance.now();
    await ImportedProperty.find({
      $or: [
        { 'normalized.title': /Navrangpura/i },
        { 'normalized.location.locality': /Navrangpura/i },
        { 'normalized.location.city': /Navrangpura/i },
        { sourceName: /Navrangpura/i },
      ],
    })
      .select('-rawSourceData')
      .sort({ lastImportedAt: -1 })
      .limit(12)
      .lean();
    const regexSearchMs = +(performance.now() - tSearch0).toFixed(2);

    // Measure multi-page sync throughput (300 records across 6 pages, pageSize=50) & memory delta
    const memBefore = process.memoryUsage();
    const multiPageRecords = Array.from({ length: 300 }, (_, i) => ({
      id: `MP-${i}`,
      url: `https://perf-feed.example.com/multi-sync/mp-${i}`,
      title: `Multi Page Perf Residence #${i}`,
      locality: 'Bopal',
      city: 'Ahmedabad',
      propertyType: 'Apartment',
      listingType: 'resale',
      priceInr: 7500000 + i * 50000,
      displayPrice: `₹${7500000 + i * 50000}`,
      bhk: 3,
      bathrooms: 3,
      builtUpAreaSqFt: 1650,
      rawStatus: 'Available',
    }));
    const multiAdapter = createSyntheticSourceAdapter({
      sourceName: 'Multi Page Perf Feed',
      sourceSlug: 'syn_multipage_perf',
      records: multiPageRecords,
      pageSize: 50,
    });

    const tSync0 = performance.now();
    const syncRes = await syncSource({
      sourceSlug: 'syn_multipage_perf',
      adapter: multiAdapter,
      options: { pageSize: 50 },
    });
    const syncMs = +(performance.now() - tSync0).toFixed(2);
    const memAfter = process.memoryUsage();

    console.log(
      JSON.stringify(
        {
          dataset: {
            importedProperties: await ImportedProperty.countDocuments(),
            historyEntries: await PropertyHistory.countDocuments(),
            importLogs: await PropertyImportLog.countDocuments(),
            seedMs,
          },
          explainPlans: {
            latestUnfilteredPage1: eLatest,
            latestUnfilteredPage50: eLatestPage50,
            bySourceSlug: eBySource,
            byReviewAndSourceStatus: eByReviewAndStatus,
            byPriceDesc: eByPrice,
            historyUnfiltered: eHistory,
            syncRunsUnfiltered: eLogs,
          },
          timingsMs: {
            overviewFacetAggregation2500: aggMs,
            keywordRegexSearch2500: regexSearchMs,
            multiPageSync300Records6Pages: syncMs,
            syncInserted: syncRes.summary.insertedCount,
          },
          memoryMb: {
            heapUsedBefore: +(memBefore.heapUsed / 1024 / 1024).toFixed(2),
            heapUsedAfter: +(memAfter.heapUsed / 1024 / 1024).toFixed(2),
            rssAfter: +(memAfter.rss / 1024 / 1024).toFixed(2),
          },
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
};

run().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
