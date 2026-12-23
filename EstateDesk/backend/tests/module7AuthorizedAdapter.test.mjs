import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { env } from '../config/env.js';
import {
  createAuthorizedFeedClient,
  PartnerFeedError,
  sanitizeDiagnosticMessage,
  validatePartnerFeedConfig,
} from '../imports/clients/authorizedFeedClient.js';
import {
  authorizedPartnerAdapter,
  createAuthorizedPartnerAdapter,
  validatePartnerApiPageEnvelope,
} from '../imports/adapters/authorizedPartnerAdapter.js';
import {
  listRegisteredAdapters,
  registerSyncAdapter,
} from '../imports/adapters/adapterRegistry.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';

const ISOLATED_MODULE7_URI = 'mongodb://127.0.0.1:27017/estatedesk_module7_partner';
const TEST_SECRET_API_KEY = 'partner_super_secret_test_key_998877';

const loginAsAdmin = async (baseUrl, email, password) => {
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

describe('Module 7 — Authorized Partner Data Integration (Isolated DB + Mock REST API)', () => {
  let appServer;
  let appBaseUrl;
  let mockPartnerServer;
  let mockPartnerBaseUrl;
  let adminAuth;

  // Controllable state for the local mock partner API server
  let mockState = {
    mode: 'normal',
    failCodesRemaining: 0,
    delayMs: 0,
    requestCount: 0,
    lastReceivedApiKey: null,
    pages: { 1: [], 2: [] },
    incrementalItems: [],
    confirmedEmpty: false,
  };

  before(async () => {
    await mongoose.connect(ISOLATED_MODULE7_URI, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, 'estatedesk_module7_partner');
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

    await User.create({
      name: 'Module 7 Admin',
      email: 'm7-admin@estatedesk.test',
      password: 'M7AdminPass123!',
      role: 'admin',
    });

    appServer = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = appServer.address();
    appBaseUrl = `http://127.0.0.1:${addr.port}/api`;

    mockPartnerServer = await new Promise((resolve) => {
      const s = http.createServer(async (req, res) => {
        mockState.requestCount += 1;
        mockState.lastReceivedApiKey = req.headers['x-api-key'] || null;

        if (mockState.delayMs > 0) {
          await new Promise((r) => setTimeout(r, mockState.delayMs));
        }

        if (mockState.mode === 'unauthorized') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: `Invalid credentials Bearer ${TEST_SECRET_API_KEY}`,
            })
          );
          return;
        }

        if (mockState.mode === 'forbidden') {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Scope read:listings not granted' }));
          return;
        }

        if (mockState.mode === 'rate_limit_429' && mockState.failCodesRemaining > 0) {
          mockState.failCodesRemaining -= 1;
          res.writeHead(429, {
            'Content-Type': 'application/json',
            'Retry-After': '0',
          });
          res.end(JSON.stringify({ error: 'Rate limit exceeded' }));
          return;
        }

        if (mockState.mode === 'server_503' && mockState.failCodesRemaining > 0) {
          mockState.failCodesRemaining -= 1;
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Upstream partner timeout' }));
          return;
        }

        if (mockState.mode === 'malformed_json') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{broken_json');
          return;
        }

        if (mockState.mode === 'malformed_envelope') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, wrongKey: [] }));
          return;
        }

        if (req.headers['x-api-key'] !== TEST_SECRET_API_KEY) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing or invalid X-API-Key header' }));
          return;
        }

        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname === '/v1/listings') {
          const page = Number(url.searchParams.get('page') || 1);
          const updatedSince = url.searchParams.get('updatedSince');

          if (updatedSince) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                data: mockState.incrementalItems,
                pagination: {
                  page: 1,
                  totalPages: 1,
                  hasNextPage: false,
                  total: mockState.incrementalItems.length,
                },
                meta: {
                  updatedSince,
                  incremental: true,
                  confirmedEmpty: mockState.incrementalItems.length === 0,
                },
              })
            );
            return;
          }

          const items = mockState.pages[page] || [];
          const hasNextPage = page === 1 && Array.isArray(mockState.pages[2]) && mockState.pages[2].length > 0;
          const total =
            (mockState.pages[1]?.length || 0) + (mockState.pages[2]?.length || 0);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              data: items,
              pagination: {
                page,
                totalPages: hasNextPage ? 2 : 1,
                hasNextPage,
                total,
              },
              meta: {
                incremental: false,
                confirmedEmpty: mockState.confirmedEmpty,
              },
            })
          );
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not Found' }));
      });
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const partnerAddr = mockPartnerServer.address();
    mockPartnerBaseUrl = `http://127.0.0.1:${partnerAddr.port}`;

    adminAuth = await loginAsAdmin(appBaseUrl, 'm7-admin@estatedesk.test', 'M7AdminPass123!');
  });

  after(async () => {
    if (mockPartnerServer) {
      await new Promise((r) => mockPartnerServer.close(r));
    }
    if (appServer) {
      await new Promise((r) => appServer.close(r));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('A. Keeps live external partner integration strictly disabled by default and protects Vital Space', async () => {
    assert.equal(env.partnerFeed.enabled, false);
    assert.equal(env.partnerFeed.allowPersistentImport, false);
    assert.equal(authorizedPartnerAdapter.allowPersistentImport, false);
    assert.equal(authorizedPartnerAdapter.liveEnabled, false);
    assert.equal(authorizedPartnerAdapter.authorization.status, 'pending_authorization');

    const statusRes = await fetch(`${appBaseUrl}/imports/sync/status`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    const statusText = JSON.stringify(statusJson);
    assert.equal(statusText.includes(TEST_SECRET_API_KEY), false);

    const partnerEntry = statusJson.adapters.find((a) => a.sourceSlug === 'authorized_partner_feed');
    assert.ok(partnerEntry);
    assert.equal(partnerEntry.allowPersistentImport, false);
    assert.equal(partnerEntry.liveEnabled, false);
    assert.equal(partnerEntry.integrationType, 'partner_api');
    assert.equal(partnerEntry.authorization.status, 'pending_authorization');

    // Attempt persistent trigger on default disabled authorized_partner_feed -> 403
    const triggerRes = await fetch(`${appBaseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceSlug: 'authorized_partner_feed',
        dryRun: false,
      }),
    });
    assert.equal(triggerRes.status, 403);

    // Dry-run on unconfigured live partner adapter logs pageError safely without persisting records
    const disabledDryRun = await syncSource({
      sourceSlug: 'authorized_partner_feed',
      triggeredBy: adminAuth.user._id,
      triggerType: 'dry_run_poc',
      dryRun: true,
    });
    assert.equal(disabledDryRun.executionStatus, 'dry_run');
    assert.equal(disabledDryRun.summary.discoveredCount, 0);
    assert.ok(
      disabledDryRun.importLog?.errorSummaries?.[0]?.message?.includes('disabled')
    );

    const directClient = createAuthorizedFeedClient({
      enabled: false,
      baseUrl: env.partnerFeed.baseUrl,
      apiKey: env.partnerFeed.apiKey,
    });
    await assert.rejects(
      () => directClient.requestJson('/v1/listings'),
      (err) => err?.code === 'PARTNER_FEED_DISABLED'
    );

    // Vital Space remains permanently dry-run locked
    const vitalTriggerRes = await fetch(`${appBaseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceSlug: 'vital_space',
        dryRun: false,
      }),
    });
    assert.equal(vitalTriggerRes.status, 403);
    assert.equal(await ImportedProperty.countDocuments(), 0);
  });

  it('B. Validates configuration security, blocks SSRF/HTTP in live mode, and redacts secrets', () => {
    const httpCheck = validatePartnerFeedConfig({
      enabled: true,
      baseUrl: 'http://partner.example.com',
      apiKey: TEST_SECRET_API_KEY,
      allowHttpForTests: false,
    });
    assert.equal(httpCheck.isConfigured, false);
    assert.ok(httpCheck.issues.some((i) => i.includes('HTTPS')));

    const ssrfCheck = validatePartnerFeedConfig({
      enabled: true,
      baseUrl: 'https://127.0.0.1/v1',
      apiKey: TEST_SECRET_API_KEY,
      allowHttpForTests: false,
    });
    assert.equal(ssrfCheck.isConfigured, false);
    assert.ok(ssrfCheck.issues.some((i) => i.includes('internal network')));

    const badHeader = validatePartnerFeedConfig({
      enabled: true,
      baseUrl: 'https://api.example.com',
      apiKey: TEST_SECRET_API_KEY,
      authHeader: 'X-Bad Header\r\n',
    });
    assert.equal(badHeader.isConfigured, false);

    const sanitized = sanitizeDiagnosticMessage(
      `Failed with Bearer mytoken123 and api_key=abc&${TEST_SECRET_API_KEY}`,
      [TEST_SECRET_API_KEY]
    );
    assert.equal(sanitized.includes('mytoken123'), false);
    assert.equal(sanitized.includes(TEST_SECRET_API_KEY), false);
    assert.ok(sanitized.includes('[redacted]'));

    assert.throws(
      () => validatePartnerApiPageEnvelope({ wrong: true }),
      (err) => err instanceof PartnerFeedError
    );
  });

  it('C. Handles fail-fast 401/403, bounded 429/503 retries, timeouts, and malformed JSON', async () => {
    const client = createAuthorizedFeedClient({
      enabled: true,
      baseUrl: mockPartnerBaseUrl,
      apiKey: TEST_SECRET_API_KEY,
      authHeader: 'X-API-Key',
      rateLimitMs: 1,
      timeoutMs: 500,
      maxRetries: 2,
      maxRetryDelayMs: 50,
      allowHttpForTests: true,
    });

    // 401 fails fast on 1 attempt and strips secret from error message
    mockState.mode = 'unauthorized';
    mockState.requestCount = 0;
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => {
        assert.equal(err.statusCode, 401);
        assert.equal(err.code, 'PARTNER_AUTH_EXPIRED');
        assert.equal(err.message.includes(TEST_SECRET_API_KEY), false);
        return true;
      }
    );
    assert.equal(mockState.requestCount, 1);

    // 403 fails fast on 1 attempt
    mockState.mode = 'forbidden';
    mockState.requestCount = 0;
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => err.statusCode === 403 && err.code === 'PARTNER_FORBIDDEN'
    );
    assert.equal(mockState.requestCount, 1);

    // 429 recovers within maxRetries
    mockState.mode = 'rate_limit_429';
    mockState.failCodesRemaining = 2;
    mockState.requestCount = 0;
    mockState.pages = { 1: [], 2: [] };
    mockState.confirmedEmpty = true;
    const recovered429 = await client.requestJson('/v1/listings');
    assert.ok(Array.isArray(recovered429.data));
    assert.equal(mockState.requestCount, 3);

    // 429 exhaustion after maxRetries
    mockState.mode = 'rate_limit_429';
    mockState.failCodesRemaining = 5;
    mockState.requestCount = 0;
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => err.statusCode === 429 && err.code === 'PARTNER_RATE_LIMITED'
    );
    assert.equal(mockState.requestCount, 3);

    // 503 bounded failure
    mockState.mode = 'server_503';
    mockState.failCodesRemaining = 5;
    mockState.requestCount = 0;
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => err.statusCode === 502 && err.code === 'PARTNER_UPSTREAM_5XX'
    );
    assert.equal(mockState.requestCount, 3);

    // Malformed JSON
    mockState.mode = 'malformed_json';
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => err.code === 'PARTNER_INVALID_JSON'
    );

    // Timeout enforcement
    mockState.mode = 'normal';
    mockState.delayMs = 650;
    mockState.requestCount = 0;
    await assert.rejects(
      () => client.requestJson('/v1/listings'),
      (err) => err.statusCode === 504 && err.code === 'PARTNER_TIMEOUT'
    );
    mockState.delayMs = 0;
    mockState.confirmedEmpty = false;
  });

  it('D. Executes full multi-page sync, change detection, incremental updatedSince, reconciliation, and permission-aware publish', async () => {
    const partnerAdapter = createAuthorizedPartnerAdapter({
      sourceName: 'Authorized Partner Fixture Feed',
      sourceSlug: 'partner_fixture_feed',
      sourceBaseUrl: mockPartnerBaseUrl,
      integrationType: 'partner_api',
      enabled: true,
      allowPersistentImport: true,
      apiKey: TEST_SECRET_API_KEY,
      rateLimitMs: 1,
      timeoutMs: 3000,
      maxRetries: 1,
      allowHttpForTests: true,
      authorizationBasis: 'Synthetic partner REST API contract fixture for Module 7 tests',
      authorizationStatus: 'authorized',
    });
    registerSyncAdapter(partnerAdapter);
    assert.ok(listRegisteredAdapters().some((a) => a.sourceSlug === 'partner_fixture_feed'));

    const page1Items = [
      {
        listingId: 'PF-101',
        canonicalUrl: 'https://partner.example.com/listings/PF-101',
        title: '3 BHK Sky Residence in Bodakdev',
        description: 'Spacious sunlit apartment overlooking landscaped gardens near SG Highway.',
        propertyCategory: 'residential',
        propertyType: 'Apartment',
        listingType: 'Buy',
        publishedAt: '2026-12-01T08:00:00Z',
        updatedAt: '2026-12-20T10:00:00Z',
        status: 'active',
        location: {
          city: 'Ahmedabad',
          locality: 'Bodakdev',
          address: 'Bodakdev Cross Road, Ahmedabad',
          postalCode: '380054',
          latitude: 23.0387,
          longitude: 72.5078,
        },
        specifications: {
          bedrooms: 3,
          bathrooms: 3,
          builtUpArea: 2150,
          carpetArea: 1620,
          areaUnit: 'sq ft',
          furnishingStatus: 'Semi-Furnished',
          parking: '2 Covered',
          amenities: ['Clubhouse', 'Gymnasium', '24x7 Security'],
        },
        pricing: {
          displayText: '₹1.45 Crore',
          salePriceInr: 14500000,
          negotiable: true,
        },
        media: {
          images: [
            { url: 'https://cdn.example.com/pf-101-living.jpg', caption: 'Living Room' },
            { url: 'https://cdn.example.com/pf-101-kitchen.jpg', caption: 'Kitchen' },
          ],
          floorPlans: [{ url: 'https://cdn.example.com/pf-101-plan.png' }],
        },
      },
      {
        listingId: 'PF-102',
        canonicalUrl: 'https://partner.example.com/listings/PF-102',
        title: '4 BHK Garden Villa in South Bopal',
        description: 'Private villa available for lease with landscaped courtyard and security.',
        propertyCategory: 'residential',
        propertyType: 'Villa',
        listingType: 'Rent',
        publishedAt: '2026-12-05T09:00:00Z',
        updatedAt: '2026-12-20T11:00:00Z',
        status: 'available',
        location: {
          city: 'Ahmedabad',
          locality: 'South Bopal',
          postalCode: '380058',
        },
        specifications: {
          bedrooms: 4,
          bathrooms: 4,
          builtUpArea: 3200,
          areaUnit: 'sq ft',
          furnishingStatus: 'Furnished',
          amenities: ['Private Garden', 'Power Backup'],
        },
        pricing: {
          displayText: '₹85,000/month',
          rentAmountInr: 85000,
          securityDepositInr: 255000,
        },
        media: {
          images: ['https://cdn.example.com/pf-102-villa.jpg'],
        },
      },
    ];

    const page2Items = [
      {
        listingId: 'PF-103',
        canonicalUrl: 'https://partner.example.com/listings/PF-103',
        title: 'Compact Studio Loft',
        description: 'Listing with sparse fields',
        propertyType: 'Apartment',
        listingType: 'Buy',
        status: 'active',
        location: { city: 'Ahmedabad', locality: 'Navrangpura' },
        specifications: { bedrooms: 1, bathrooms: 1, areaValue: 640 },
        pricing: { displayText: '₹42 Lakh' },
      },
    ];

    mockState.mode = 'normal';
    mockState.pages = { 1: page1Items, 2: page2Items };

    // 1. Initial paginated sync via HTTP trigger endpoint
    const sync1Res = await fetch(`${appBaseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceSlug: 'partner_fixture_feed', dryRun: false, pageSize: 2 }),
    });
    assert.equal(sync1Res.status, 200);
    const sync1Body = await sync1Res.json();
    assert.equal(sync1Body.result.executionStatus, 'completed');
    assert.equal(sync1Body.result.summary.discoveredCount, 3);
    assert.equal(sync1Body.result.summary.insertedCount, 3);
    assert.equal(sync1Body.result.summary.failedCount, 0);
    assert.equal(mockState.lastReceivedApiKey, TEST_SECRET_API_KEY);

    const savedPf101 = await ImportedProperty.findOne({ sourceListingId: 'pf-101' }).lean();
    assert.ok(savedPf101);
    assert.equal(savedPf101.normalized.pricing.numericPriceInr, 14500000);
    assert.equal(savedPf101.normalized.specifications.bhk, 3);
    assert.equal(savedPf101.normalized.location.city, 'Ahmedabad');
    assert.ok(savedPf101.dataQuality.score >= 80);
    assert.equal(JSON.stringify(savedPf101).includes(TEST_SECRET_API_KEY), false);

    // 2. Idempotent re-sync produces 0 updates & 0 inserts
    const sync2 = await syncSource({
      sourceSlug: 'partner_fixture_feed',
      triggeredBy: adminAuth.user._id,
      dryRun: false,
    });
    assert.equal(sync2.summary.insertedCount, 0);
    assert.equal(sync2.summary.updatedCount, 0);
    assert.equal(sync2.summary.unchangedCount, 3);

    // 3. Invalid updatedSince is rejected cleanly (400)
    const badDateRes = await fetch(`${appBaseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceSlug: 'authorized_partner_feed',
        updatedSince: 'not-a-date',
      }),
    });
    assert.equal(badDateRes.status, 400);

    // 4. Incremental updatedSince delta updates PF-101 price + status WITHOUT marking PF-102/103 missing
    mockState.incrementalItems = [
      {
        ...page1Items[0],
        status: 'sold',
        pricing: {
          displayText: '₹1.52 Crore',
          salePriceInr: 15200000,
        },
        updatedAt: '2026-12-22T09:00:00Z',
      },
    ];
    const incRes = await fetch(`${appBaseUrl}/imports/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceSlug: 'partner_fixture_feed',
        updatedSince: '2026-12-21T00:00:00Z',
        dryRun: false,
      }),
    });
    assert.equal(incRes.status, 200);
    const incJson = await incRes.json();
    assert.equal(incJson.result.summary.discoveredCount, 1);
    assert.equal(incJson.result.summary.updatedCount, 1);
    assert.equal(incJson.result.summary.notSeenCount, 0);
    assert.equal(incJson.result.scanCompleteness.incrementalOnly, true);

    const updatedPf101 = await ImportedProperty.findOne({ sourceListingId: 'pf-101' }).lean();
    assert.equal(updatedPf101.normalized.pricing.numericPriceInr, 15200000);
    assert.equal(updatedPf101.sourceStatus, 'sold');

    const pf102AfterInc = await ImportedProperty.findOne({ sourceListingId: 'pf-102' }).lean();
    assert.equal(pf102AfterInc.sourceStatus, 'available');
    assert.equal(pf102AfterInc.consecutiveMissingScans, 0);

    // Confirm PropertyHistory logged numeric INR price update
    const priceHistory = await PropertyHistory.findOne({
      importedProperty: updatedPf101._id,
      changeType: 'price_change',
      fieldPath: 'normalized.pricing.numericPriceInr',
    }).lean();
    assert.ok(priceHistory);
    assert.equal(priceHistory.previousValue, 14500000);
    assert.equal(priceHistory.newValue, 15200000);

    // 5. Full snapshot marks PF-102 withdrawn -> removed, and omits PF-103 -> not_seen
    mockState.pages = {
      1: [
        page1Items[0],
        { ...page1Items[1], status: 'withdrawn' },
      ],
      2: [],
    };
    const fullAfterWithdraw = await syncSource({
      sourceSlug: 'partner_fixture_feed',
      triggeredBy: adminAuth.user._id,
      dryRun: false,
    });
    assert.equal(fullAfterWithdraw.executionStatus, 'completed');
    const pf102Removed = await ImportedProperty.findOne({ sourceListingId: 'pf-102' }).lean();
    assert.equal(pf102Removed.sourceStatus, 'removed');
    const pf103NotSeen = await ImportedProperty.findOne({ sourceListingId: 'pf-103' }).lean();
    assert.equal(pf103NotSeen.sourceStatus, 'not_seen');
    assert.equal(pf103NotSeen.consecutiveMissingScans, 1);

    // 6. Field-level permissions enforcement (store & publish restrictions)
    const restrictedAdapter = createAuthorizedPartnerAdapter({
      sourceName: 'Partner Restricted Feed',
      sourceSlug: 'partner_restricted_feed',
      sourceBaseUrl: mockPartnerBaseUrl,
      integrationType: 'partner_api',
      enabled: true,
      allowPersistentImport: true,
      apiKey: TEST_SECRET_API_KEY,
      rateLimitMs: 1,
      timeoutMs: 3000,
      maxRetries: 0,
      allowHttpForTests: true,
      authorizationBasis: 'Feed permits listing metadata only, prohibits description & image publishing',
      authorizationStatus: 'authorized',
      fieldPermissions: {
        storeDescription: true,
        publishDescription: false,
        storeImageReferences: true,
        publishImageReferences: false,
        storeFloorPlans: false,
        allowImageDownload: false,
        requireSourceAttribution: true,
      },
    });
    registerSyncAdapter(restrictedAdapter);
    mockState.pages = {
      1: [
        {
          listingId: 'PR-201',
          canonicalUrl: 'https://partner.example.com/listings/PR-201',
          title: '2 BHK Terrace Home in Prahlad Nagar',
          description: 'Restricted partner narrative that cannot be republished publicly.',
          propertyType: 'Apartment',
          listingType: 'Buy',
          status: 'available',
          location: { city: 'Ahmedabad', locality: 'Prahlad Nagar' },
          specifications: { bedrooms: 2, bathrooms: 2, builtUpArea: 1450 },
          pricing: { displayText: '₹92 Lakh', salePriceInr: 9200000 },
          media: {
            images: ['https://cdn.example.com/restricted-img.jpg'],
            floorPlans: ['https://cdn.example.com/restricted-plan.png'],
          },
        },
      ],
      2: [],
    };
    const restrictedSync = await syncSource({
      sourceSlug: 'partner_restricted_feed',
      triggeredBy: adminAuth.user._id,
      dryRun: false,
    });
    assert.equal(restrictedSync.executionStatus, 'completed');

    const storedPr201 = await ImportedProperty.findOne({ sourceListingId: 'pr-201' }).lean();
    assert.ok(storedPr201);
    assert.deepEqual(storedPr201.normalized.media.floorPlanImageUrls, []); // storeFloorPlans: false enforced at ingest

    // Approve & link PR-201 -> published Property must NOT publish description or external images!
    const approveRes = await fetch(
      `${appBaseUrl}/imports/properties/${storedPr201._id}/review`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'x-csrf-token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ adminReviewStatus: 'approved' }),
      }
    );
    assert.equal(approveRes.status, 200);

    // Attempt publish without overrides.imageUrl must refuse to leak external partner image -> 400
    const blockedPublishRes = await fetch(
      `${appBaseUrl}/imports/properties/${storedPr201._id}/link`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'x-csrf-token': adminAuth.csrfToken,
        },
        body: JSON.stringify({ createNewProperty: true }),
      }
    );
    assert.equal(blockedPublishRes.status, 400);

    // Approve publish using EstateDesk-owned asset URL -> succeeds while keeping restricted fields out
    const publishRes = await fetch(
      `${appBaseUrl}/imports/properties/${storedPr201._id}/link`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAuth.cookieHeader,
          'x-csrf-token': adminAuth.csrfToken,
        },
        body: JSON.stringify({
          createNewProperty: true,
          overrides: {
            imageUrl: 'https://assets.estatedesk.example.com/curated/placeholder.jpg',
          },
        }),
      }
    );
    assert.equal(publishRes.status, 200);
    const publishBody = await publishRes.json();
    assert.equal(
      publishBody.linkedProperty.imageUrl,
      'https://assets.estatedesk.example.com/curated/placeholder.jpg'
    );
    assert.deepEqual(publishBody.linkedProperty.galleryImages, []);
    assert.deepEqual(publishBody.linkedProperty.floorPlanImages, []);
    assert.equal(
      publishBody.linkedProperty.description.includes('Restricted partner narrative'),
      false
    );
    assert.ok(
      publishBody.linkedProperty.description.includes('Partner Restricted Feed')
    );

    // 7. Overview telemetry exposes accurate dataQualityDistribution
    const overviewRes = await fetch(`${appBaseUrl}/imports/sync/status`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(overviewRes.status, 200);
    const overviewJson = await overviewRes.json();
    const { dataQualityDistribution, totalImportedProperties } = overviewJson;
    assert.equal(totalImportedProperties, 4);
    assert.equal(
      dataQualityDistribution.high +
        dataQualityDistribution.medium +
        dataQualityDistribution.low,
      4
    );
    assert.ok(dataQualityDistribution.averageScore > 0);
  });
});
