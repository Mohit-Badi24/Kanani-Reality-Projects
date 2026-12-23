import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { env } from '../config/env.js';
import { createSyntheticSourceAdapter } from '../imports/adapters/syntheticSourceAdapter.js';
import { registerSyncAdapter } from '../imports/adapters/adapterRegistry.js';
import { importPropertyBatch } from '../imports/services/propertyImportService.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import { acquireSyncLock, releaseSyncLock } from '../imports/services/syncLockService.js';
import { recoverInterruptedSyncJobs } from '../imports/services/syncRecoveryService.js';
import { syncSchedulerService } from '../imports/services/syncSchedulerService.js';
import { normalizeSourceUrl } from '../imports/utils/normalizeSourceUrl.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';
import { parseSingleIndianPriceToInr, scrubPersonalContactText } from '../scrapers/sources/vitalSpace/vitalSpace.normalizer.js';
import jwt from 'jsonwebtoken';
import { generateAccessToken } from '../utils/generateToken.js';

const ISOLATED_E2E_URI = 'mongodb://127.0.0.1:27017/estatedesk_module5_e2e';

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

describe('Module 5 — End-to-End Integration Validation (Isolated DB)', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;

  before(async () => {
    await mongoose.connect(ISOLATED_E2E_URI, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, 'estatedesk_module5_e2e');
    await mongoose.connection.dropDatabase();

    await Promise.all([
      User.syncIndexes(),
      Property.syncIndexes(),
      ImportedProperty.syncIndexes(),
      PropertySource.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertyHistory.syncIndexes(),
      SyncLock.syncIndexes(),
    ]);

    await User.create([
      {
        name: 'Isolated E2E Admin',
        email: 'e2e-admin@estatedesk.test',
        password: 'E2eAdminPass123!',
        role: 'admin',
      },
      {
        name: 'Isolated E2E User',
        email: 'e2e-user@estatedesk.test',
        password: 'E2eUserPass123!',
        role: 'user',
      },
    ]);

    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    adminAuth = await loginAs(baseUrl, 'e2e-admin@estatedesk.test', 'E2eAdminPass123!');
    userAuth = await loginAs(baseUrl, 'e2e-user@estatedesk.test', 'E2eUserPass123!');
  });

  after(async () => {
    await syncSchedulerService.stop();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  });

  it('validates extraction/normalization helpers, SSRF checks, cross-source isolation, and concurrent E11000 conflict handling', async () => {
    // Price normalization & PII scrubbing
    assert.equal(parseSingleIndianPriceToInr('₹1.75 Cr'), 17500000);
    assert.equal(parseSingleIndianPriceToInr('₹85 Lac'), 8500000);
    assert.ok(scrubPersonalContactText('Call 9876543210 or mail agent@example.com').includes('[redacted-phone]'));
    assert.ok(scrubPersonalContactText('Call 9876543210 or mail agent@example.com').includes('[redacted-email]'));

    // SSRF checks
    assert.equal(normalizeSourceUrl('http://127.0.0.1:5000/admin').valid, false);
    assert.equal(normalizeSourceUrl('http://169.254.169.254/latest').valid, false);

    // Concurrent import batches of identical record across two parallel requests (must NOT duplicate)
    const batchPayload = {
      sourceName: 'E2E Portal One',
      sourceBaseUrl: 'https://portal-one.example.com',
      dryRun: false,
      records: [
        {
          sourceListingId: 'P1-900',
          sourceUrl: 'https://portal-one.example.com/p/900?utm_source=ads',
          title: 'Verdant Pavilion Residence',
          description: 'Architect-designed corner home in Ambli.',
          listingType: 'resale',
          propertyType: 'Villa',
          location: { city: 'Ahmedabad', locality: 'Ambli', pincode: '380058' },
          specifications: { bhk: 4, bathrooms: 4, builtUpArea: 3200, carpetArea: 2450, normalizedAreaSqFt: 3200 },
          pricing: { numericPriceInr: 42000000, originalDisplayPrice: '₹4.20 Cr' },
          media: { mainImageUrl: 'https://portal-one.example.com/img/900.jpg' },
          sourceStatus: 'available',
        },
        // Invalid record (short title + bad URL) must NOT enter DB
        {
          sourceListingId: 'P1-BAD',
          sourceUrl: 'http://localhost:9000/bad',
          title: 'No',
        },
      ],
    };

    const [resA, resB] = await Promise.all([
      importPropertyBatch(batchPayload),
      importPropertyBatch(batchPayload),
    ]);
    assert.equal(resA.summary.failedCount + resB.summary.failedCount, 2); // P1-BAD rejected in both batches

    const docsPortalOne = await ImportedProperty.find({ sourceSlug: 'e2e_portal_one' }).lean();
    assert.equal(docsPortalOne.length, 1);
    assert.equal(docsPortalOne[0].sourceRecordKey, 'e2e_portal_one:id:p1-900');

    // Sync from second distinct source containing same property -> flags possibleCrossSourceMatches WITHOUT merging!
    const portalTwoAdapter = createSyntheticSourceAdapter({
      sourceName: 'E2E Portal Two',
      sourceSlug: 'e2e_portal_two',
      sourceBaseUrl: 'https://portal-two.example.com',
      records: [
        {
          id: 'P2-77',
          url: 'https://portal-two.example.com/listing/77',
          title: 'Verdant Pavilion Residence',
          description: 'Same project from portal two.',
          listingType: 'resale',
          propertyType: 'Villa',
          locality: 'Ambli',
          city: 'Ahmedabad',
          priceInr: 42500000,
          displayPrice: '₹4.25 Cr',
          bhk: 4,
          bathrooms: 4,
          builtUpAreaSqFt: 3200,
          carpetAreaSqFt: 2450,
          rawStatus: 'Available',
        },
      ],
    });
    registerSyncAdapter(portalTwoAdapter);
    const syncTwo = await syncSource({ sourceSlug: 'e2e_portal_two' });
    assert.equal(syncTwo.summary.insertedCount, 1);

    const p2Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_portal_two', sourceListingId: 'p2-77' }).lean();
    assert.ok(p2Doc.completenessScore > 0);
    assert.ok(
      p2Doc.possibleCrossSourceMatches.some((m) => m.matchedSourceRecordKey === 'e2e_portal_one:id:p1-900')
    );
    assert.equal(await ImportedProperty.countDocuments({ 'normalized.title': 'Verdant Pavilion Residence' }), 2);
  });

  it('executes full lifecycle: sync -> changes -> not_seen -> removed -> reappear -> manual confirm -> approve & publish to EstateDesk catalog', async () => {
    const lifecycleRecords = [
      {
        id: 'LC-1',
        url: 'https://lifecycle.example.com/listings/lc-1',
        title: 'Saffron Terraces Skyhouse',
        description: 'Spacious 4 BHK residence overlooking botanical gardens.',
        listingType: 'resale',
        propertyType: 'Apartment',
        locality: 'Bodakdev',
        city: 'Ahmedabad',
        priceInr: 24000000,
        displayPrice: '₹2.40 Cr',
        bhk: 4,
        bathrooms: 4,
        builtUpAreaSqFt: 2800,
        carpetAreaSqFt: 2150,
        furnishingStatus: 'Semi-Furnished',
        amenities: ['Pool', 'Gym'],
        galleryImages: [
          { url: 'https://lifecycle.example.com/img/lc1-main.jpg', caption: 'Facade' },
        ],
        floorPlans: [
          { url: 'https://lifecycle.example.com/img/lc1-plan.png', caption: '4BHK Plan' },
        ],
        rawStatus: 'Available',
      },
      {
        id: 'LC-2',
        url: 'https://lifecycle.example.com/listings/lc-2',
        title: 'Cedar Courtyard Cottage',
        description: 'Independent row house in gated lane.',
        listingType: 'resale',
        propertyType: 'House',
        locality: 'Thaltej',
        city: 'Ahmedabad',
        priceInr: 18500000,
        displayPrice: '₹1.85 Cr',
        bhk: 3,
        bathrooms: 3,
        builtUpAreaSqFt: 2100,
        carpetAreaSqFt: 1680,
        rawStatus: 'Available',
      },
    ];

    const lcAdapter = createSyntheticSourceAdapter({
      sourceName: 'E2E Lifecycle Source',
      sourceSlug: 'e2e_lifecycle',
      sourceBaseUrl: 'https://lifecycle.example.com',
      records: lifecycleRecords,
      pageSize: 1, // Forces 2-page scan
    });
    registerSyncAdapter(lcAdapter);

    // 1. Initial multi-page sync
    const r1 = await syncSource({ sourceSlug: 'e2e_lifecycle' });
    assert.equal(r1.executionStatus, 'completed');
    assert.equal(r1.scanCompleteness.processedPages, 2);
    assert.equal(r1.summary.insertedCount, 2);

    await PropertySource.updateOne(
      { sourceSlug: 'e2e_lifecycle' },
      { $set: { removalThresholdScans: 2, removalVerificationWindowHours: 12 } }
    );

    // 2. Price, spec, floor-plan, and noise changes without empty overwrite
    const updatedSnap = JSON.parse(JSON.stringify(lifecycleRecords));
    updatedSnap[0].priceInr = 22500000;
    updatedSnap[0].displayPrice = '₹2.25 Cr';
    updatedSnap[0].bhk = 5;
    updatedSnap[0].builtUpAreaSqFt = 2950;
    updatedSnap[0].carpetAreaSqFt = 2300;
    updatedSnap[0].amenities = ['Pool', 'Gym', 'Concierge'];
    updatedSnap[0].floorPlans.push({
      url: 'https://lifecycle.example.com/img/lc1-plan2.png',
      caption: 'Upper Terrace Plan',
    });
    // Tracking-param + whitespace/casing noise ONLY on LC-2 (must produce 0 history updates for LC-2)
    updatedSnap[1].title = '  CEDAR  COURTYARD  COTTAGE ';
    updatedSnap[1].locality = ' thaltej ';

    const r2 = await syncSource({
      sourceSlug: 'e2e_lifecycle',
      options: { records: updatedSnap, pageSize: 1 },
    });
    assert.equal(r2.summary.updatedCount, 1);
    assert.equal(r2.summary.priceChangesCount, 1);

    // 3. Remove LC-2 from scans -> not_seen -> removed -> reappear!
    const onlyLc1 = [updatedSnap[0]];
    await syncSource({ sourceSlug: 'e2e_lifecycle', options: { records: onlyLc1, pageSize: 5 } });
    let lc2Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_lifecycle', sourceListingId: 'lc-2' });
    assert.equal(lc2Doc.sourceStatus, 'not_seen');
    assert.equal(lc2Doc.consecutiveMissingScans, 1);

    // Partial scan while LC-2 is not_seen MUST NOT increment missing count!
    await syncSource({
      sourceSlug: 'e2e_lifecycle',
      options: { scenario: 'partial', records: updatedSnap, pageSize: 1, failAtPage: 2 },
    });
    lc2Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_lifecycle', sourceListingId: 'lc-2' });
    assert.equal(lc2Doc.consecutiveMissingScans, 1);

    // Backdate window & finish second missing complete scan -> becomes removed
    lc2Doc.firstMissingAt = new Date(Date.now() - 13 * 3600 * 1000);
    await lc2Doc.save();
    await syncSource({ sourceSlug: 'e2e_lifecycle', options: { records: onlyLc1, pageSize: 5 } });
    lc2Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_lifecycle', sourceListingId: 'lc-2' });
    assert.equal(lc2Doc.sourceStatus, 'removed');

    // Removed LC-2 reappears in a later complete scan -> returns to available with clean counters!
    await syncSource({ sourceSlug: 'e2e_lifecycle', options: { records: updatedSnap, pageSize: 5 } });
    lc2Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_lifecycle', sourceListingId: 'lc-2' });
    assert.equal(lc2Doc.sourceStatus, 'available');
    assert.equal(lc2Doc.consecutiveMissingScans, 0);
    assert.equal(lc2Doc.firstMissingAt, null);

    // 4. Approve LC-1 & publish to EstateDesk public Property catalog
    const lc1Doc = await ImportedProperty.findOne({ sourceSlug: 'e2e_lifecycle', sourceListingId: 'lc-1' }).lean();
    assert.ok(lc1Doc.completenessScore >= 85);

    const approveRes = await fetch(`${baseUrl}/imports/properties/${lc1Doc._id}/review`, {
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

    const linkRes = await fetch(`${baseUrl}/imports/properties/${lc1Doc._id}/link`, {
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
    const linkData = await linkRes.json();
    assert.equal(linkData.linkedProperty.price, 22500000);
    assert.equal(linkData.linkedProperty.approvalStatus, 'Approved');

    // Confirm public catalog GET /api/properties exposes newly promoted residence cleanly
    const catalogRes = await fetch(`${baseUrl}/properties?search=Saffron`);
    assert.equal(catalogRes.status, 200);
    const catalogBody = await catalogRes.json();
    assert.ok(catalogBody.properties.some((p) => p._id === linkData.linkedProperty._id));
  });

  it('enforces expired JWT rejection, RBAC, CSRF, recovery, and Vital Space dry-run isolation', async () => {
    // Expired & tampered JWT cookies rejected cleanly with 401
    const expiredToken = jwt.sign(
      { sub: adminAuth.user._id.toString(), role: 'admin', sid: 'expired', type: 'access' },
      env.jwtAccessSecret,
      { expiresIn: '-1s' }
    );
    const expiredRes = await fetch(`${baseUrl}/imports/sync/status`, {
      headers: { Cookie: `${env.accessCookieName}=${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);

    const bogusToken = generateAccessToken(adminAuth.user, 'bogus');
    const tamperedRes = await fetch(`${baseUrl}/imports/sync/status`, {
      headers: { Cookie: `${env.accessCookieName}=${bogusToken}tampered` },
    });
    assert.equal(tamperedRes.status, 401);

    // Non-admin blocked across import routes
    const userBlocked = await fetch(`${baseUrl}/imports/history`, {
      headers: { Cookie: userAuth.cookieHeader },
    });
    assert.equal(userBlocked.status, 403);

    // Vital Space persistent & schedule blocked (403); dry-run writes 0 ImportedProperty docs
    const vsPersist = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'vital_space', dryRun: false }),
    });
    assert.equal(vsPersist.status, 403);

    const vsDry = await fetch(`${baseUrl}/imports/vital-space/dry-run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({}),
    });
    assert.equal(vsDry.status, 200);
    assert.equal(await ImportedProperty.countDocuments({ sourceSlug: 'vital_space' }), 0);

    // Stale lock & recovery test
    const staleLock = await acquireSyncLock({ sourceSlug: 'e2e_recovery', executionId: 'exec-stale', ttlMs: 1000 });
    assert.equal(staleLock.acquired, true);
    await SyncLock.updateOne({ sourceSlug: 'e2e_recovery' }, { $set: { expiresAt: new Date(Date.now() - 2000) } });
    const recovery = await recoverInterruptedSyncJobs();
    assert.ok(recovery.recoveredLocksCount >= 1);
    const badRelease = await releaseSyncLock({ sourceSlug: 'e2e_recovery', lockOwner: staleLock.lockOwner });
    assert.equal(badRelease.released, false);
  });
});
