import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { runVitalSpaceDryRunImport } from '../imports/adapters/vitalSpaceAdapter.js';
import { importPropertyBatch } from '../imports/services/propertyImportService.js';
import { normalizeSourceUrl } from '../imports/utils/normalizeSourceUrl.js';
import { generateSourceRecordKey } from '../imports/utils/sourceRecordKey.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Session from '../models/Session.js';

const loginAs = async (baseUrl, email, password) => {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  const cookies = res.headers.getSetCookie();
  const accessPair = cookies.find((c) => c.startsWith(`${env.accessCookieName}=`)).split(';')[0];
  const csrfPair = cookies.find((c) => c.startsWith(`${env.csrfCookieName}=`)).split(';')[0];
  return {
    user: body.user,
    csrfToken: body.csrfToken,
    cookieHeader: `${accessPair}; ${csrfPair}`,
  };
};

const TEST_SOURCE_SLUGS = [
  'synthetic_portal_a',
  'synthetic_portal_b',
  'synthetic_status_src',
  'vital_space',
];

const buildSyntheticRecord = (overrides = {}) => ({
  title: 'Sapphire Sky Heights',
  description: 'Synthetic test residence in Bopal, Ahmedabad with generous daylighting.',
  listingType: 'resale',
  propertyType: 'Flat',
  location: {
    city: 'Ahmedabad',
    locality: 'Bopal',
    projectOrSocietyName: 'Sapphire Sky Heights',
    address: 'Plot 14, South Bopal Main Road, Ahmedabad, 380058',
    pincode: '380058',
  },
  specifications: {
    bhk: 3,
    bathrooms: 3,
    balconies: 2,
    areaValue: 1850,
    areaUnit: 'Sq-ft',
    normalizedAreaSqFt: 1850,
    furnishingStatus: 'Semi Furnished',
    possessionOrAvailability: 'Ready to Move',
    amenities: ['Security', 'Covered Parking'],
  },
  pricing: {
    originalDisplayPrice: '₹92.00 Lac',
    numericPriceInr: 9200000,
    minPriceInr: 9200000,
    maxPriceInr: 9200000,
    priceOnRequest: false,
    maintenanceCharges: '₹2,500/ Monthly',
  },
  media: {
    mainImageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
    galleryImageUrls: [
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
    ],
    floorPlanImageUrls: [],
  },
  source: {
    sourceName: 'Synthetic Portal A',
    originalListingUrl: 'https://synthetic-a.example.com/listings/sapphire-101',
    sourceListingId: 'SYN-101',
  },
  ...overrides,
});

