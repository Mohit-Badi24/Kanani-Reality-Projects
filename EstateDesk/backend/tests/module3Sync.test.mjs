import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { registerSyncAdapter } from '../imports/adapters/adapterRegistry.js';
import {
  DEFAULT_SYNTHETIC_SNAPSHOT,
  createSyntheticSourceAdapter,
} from '../imports/adapters/syntheticSourceAdapter.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import {
  acquireSyncLock,
  getSyncLockStatus,
  releaseSyncLock,
} from '../imports/services/syncLockService.js';
import { recoverInterruptedSyncJobs } from '../imports/services/syncRecoveryService.js';
import { syncSchedulerService } from '../imports/services/syncSchedulerService.js';
import ImportedProperty from '../models/ImportedProperty.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Session from '../models/Session.js';
import SyncLock from '../models/SyncLock.js';

const TEST_SOURCE_SLUGS = [
  'synthetic_test',
  'synthetic_lock_test',
  'synthetic_sched_test',
  'vital_space',
];

const cloneSnapshot = (list = DEFAULT_SYNTHETIC_SNAPSHOT) =>
  JSON.parse(JSON.stringify(list));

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

describe('Module 3 — Automated Property Synchronization & Status Monitoring Engine', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;

  const cleanupSyncTestData = async (slugs = TEST_SOURCE_SLUGS) => {
    await Promise.all([
      ImportedProperty.deleteMany({ sourceSlug: { $in: slugs } }),
      PropertyHistory.deleteMany({ sourceSlug: { $in: slugs } }),
      PropertyImportLog.deleteMany({ sourceSlug: { $in: slugs } }),
      PropertySource.deleteMany({ sourceSlug: { $in: slugs } }),
      SyncLock.deleteMany({ sourceSlug: { $in: slugs } }),
    ]);
  };

  before(async () => {
    await connectDB();
    await Promise.all([
      ImportedProperty.syncIndexes(),
      PropertySource.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertyHistory.syncIndexes(),
      SyncLock.syncIndexes(),
    ]);
    await cleanupSyncTestData();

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
    await syncSchedulerService.stop();
    await cleanupSyncTestData();
    await Session.deleteMany({ user: { $in: [adminAuth.user._id, userAuth.user._id] } });
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  it('Cases 1-9: performs initial sync, skips noise/idempotent reruns, detects granular changes, and protects valid fields', async () => {
    await cleanupSyncTestData(['synthetic_test']);

    // 1. First sync from synthetic source inserts properties cleanly
    const run1 = await syncSource({
      sourceSlug: 'synthetic_test',
      triggerType: 'manual_sync',
    });
    assert.equal(run1.executed, true);
    assert.equal(run1.executionStatus, 'completed');
    assert.equal(run1.summary.insertedCount, 3);
    assert.equal(run1.scanCompleteness.isComplete, true);

    const srcDoc1 = await PropertySource.findOne({ sourceSlug: 'synthetic_test' }).lean();
    assert.ok(srcDoc1.lastSuccessfulSyncAt);
    assert.equal(srcDoc1.lastSyncStatus, 'completed');

    const historyAfterRun1 = await PropertyHistory.countDocuments({ sourceSlug: 'synthetic_test' });
    assert.equal(historyAfterRun1, 3);

    // 2 & 9. Second sync with identical snapshot performs no updates & preserves idempotency
    const run2 = await syncSource({ sourceSlug: 'synthetic_test' });
    assert.equal(run2.executionStatus, 'completed');
    assert.equal(run2.summary.insertedCount, 0);
    assert.equal(run2.summary.updatedCount, 0);
    assert.equal(run2.summary.unchangedCount, 3);
    assert.equal(await ImportedProperty.countDocuments({ sourceSlug: 'synthetic_test' }), 3);
    assert.equal(await PropertyHistory.countDocuments({ sourceSlug: 'synthetic_test' }), 3);

    // 3. Whitespace, capitalization, and tracking query parameters cause NO false updates
    const noisySnapshot = cloneSnapshot();
    noisySnapshot[0].title = '  AURELIA   COURTYARD   RESIDENCE ';
    noisySnapshot[0].locality = ' navrangpura ';
    noisySnapshot[0].galleryImages[0].url =
      'https://synthetic-feed.example.com/media/syn-101-living.jpg?utm_source=feed&fbclid=abc123';
    noisySnapshot[0].amenities = ['24X7 SECURITY', 'clubhouse', '  covered parking '];

    const run3 = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: noisySnapshot },
    });
    assert.equal(run3.summary.updatedCount, 0);
    assert.equal(run3.summary.unchangedCount, 3);
    assert.equal(await PropertyHistory.countDocuments({ sourceSlug: 'synthetic_test' }), 3);

    // 4-7. Granular price, status, spec, and gallery/floorplan changes recorded accurately
    const updatedSnapshot = cloneSnapshot();
    // 4 & 5: price + explicit availability status on SYN-101
    updatedSnapshot[0].priceInr = 15200000;
    updatedSnapshot[0].displayPrice = '₹1.52 Cr';
    updatedSnapshot[0].rawStatus = 'Sold';
    // 6: specs (BHK, builtUpArea, carpetArea, furnishing, amenities) + gallery & floor plan update on SYN-102
    updatedSnapshot[1].bhk = 5;
    updatedSnapshot[1].builtUpAreaSqFt = 3650;
    updatedSnapshot[1].carpetAreaSqFt = 2900;
    updatedSnapshot[1].furnishingStatus = 'Semi-Furnished';
    updatedSnapshot[1].amenities = ['Private Garden', 'Solar Backup', 'EV Charging'];
    updatedSnapshot[1].galleryImages.push({
      url: 'https://synthetic-feed.example.com/media/syn-102-pool.jpg',
      caption: 'Deck Pool',
    });
    updatedSnapshot[1].floorPlans.push({
      url: 'https://synthetic-feed.example.com/media/syn-102-plan.png',
      caption: 'Ground Villa Layout',
    });
    // 8: attempt null/empty overwrite on SYN-103 existing valid fields (must be ignored!)
    updatedSnapshot[2].description = '';
    updatedSnapshot[2].priceInr = null;
    updatedSnapshot[2].displayPrice = '';
    updatedSnapshot[2].locality = '   ';
    updatedSnapshot[2].amenities = [];
    updatedSnapshot[2].rawStatus = 'Available';

    const run4 = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: updatedSnapshot },
    });
    assert.equal(run4.executionStatus, 'completed');
    assert.equal(run4.summary.updatedCount, 2); // SYN-101 and SYN-102; SYN-103 ignored null/empty overwrites!
    assert.equal(run4.summary.priceChangesCount, 1);
    assert.equal(run4.summary.availabilityChangesCount, 1);

    const syn101 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-101',
    }).lean();
    assert.equal(syn101.normalized.pricing.numericPriceInr, 15200000);
    assert.equal(syn101.normalized.pricing.originalDisplayPrice, '₹1.52 Cr');
    assert.equal(syn101.sourceStatus, 'sold');

    const syn102 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    }).lean();
    assert.equal(syn102.normalized.specifications.bhk, 5);
    assert.equal(syn102.normalized.specifications.builtUpArea, 3650);
    assert.equal(syn102.normalized.specifications.carpetArea, 2900);
    assert.equal(syn102.normalized.media.galleryImageUrls.length, 2);
    assert.equal(syn102.normalized.media.floorPlanImageUrls.length, 1);

    const syn103 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-103',
    }).lean();
    assert.equal(syn103.normalized.pricing.numericPriceInr, 68000);
    assert.equal(syn103.normalized.location.locality, 'Prahlad Nagar');
    assert.equal(syn103.normalized.specifications.amenities.length, 2);
    assert.ok(syn103.normalized.description.includes('corporate lease suite'));

    const histories = await PropertyHistory.find({
      sourceSlug: 'synthetic_test',
      importBatchId: run4.importBatchId,
    }).lean();
    assert.ok(histories.some((h) => h.changeType === 'price_change'));
    assert.ok(histories.some((h) => h.changeType === 'source_status_change'));
    assert.ok(histories.some((h) => h.changeType === 'specification_change'));
    assert.ok(histories.some((h) => h.changeType === 'area_change'));
    assert.ok(histories.some((h) => h.changeType === 'media_change'));
  });

  it('Cases 10-19: handles sold/rented, not_seen/reappear, threshold+window removal, detail timeout, and incomplete/empty scans safely', async () => {
    await cleanupSyncTestData(['synthetic_test']);

    // Initial seed sync with all 3 available
    await syncSource({ sourceSlug: 'synthetic_test' });
    await PropertySource.updateOne(
      { sourceSlug: 'synthetic_test' },
      { $set: { removalThresholdScans: 2, removalVerificationWindowHours: 24 } }
    );

    // 10 & 11. Explicit sold & rented transitions
    const statusSnap = cloneSnapshot();
    statusSnap[0].rawStatus = 'Sold';
    statusSnap[2].rawStatus = 'Rented';
    await syncSource({ sourceSlug: 'synthetic_test', options: { records: statusSnap } });

    let doc101 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-101',
    }).lean();
    let doc103 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-103',
    }).lean();
    assert.equal(doc101.sourceStatus, 'sold');
    assert.equal(doc103.sourceStatus, 'rented');

    // Reset SYN-101 back to available for missing/reappear/removal tests
    statusSnap[0].rawStatus = 'Available';
    await syncSource({ sourceSlug: 'synthetic_test', options: { records: statusSnap } });

    // 17. Failed scan MUST NOT mark missing listings as not_seen or removed
    const failedScan = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { scenario: 'failed' },
    });
    assert.equal(failedScan.executionStatus, 'failed');
    assert.equal(failedScan.scanCompleteness.status, 'failed');
    assert.equal(failedScan.summary.notSeenCount, 0);
    doc101 = await ImportedProperty.findOne({ sourceSlug: 'synthetic_test', sourceListingId: 'syn-101' }).lean();
    assert.equal(doc101.sourceStatus, 'available');

    // 18. Partial scan (page 2 fails after page 1 returns partial records) MUST NOT mark SYN-102/SYN-103 as not_seen
    const partialScan = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { scenario: 'partial', pageSize: 1, failAtPage: 2 },
    });
    assert.equal(partialScan.executionStatus, 'partial');
    assert.equal(partialScan.scanCompleteness.isComplete, false);
    assert.equal(partialScan.summary.notSeenCount, 0);
    const doc102AfterPartial = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    }).lean();
    assert.equal(doc102AfterPartial.sourceStatus, 'available');

    // 19. Suspicious empty scan MUST NOT mark active listings as not_seen or removed
    const emptySuspicious = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { scenario: 'empty_suspicious' },
    });
    assert.equal(emptySuspicious.scanCompleteness.status, 'empty_suspicious');
    assert.equal(emptySuspicious.scanCompleteness.suspiciousEmpty, true);
    assert.equal(emptySuspicious.scanCompleteness.isComplete, false);
    assert.equal(emptySuspicious.summary.notSeenCount, 0);
    assert.equal(emptySuspicious.summary.removedCount, 0);

    // 12. Missing listing on COMPLETE scan becomes not_seen
    const missing102Snap = statusSnap.filter((r) => r.id !== 'SYN-102');
    const missRun1 = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: missing102Snap, pageSize: 5 },
    });
    assert.equal(missRun1.executionStatus, 'completed');
    assert.equal(missRun1.summary.notSeenCount, 1);

    let doc102 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    });
    assert.equal(doc102.sourceStatus, 'not_seen');
    assert.equal(doc102.consecutiveMissingScans, 1);
    assert.ok(doc102.firstMissingAt);

    // 13. Reappearing listing returns to available & resets consecutiveMissingScans + firstMissingAt
    const reappearRun = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: statusSnap, pageSize: 5 },
    });
    assert.equal(reappearRun.executionStatus, 'completed');
    doc102 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    });
    assert.equal(doc102.sourceStatus, 'available');
    assert.equal(doc102.consecutiveMissingScans, 0);
    assert.equal(doc102.firstMissingAt, null);

    // 14. Missing >= removalThresholdScans (2) WITHIN verification window stays not_seen
    await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: missing102Snap, pageSize: 5 },
    });
    await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: missing102Snap, pageSize: 5 },
    });
    doc102 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    });
    assert.equal(doc102.consecutiveMissingScans, 2);
    assert.equal(doc102.sourceStatus, 'not_seen'); // still inside 24h verification window!

    // 15. Backdate firstMissingAt beyond 24h window -> next complete missing scan marks removed
    doc102.firstMissingAt = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await doc102.save();

    const removeRun = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: missing102Snap, pageSize: 5 },
    });
    assert.equal(removeRun.summary.removedCount, 1);
    doc102 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-102',
    });
    assert.equal(doc102.sourceStatus, 'removed');

    // 16. Detail fetch failure marks ONLY failing listing pending_verification & keeps valid data intact
    const timeoutRun = await syncSource({
      sourceSlug: 'synthetic_test',
      options: { scenario: 'detail_timeout', failDetailIds: ['SYN-101'], pageSize: 5 },
    });
    assert.equal(timeoutRun.executionStatus, 'partial');
    assert.equal(timeoutRun.summary.pendingVerificationCount, 1);

    doc101 = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      sourceListingId: 'syn-101',
    }).lean();
    assert.equal(doc101.sourceStatus, 'pending_verification');
    assert.equal(doc101.normalized.pricing.numericPriceInr, 14500000);
  });

  it('Cases 20-23: enforces DB locking, stale lock recovery, owner-verified release, failure unlock, and crash recovery', async () => {
    await cleanupSyncTestData(['synthetic_lock_test']);

    let releaseSlowFetch;
    const slowAdapter = createSyntheticSourceAdapter({
      sourceName: 'Synthetic Lock Test',
      sourceSlug: 'synthetic_lock_test',
      records: cloneSnapshot().slice(0, 1),
    });
    const originalFetch = slowAdapter.fetchListingPage.bind(slowAdapter);
    slowAdapter.fetchListingPage = async (args) => {
      if (args.options?.blockUntilSignaled) {
        await new Promise((resolve) => {
          releaseSlowFetch = resolve;
        });
      }
      return originalFetch(args);
    };
    registerSyncAdapter(slowAdapter);

    // 20. Concurrent sync skips cleanly when lock is already held
    const firstPromise = syncSource({
      sourceSlug: 'synthetic_lock_test',
      options: { blockUntilSignaled: true },
    });

    // Wait briefly until lock is claimed in MongoDB
    for (let i = 0; i < 30; i += 1) {
      const status = await getSyncLockStatus('synthetic_lock_test');
      if (status.locked) break;
      await new Promise((r) => setTimeout(r, 20));
    }

    const overlappingRun = await syncSource({
      sourceSlug: 'synthetic_lock_test',
    });
    assert.equal(overlappingRun.executed, false);
    assert.equal(overlappingRun.skipped, true);
    assert.equal(overlappingRun.reason, 'lock_held');
    assert.equal(overlappingRun.executionStatus, 'skipped_locked');

    releaseSlowFetch();
    const firstResult = await firstPromise;
    assert.equal(firstResult.executed, true);
    assert.equal((await getSyncLockStatus('synthetic_lock_test')).locked, false);

    // 21. Expired stale lock recovery + old execution cannot release new lock
    const oldLock = await acquireSyncLock({
      sourceSlug: 'synthetic_lock_test',
      executionId: 'old-exec',
      ttlMs: 1000,
    });
    assert.equal(oldLock.acquired, true);
    // Force lock expiration
    await SyncLock.updateOne(
      { sourceSlug: 'synthetic_lock_test' },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );

    const newLock = await acquireSyncLock({
      sourceSlug: 'synthetic_lock_test',
      executionId: 'new-exec',
      ttlMs: 60000,
    });
    assert.equal(newLock.acquired, true);
    assert.equal(newLock.staleRecovered, true);

    const bogusRelease = await releaseSyncLock({
      sourceSlug: 'synthetic_lock_test',
      lockOwner: oldLock.lockOwner,
    });
    assert.equal(bogusRelease.released, false);
    assert.equal((await getSyncLockStatus('synthetic_lock_test')).locked, true);

    await releaseSyncLock({
      sourceSlug: 'synthetic_lock_test',
      lockOwner: newLock.lockOwner,
    });

    // 22. Failure mid-run still releases lock and preserves previously committed records
    const throwingAdapter = createSyntheticSourceAdapter({
      sourceName: 'Synthetic Lock Test',
      sourceSlug: 'synthetic_lock_test',
    });
    throwingAdapter.fetchListingPage = async () => {
      const err = new Error('Simulated unhandled crash inside adapter');
      throw err;
    };
    await syncSource({
      sourceSlug: 'synthetic_lock_test',
      adapter: throwingAdapter,
      options: { maxPages: 1 },
    });
    assert.equal((await getSyncLockStatus('synthetic_lock_test')).locked, false);
    assert.equal(
      await ImportedProperty.countDocuments({ sourceSlug: 'synthetic_lock_test' }),
      1
    );

    // 23. Interrupted run recovery marks abandoned active locks and running logs cleanly
    await SyncLock.findOneAndUpdate(
      { sourceSlug: 'synthetic_lock_test' },
      {
        $set: {
          jobStatus: 'active',
          lockOwner: 'crashed-proc',
          executionId: 'crashed-exec-1',
          acquiredAt: new Date(Date.now() - 3600 * 1000),
          expiresAt: new Date(Date.now() - 1000),
        },
      },
      { upsert: true }
    );
    await PropertyImportLog.create({
      sourceName: 'Synthetic Lock Test',
      sourceSlug: 'synthetic_lock_test',
      importBatchId: 'crashed-batch-1',
      executionId: 'crashed-exec-1',
      executionStatus: 'running',
      startedAt: new Date(Date.now() - 3600 * 1000),
    });

    const recovery = await recoverInterruptedSyncJobs();
    assert.ok(recovery.recoveredLocksCount >= 1);
    assert.ok(recovery.recoveredLogsCount >= 1);
    const recoveredLog = await PropertyImportLog.findOne({ importBatchId: 'crashed-batch-1' }).lean();
    assert.equal(recoveredLog.executionStatus, 'recovered_interrupted');
    assert.equal(
      await ImportedProperty.countDocuments({ sourceSlug: 'synthetic_lock_test' }),
      1
    );
  });

  it('Cases 24-30: checks scheduler defaults & lifecycle, Vital Space persistent block, SSRF rejection, RBAC, CSRF, and log reporting', async () => {
    await cleanupSyncTestData(['synthetic_sched_test', 'vital_space', 'synthetic_test']);

    // 24. Scheduler is strictly disabled by default
    assert.equal(env.syncSchedulerEnabled, false);
    assert.equal(syncSchedulerService.getStatus().isStarted, false);

    // 25. Scheduler runs due persistent sources and shuts down cleanly
    const schedAdapter = createSyntheticSourceAdapter({
      sourceName: 'Synthetic Sched Test',
      sourceSlug: 'synthetic_sched_test',
      records: cloneSnapshot().slice(0, 1),
    });
    registerSyncAdapter(schedAdapter);
    await PropertySource.create({
      sourceName: 'Synthetic Sched Test',
      sourceSlug: 'synthetic_sched_test',
      sourceBaseUrl: 'https://synthetic-feed.example.com',
      enabled: true,
      allowPersistentImport: true,
      scheduleEnabled: true,
      syncIntervalMinutes: 15,
      nextScheduledRunAt: new Date(Date.now() - 60 * 1000),
    });

    await syncSchedulerService.start({ enabled: true, tickIntervalMs: 60000, recoverOnStart: false });
    assert.equal(syncSchedulerService.getStatus().isStarted, true);
    const tickRes = await syncSchedulerService.runDueSources();
    assert.ok(tickRes.triggeredSources.includes('synthetic_sched_test'));

    // Stopping scheduler awaits in-flight runs and cleans timer cleanly
    await syncSchedulerService.stop({ waitForInFlightMs: 4000 });
    assert.equal(syncSchedulerService.getStatus().isStarted, false);
    assert.equal(
      await ImportedProperty.countDocuments({ sourceSlug: 'synthetic_sched_test' }),
      1
    );

    // 26. Vital Space blocked from persistent sync & persistent scheduler; dry-run works
    await assert.rejects(
      () => syncSource({ sourceSlug: 'vital_space', dryRun: false }),
      (err) => err.statusCode === 403
    );

    await PropertySource.create({
      sourceName: 'Vital Space',
      sourceSlug: 'vital_space',
      sourceBaseUrl: 'https://vitalspace.in',
      enabled: false,
      allowPersistentImport: false,
      scheduleEnabled: false,
    });

    const vsSchedRes = await fetch(`${baseUrl}/imports/sources/vital_space/schedule`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ scheduleEnabled: true }),
    });
    assert.equal(vsSchedRes.status, 403);

    const vsTriggerPersistRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'vital_space', dryRun: false }),
    });
    assert.equal(vsTriggerPersistRes.status, 403);

    const vsDryRunRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'vital_space', dryRun: true }),
    });
    assert.equal(vsDryRunRes.status, 200);
    const vsDryBody = await vsDryRunRes.json();
    assert.equal(vsDryBody.result.executionStatus, 'dry_run');
    assert.equal(await ImportedProperty.countDocuments({ sourceSlug: 'vital_space' }), 0);

    // 27. Unknown / arbitrary adapter rejected safely (400)
    const unknownAdapterRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'http://127.0.0.1:8080/ssrf' }),
    });
    assert.equal(unknownAdapterRes.status, 400);

    // 28. Non-admin user receives 403 across all Module 3 sync endpoints
    for (const [method, endpoint] of [
      ['GET', '/imports/sync/status'],
      ['GET', '/imports/sync/runs'],
      ['GET', '/imports/sources/synthetic_test/status'],
      ['GET', '/imports/history'],
      ['GET', '/imports/properties/pending-verification'],
    ]) {
      const forbiddenRes = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { Cookie: userAuth.cookieHeader },
      });
      assert.equal(forbiddenRes.status, 403, `Expected 403 for non-admin on ${endpoint}`);
    }

    // 29. CSRF required on POST/PATCH sync routes & Admin API CRUD/reporting succeeds
    const missingCsrfRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
      },
      body: JSON.stringify({ sourceSlug: 'synthetic_test' }),
    });
    assert.equal(missingCsrfRes.status, 403);

    const adminTriggerRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'synthetic_test', dryRun: false }),
    });
    assert.equal(adminTriggerRes.status, 200);
    const triggerPayload = await adminTriggerRes.json();
    assert.equal(triggerPayload.result.summary.insertedCount, 3);

    // Trigger timeout via API to verify pending-verification endpoint & PropertyImportLog accuracy (Case 30)
    const detailFailApiRes = await fetch(`${baseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceSlug: 'synthetic_test',
        scenario: 'detail_timeout',
        failDetailIds: ['SYN-102'],
      }),
    });
    assert.equal(detailFailApiRes.status, 200);

    const pendingRes = await fetch(
      `${baseUrl}/imports/properties/pending-verification?sourceSlug=synthetic_test`,
      { headers: { Cookie: adminAuth.cookieHeader } }
    );
    assert.equal(pendingRes.status, 200);
    const pendingBody = await pendingRes.json();
    assert.equal(pendingBody.properties.length, 1);
    assert.equal(pendingBody.properties[0].sourceListingId, 'syn-102');

    // 30. Verify PropertyImportLog run metrics via /sync/runs & /sync/status & /history
    const [statusRes, runsRes, sourceStatusRes, historyRes] = await Promise.all([
      fetch(`${baseUrl}/imports/sync/status`, { headers: { Cookie: adminAuth.cookieHeader } }),
      fetch(`${baseUrl}/imports/sync/runs?sourceSlug=synthetic_test`, {
        headers: { Cookie: adminAuth.cookieHeader },
      }),
      fetch(`${baseUrl}/imports/sources/synthetic_test/status`, {
        headers: { Cookie: adminAuth.cookieHeader },
      }),
      fetch(`${baseUrl}/imports/history?sourceSlug=synthetic_test`, {
        headers: { Cookie: adminAuth.cookieHeader },
      }),
    ]);

    assert.equal(statusRes.status, 200);
    assert.equal(runsRes.status, 200);
    assert.equal(sourceStatusRes.status, 200);
    assert.equal(historyRes.status, 200);

    const runsBody = await runsRes.json();
    assert.ok(runsBody.runs.length >= 2);
    const latestRun = runsBody.runs[0];
    assert.equal(latestRun.executionStatus, 'partial');
    assert.equal(latestRun.pendingVerificationCount, 1);
    assert.equal(latestRun.lockAcquired, true);
    assert.ok(latestRun.scanCompleteness);
    assert.ok(Array.isArray(latestRun.errorSummaries) && latestRun.errorSummaries.length >= 1);

    const schedEnableRes = await fetch(`${baseUrl}/imports/sources/synthetic_test/schedule`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        scheduleEnabled: true,
        syncIntervalMinutes: 120,
        removalThresholdScans: 4,
      }),
    });
    assert.equal(schedEnableRes.status, 200);
    const schedEnableBody = await schedEnableRes.json();
    assert.equal(schedEnableBody.source.scheduleEnabled, true);
    assert.equal(schedEnableBody.source.syncIntervalMinutes, 120);
    assert.equal(schedEnableBody.source.removalThresholdScans, 4);
  });
});