describe('Module 2: Property Import Database & Data Management System', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;
  const createdEstateDeskPropertyIds = [];

  const cleanupTestImportData = async () => {
    await Promise.all([
      ImportedProperty.deleteMany({ sourceSlug: { $in: TEST_SOURCE_SLUGS } }),
      PropertyHistory.deleteMany({ sourceSlug: { $in: TEST_SOURCE_SLUGS } }),
      PropertyImportLog.deleteMany({ sourceSlug: { $in: TEST_SOURCE_SLUGS } }),
      PropertySource.deleteMany({ sourceSlug: { $in: TEST_SOURCE_SLUGS } }),
    ]);
  };

  before(async () => {
    await connectDB();
    await Promise.all([
      ImportedProperty.syncIndexes(),
      PropertySource.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertyHistory.syncIndexes(),
    ]);
    await cleanupTestImportData();

    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    adminAuth = await loginAs(
      baseUrl,
      process.env.SEED_ADMIN_EMAIL || 'admin@estatedesk.com',
      process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'
    );
    userAuth = await loginAs(
      baseUrl,
      process.env.SEED_USER_EMAIL || 'user@estatedesk.com',
      process.env.SEED_USER_PASSWORD || 'User@12345'
    );
  });

  after(async () => {
    await cleanupTestImportData();
    if (createdEstateDeskPropertyIds.length > 0) {
      await Property.deleteMany({ _id: { $in: createdEstateDeskPropertyIds } });
    }
    await Session.deleteMany({ user: { $in: [adminAuth.user._id, userAuth.user._id] } });
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  it('validates SSRF blocking, canonical URLs, and fallback URL source keys', () => {
    assert.equal(normalizeSourceUrl('http://127.0.0.1:5000/api/test').valid, false);
    assert.equal(normalizeSourceUrl('http://169.254.169.254/latest/meta-data').valid, false);
    assert.equal(normalizeSourceUrl('http://localhost/internal').valid, false);

    const a = normalizeSourceUrl(
      'https://Synthetic-A.example.com/listings/flat-1/?utm_source=google&b=2&a=1#frag'
    );
    const b = normalizeSourceUrl(
      'https://synthetic-a.example.com/listings/flat-1?a=1&b=2&fbclid=xyz'
    );
    assert.equal(a.valid, true);
    assert.equal(a.canonicalUrl, b.canonicalUrl);

    const urlKey1 = generateSourceRecordKey({
      sourceName: 'Synthetic Portal A',
      sourceListingId: null,
      canonicalUrl: a.canonicalUrl,
    });
    const urlKey2 = generateSourceRecordKey({
      sourceName: 'Synthetic Portal A',
      sourceListingId: null,
      canonicalUrl: b.canonicalUrl,
    });
    assert.equal(urlKey1, urlKey2);
  });

  it('imports single & batch synthetic records, prevents duplicates, handles idempotent re-imports, and logs accuracy', async () => {
    // 1. Single synthetic import
    const singleRes = await importPropertyBatch({
      sourceName: 'Synthetic Portal A',
      sourceBaseUrl: 'https://synthetic-a.example.com',
      records: [buildSyntheticRecord()],
      dryRun: false,
    });
    assert.equal(singleRes.summary.insertedCount, 1);
    assert.equal(singleRes.summary.failedCount, 0);

    // 2 & 3. Batch import including duplicate of SYN-101, duplicate URL variant, malformed record, and missing optional fields
    const batch = [
      buildSyntheticRecord({
        source: {
          sourceName: 'Synthetic Portal A',
          originalListingUrl: 'https://synthetic-a.example.com/listings/sapphire-101/?utm_source=ads',
          sourceListingId: 'SYN-101',
        },
      }),
      buildSyntheticRecord({
        title: 'Duplicate Canonical URL Without ID',
        source: {
          sourceName: 'Synthetic Portal A',
          originalListingUrl: 'https://synthetic-a.example.com/listings/sapphire-101/',
          sourceListingId: null,
        },
      }),
      buildSyntheticRecord({
        title: 'Verde Residency Partial',
        description: null,
        specifications: {
          bhk: 2,
          areaValue: 1200,
          areaUnit: 'Sq-ft',
          normalizedAreaSqFt: 1200,
        },
        source: {
          sourceName: 'Synthetic Portal A',
          originalListingUrl: 'https://synthetic-a.example.com/listings/verde-102',
          sourceListingId: 'SYN-102',
        },
      }),
      buildSyntheticRecord({
        title: 'No', // invalid short title
        source: {
          sourceName: 'Synthetic Portal A',
          originalListingUrl: 'http://127.0.0.1/ssrf-bad',
          sourceListingId: 'SYN-BAD',
        },
      }),
    ];

    const batchRes = await importPropertyBatch({
      sourceName: 'Synthetic Portal A',
      sourceBaseUrl: 'https://synthetic-a.example.com',
      records: batch,
      dryRun: false,
    });
    assert.equal(batchRes.summary.insertedCount, 1); // SYN-102 inserted
    assert.equal(batchRes.summary.skippedCount, 1); // SYN-101 unchanged
    assert.equal(batchRes.summary.duplicateCount, 1); // Canonical URL match caught in-batch
    assert.equal(batchRes.summary.failedCount, 1); // SYN-BAD rejected

    // Verify re-importing unchanged SYN-102 creates 0 history entries and skips
    const reimportUnchanged = await importPropertyBatch({
      sourceName: 'Synthetic Portal A',
      sourceBaseUrl: 'https://synthetic-a.example.com',
      records: [batch[2]],
      dryRun: false,
    });
    assert.equal(reimportUnchanged.summary.skippedCount, 1);
    assert.equal(reimportUnchanged.summary.updatedCount, 0);

    const verdeDoc = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_portal_a:id:syn-102' });
    const verdeHistCount = await PropertyHistory.countDocuments({ importedProperty: verdeDoc._id });
    assert.equal(verdeHistCount, 0);

    // Check PropertyImportLog and PropertySource accuracy
    const log = await PropertyImportLog.findOne({ importBatchId: batchRes.importBatchId }).lean();
    assert.equal(log.discoveredCount, 4);
    assert.equal(log.insertedCount, 1);
    assert.equal(log.skippedCount, 1);
    assert.equal(log.duplicateCount, 1);
    assert.equal(log.failedCount, 1);

    const sourceDoc = await PropertySource.findOne({ sourceSlug: 'synthetic_portal_a' }).lean();
    assert.equal(sourceDoc.totalImported, 2);
  });

  it('prevents merging across different sources with identical titles while flagging cross-source matches', async () => {
    const portalBRes = await importPropertyBatch({
      sourceName: 'Synthetic Portal B',
      sourceBaseUrl: 'https://synthetic-b.example.com',
      records: [
        buildSyntheticRecord({
          source: {
            sourceName: 'Synthetic Portal B',
            originalListingUrl: 'https://synthetic-b.example.com/item/777',
            sourceListingId: 'PB-777',
          },
        }),
      ],
      dryRun: false,
    });

    assert.equal(portalBRes.summary.insertedCount, 1);
    const totalSapphire = await ImportedProperty.countDocuments({
      'normalized.title': 'Sapphire Sky Heights',
    });
    assert.equal(totalSapphire, 2); // Separate records, NOT merged!

    const docB = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_portal_b:id:pb-777' }).lean();
    assert.ok(docB.possibleCrossSourceMatches.length >= 1);
    assert.equal(docB.possibleCrossSourceMatches[0].matchedSourceName, 'Synthetic Portal A');
  });

  it('handles concurrent imports of the same record safely without duplicates or crashes', async () => {
    const concurrentRec = buildSyntheticRecord({
      title: 'Concurrency Tower',
      source: {
        sourceName: 'Synthetic Portal A',
        originalListingUrl: 'https://synthetic-a.example.com/listings/concurrent-505',
        sourceListingId: 'CONC-505',
      },
    });

    const results = await Promise.all([
      importPropertyBatch({
        sourceName: 'Synthetic Portal A',
        sourceBaseUrl: 'https://synthetic-a.example.com',
        records: [concurrentRec],
        dryRun: false,
      }),
      importPropertyBatch({
        sourceName: 'Synthetic Portal A',
        sourceBaseUrl: 'https://synthetic-a.example.com',
        records: [concurrentRec],
        dryRun: false,
      }),
      importPropertyBatch({
        sourceName: 'Synthetic Portal A',
        sourceBaseUrl: 'https://synthetic-a.example.com',
        records: [concurrentRec],
        dryRun: false,
      }),
    ]);

    const countInDb = await ImportedProperty.countDocuments({
      sourceRecordKey: 'synthetic_portal_a:id:conc-505',
    });
    assert.equal(countInDb, 1);
    const totalInserted = results.reduce((sum, r) => sum + r.summary.insertedCount, 0);
    assert.equal(totalInserted, 1);
  });

  it('tracks price updates in PropertyHistory and blocks empty source values from overwriting valid stored fields', async () => {
    const key = 'synthetic_portal_a:id:syn-101';
    const beforeDoc = await ImportedProperty.findOne({ sourceRecordKey: key }).lean();
    assert.equal(beforeDoc.normalized.pricing.numericPriceInr, 9200000);
    assert.ok(beforeDoc.normalized.description.includes('Synthetic test residence'));

    const updateRes = await importPropertyBatch({
      sourceName: 'Synthetic Portal A',
      sourceBaseUrl: 'https://synthetic-a.example.com',
      records: [
        buildSyntheticRecord({
          description: '', // empty value must NOT wipe out stored valid description
          pricing: {
            originalDisplayPrice: '₹96.50 Lac',
            numericPriceInr: 9650000,
            minPriceInr: 9650000,
            maxPriceInr: 9650000,
            priceOnRequest: false,
            maintenanceCharges: '', // must NOT overwrite existing ₹2,500/ Monthly
          },
        }),
      ],
      dryRun: false,
    });

    assert.equal(updateRes.summary.updatedCount, 1);
    const afterDoc = await ImportedProperty.findOne({ sourceRecordKey: key }).lean();
    assert.equal(afterDoc.normalized.pricing.numericPriceInr, 9650000);
    assert.equal(afterDoc.normalized.description, beforeDoc.normalized.description);
    assert.equal(afterDoc.normalized.pricing.maintenanceCharges, '₹2,500/ Monthly');

    const historyEntries = await PropertyHistory.find({ sourceRecordKey: key }).lean();
    const priceChange = historyEntries.find((h) => h.fieldPath === 'normalized.pricing.numericPriceInr');
    assert.ok(priceChange);
    assert.equal(priceChange.previousValue, 9200000);
    assert.equal(priceChange.newValue, 9650000);
    assert.equal(priceChange.origin, 'importer');
  });

  it('implements explicit sold/rented statuses, failed HTTP pending_verification, and threshold-based missing->removed lifecycle', async () => {
    const recSold = buildSyntheticRecord({
      title: 'Explicit Sold Flat',
      sourceStatus: 'sold',
      source: {
        sourceName: 'Synthetic Status Src',
        originalListingUrl: 'https://status.example.com/1',
        sourceListingId: 'ST-1',
      },
    });
    const recRented = buildSyntheticRecord({
      title: 'Explicit Rented Flat',
      listingType: 'rental',
      sourceStatus: 'rented',
      source: {
        sourceName: 'Synthetic Status Src',
        originalListingUrl: 'https://status.example.com/2',
        sourceListingId: 'ST-2',
      },
    });
    const recActive = buildSyntheticRecord({
      title: 'Active Tracking Flat',
      sourceStatus: 'available',
      source: {
        sourceName: 'Synthetic Status Src',
        originalListingUrl: 'https://status.example.com/3',
        sourceListingId: 'ST-3',
      },
    });

    const t0 = new Date('2026-12-01T10:00:00Z');
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [recSold, recRented, recActive],
      dryRun: false,
      scanSucceeded: true,
      now: t0,
      removalThresholdScans: 3,
      removalVerificationWindowHours: 72,
    });

    const st1 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-1' }).lean();
    const st2 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-2' }).lean();
    assert.equal(st1.sourceStatus, 'sold');
    assert.equal(st2.sourceStatus, 'rented');

    // Failed scan MUST NOT mark ST-3 as not_seen or removed
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [],
      dryRun: false,
      scanSucceeded: false,
      now: new Date('2026-12-02T10:00:00Z'),
    });
    let st3 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-3' }).lean();
    assert.equal(st3.sourceStatus, 'available');

    // Failed detail fetch observation marks pending_verification cleanly (not sold/removed)
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [],
      dryRun: false,
      scanSucceeded: false,
      failedObservations: [
        { sourceRecordKey: 'synthetic_status_src:id:st-3', error: 'HTTP 504 Timeout' },
      ],
      now: new Date('2026-12-02T11:00:00Z'),
    });
    st3 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-3' }).lean();
    assert.equal(st3.sourceStatus, 'pending_verification');

    // Restore available then run consecutive successful scans missing ST-3
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [recActive],
      dryRun: false,
      scanSucceeded: true,
      now: new Date('2026-12-02T12:00:00Z'),
    });

    // Scan #1 missing -> not_seen
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [recSold],
      dryRun: false,
      scanSucceeded: true,
      now: new Date('2026-12-03T12:00:00Z'),
    });
    st3 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-3' }).lean();
    assert.equal(st3.sourceStatus, 'not_seen');

    // Scan #2 missing -> still not_seen
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [recSold],
      dryRun: false,
      scanSucceeded: true,
      now: new Date('2026-12-04T12:00:00Z'),
    });
    st3 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-3' }).lean();
    assert.equal(st3.sourceStatus, 'not_seen');

    // Scan #3 missing AFTER >= 72h -> transitions cleanly to removed
    await importPropertyBatch({
      sourceName: 'Synthetic Status Src',
      sourceBaseUrl: 'https://status.example.com',
      records: [recSold],
      dryRun: false,
      scanSucceeded: true,
      now: new Date('2026-12-06T13:00:00Z'),
    });
    st3 = await ImportedProperty.findOne({ sourceRecordKey: 'synthetic_status_src:id:st-3' }).lean();
    assert.equal(st3.sourceStatus, 'removed');
  });

  it('keeps Vital Space adapter in strict dry-run mode (0 DB writes) and blocks unauthorized persistent imports', async () => {
    const beforeCount = await ImportedProperty.countDocuments({ sourceSlug: 'vital_space' });
    const dryRes = await runVitalSpaceDryRunImport({ dryRun: true });
    assert.equal(dryRes.mode, 'dry_run');
    assert.equal(dryRes.executionStatus, 'dry_run');
    assert.ok(dryRes.summary.discoveredCount >= 20);

    const afterCount = await ImportedProperty.countDocuments({ sourceSlug: 'vital_space' });
    assert.equal(afterCount, beforeCount);
    assert.equal(await PropertyImportLog.countDocuments({ sourceSlug: 'vital_space' }), 0);

    // Attempting persistent import for Vital Space MUST fail cleanly with 403
    await assert.rejects(
      () =>
        importPropertyBatch({
          sourceName: 'Vital Space',
          sourceBaseUrl: 'https://vitalspace.in',
          records: [
            buildSyntheticRecord({
              source: {
                sourceName: 'Vital Space',
                originalListingUrl: 'https://vitalspace.in/property/test-pid-x1',
                sourceListingId: 'x1',
              },
            }),
          ],
          dryRun: false,
        }),
      /disabled for source/i
    );
  });

  it('enforces admin-only import APIs, review workflow, and safe Property promotion', async () => {
    // Non-admin user blocked with 403
    const userGetRes = await fetch(`${baseUrl}/imports/properties`, {
      headers: { Cookie: userAuth.cookieHeader },
    });
    assert.equal(userGetRes.status, 403);

    const target = await ImportedProperty.findOne({
      sourceRecordKey: 'synthetic_portal_a:id:syn-101',
    }).lean();
    assert.ok(target);
    assert.equal(target.adminReviewStatus, 'pending_review');

    // Cannot link before approval -> 400
    const linkEarlyRes = await fetch(`${baseUrl}/imports/properties/${target._id}/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ createNewProperty: true }),
    });
    assert.equal(linkEarlyRes.status, 400);

    // Reject & approve workflow
    const rejectRes = await fetch(`${baseUrl}/imports/properties/${target._id}/review`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ adminReviewStatus: 'rejected', rejectionReason: 'Verify price proof.' }),
    });
    assert.equal(rejectRes.status, 200);

    const approveRes = await fetch(`${baseUrl}/imports/properties/${target._id}/review`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ adminReviewStatus: 'approved' }),
    });
    assert.equal(approveRes.status, 200);

    // Link by creating EstateDesk Property safely after admin approval
    const linkRes = await fetch(`${baseUrl}/imports/properties/${target._id}/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ createNewProperty: true }),
    });
    assert.equal(linkRes.status, 200);
    const linkedBody = await linkRes.json();
    assert.ok(linkedBody.linkedProperty?._id);
    createdEstateDeskPropertyIds.push(linkedBody.linkedProperty._id);

    // Verify full history recorded via detail endpoint
    const detailRes = await fetch(`${baseUrl}/imports/properties/${target._id}`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.ok(detail.history.some((h) => h.changeType === 'admin_review_change'));
    assert.ok(detail.history.some((h) => h.changeType === 'price_change'));
  });
});
