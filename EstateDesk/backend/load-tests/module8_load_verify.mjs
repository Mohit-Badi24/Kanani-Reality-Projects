import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import ImportedProperty from '../models/ImportedProperty.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Session from '../models/Session.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');

const LOAD_DB_URI = 'mongodb://127.0.0.1:27017/estatedesk_module8_load';
const PORT = 5062;
const BASE_URL = `http://127.0.0.1:${PORT}/api`;
const K6_BIN = 'k6';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForHealth = async (url) => {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      // Wait for boot
    }
    await sleep(250);
  }
  throw new Error('Server health check timed out');
};

const runK6 = (label, scriptBody) => {
  const tmpScript = path.join(os.tmpdir(), `m8_k6_${Date.now()}.js`);
  const summaryFile = path.join(os.tmpdir(), `m8_k6_${Date.now()}.json`);
  fs.writeFileSync(tmpScript, scriptBody, 'utf8');
  try {
    const proc = spawnSync(K6_BIN, ['run', '--summary-export', summaryFile, tmpScript], {
      encoding: 'utf8',
      env: { ...process.env, K6_NO_COLOR: 'true' },
    });
    if (proc.status !== 0 && proc.status !== 99) {
      throw new Error(`k6 failed for ${label}: ${proc.stderr || proc.stdout}`);
    }
    const summary = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
    const pickMetric = (m) => (m && typeof m.values === 'object' ? m.values : m || {});
    const dur = pickMetric(summary.metrics?.http_req_duration);
    const reqs = pickMetric(summary.metrics?.http_reqs);
    const fails = pickMetric(summary.metrics?.http_req_failed);
    const checksMetric = pickMetric(summary.metrics?.checks);
    return {
      label,
      requests: reqs.count || 0,
      rps: Number((reqs.rate || 0).toFixed(2)),
      avgMs: Number((dur.avg || 0).toFixed(2)),
      p95Ms: Number((dur['p(95)'] || 0).toFixed(2)),
      p99Ms: Number((dur['p(99)'] || dur.max || 0).toFixed(2)),
      errorRatePct: Number(((fails.rate || 0) * 100).toFixed(2)),
      checksPassedPct:
        checksMetric.passes + checksMetric.fails > 0
          ? Number(((checksMetric.passes / (checksMetric.passes + checksMetric.fails)) * 100).toFixed(2))
          : 100,
    };
  } finally {
    fs.rmSync(tmpScript, { force: true });
    fs.rmSync(summaryFile, { force: true });
  }
};

const main = async () => {
  console.log('Seeding isolated estatedesk_module8_load DB (2,500 properties + 500 imported)...');
  await mongoose.connect(LOAD_DB_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  await Promise.all([
    User.syncIndexes(),
    Session.syncIndexes(),
    Property.syncIndexes(),
    ImportedProperty.syncIndexes(),
    PropertySource.syncIndexes(),
    PropertyImportLog.syncIndexes(),
    PropertyHistory.syncIndexes(),
    SyncLock.syncIndexes(),
  ]);

  const admin = await User.create({
    name: 'Load Admin',
    email: 'loadadmin@estatedesk.test',
    password: 'LoadAdminPassword123!',
    role: 'admin',
  });
  await User.create({
    name: 'Load User',
    email: 'loaduser@estatedesk.test',
    password: 'LoadUserPassword123!',
    role: 'user',
  });

  const propTypes = ['Apartment', 'Villa', 'House', 'Commercial'];
  const listTypes = ['Buy', 'Rent'];
  const locs = ['Bodakdev, Ahmedabad', 'South Bopal, Ahmedabad', 'Thaltej, Ahmedabad', 'Satellite, Ahmedabad'];
  const propsBulk = [];
  const baseTs = Date.now() - 60 * 86400 * 1000;

  for (let i = 0; i < 2500; i += 1) {
    const propertyType = propTypes[i % 4];
    const listingType = listTypes[i % 2];
    const location = locs[i % 4];
    const title = `${(i % 4) + 1} BHK ${propertyType} Listing #${i}`;
    const description = `Verified luxury ${propertyType} situated in ${location}.`;
    propsBulk.push({
      title,
      description,
      price: listingType === 'Rent' ? 32000 + (i % 40) * 1000 : 6500000 + (i % 80) * 250000,
      propertyType,
      listingType,
      location,
      bedrooms: (i % 4) + 1,
      bathrooms: (i % 3) + 1,
      areaSqFt: 900 + (i % 40) * 50,
      imageUrl: 'https://cdn.example.com/load-prop.jpg',
      amenities: ['Security', 'Clubhouse'],
      availabilityStatus: 'Available',
      approvalStatus: 'Approved',
      searchTokens: extractSearchTokens({ title, location, description }),
      createdBy: admin._id,
      createdAt: new Date(baseTs + i * 2000000),
      updatedAt: new Date(baseTs + i * 2000000),
    });
  }
  const insertedProps = await Property.collection.insertMany(propsBulk);
  const samplePropId = String(insertedProps.insertedIds[0]);

  const impBulk = [];
  for (let i = 0; i < 500; i += 1) {
    impBulk.push({
      sourceName: 'Synthetic Test',
      sourceSlug: 'synthetic_test',
      sourceListingId: `load-imp-${i}`,
      sourceUrl: `https://partner.example.com/load/${i}`,
      sourceRecordKey: `synthetic_test::load-imp-${i}`,
      firstImportedAt: new Date(baseTs + i * 1000000),
      lastImportedAt: new Date(baseTs + i * 1000000),
      lastSeenAt: new Date(baseTs + i * 1000000),
      lastCheckedAt: new Date(baseTs + i * 1000000),
      importStatus: 'imported',
      sourceStatus: i % 10 === 0 ? 'pending_verification' : 'available',
      adminReviewStatus: i % 3 === 0 ? 'approved' : 'pending_review',
      normalized: {
        title: `Imported Listing ${i}`,
        listingType: 'resale',
        estateDeskPropertyType: propTypes[i % 4],
        estateDeskListingType: 'Buy',
        location: { city: 'Ahmedabad', locality: 'Bodakdev' },
        specifications: { bhk: 3, bathrooms: 2, normalizedAreaSqFt: 1450 },
        pricing: { numericPriceInr: 8500000 + (i % 50) * 100000 },
      },
      dataQuality: { score: 88, routingState: 'ready_for_admin_review' },
    });
  }
  await ImportedProperty.collection.insertMany(impBulk);
  await mongoose.disconnect();

  // Start isolated server
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'development',
      MONGODB_URI: LOAD_DB_URI,
      CLIENT_URL: 'http://localhost:5173',
      COOKIE_SECURE: 'false',
      COOKIE_SAME_SITE: 'lax',
      RATE_LIMIT_MAX: '500000',
      AUTH_RATE_LIMIT_MAX: '500000',
      SYNC_SCHEDULER_ENABLED: 'false',
      PARTNER_FEED_ENABLED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth(BASE_URL);

    // Log in as Admin once via HTTP to get cookie/csrf for admin benchmark + concurrency tests
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: 'loadadmin@estatedesk.test', password: 'LoadAdminPassword123!' }),
    });
    const loginJson = await loginRes.json();
    const cookies = loginRes.headers.getSetCookie().map((c) => c.split(';')[0]);
    const cookieHeader = cookies.join('; ');
    const csrfToken = loginJson.csrfToken;

    const results = [];

    results.push(
      runK6(
        'Public Listing + Search/Filter (25 VUs, 8s)',
        `import http from 'k6/http';
import { check } from 'k6';
export const options = { vus: 25, duration: '8s' };
export default function () {
  const urls = [
    '${BASE_URL}/properties?page=1&limit=12',
    '${BASE_URL}/properties?listingType=Buy&propertyType=Apartment&minPrice=5000000&sort=price_asc',
    '${BASE_URL}/properties?search=Bodakdev&sort=newest',
  ];
  const res = http.get(urls[__ITER % urls.length]);
  check(res, { 'status 200': (r) => r.status === 200 });
}`
      )
    );

    results.push(
      runK6(
        'Property Details Read (25 VUs, 6s)',
        `import http from 'k6/http';
import { check } from 'k6';
export const options = { vus: 25, duration: '6s' };
export default function () {
  const res = http.get('${BASE_URL}/properties/${samplePropId}');
  check(res, { 'status 200': (r) => r.status === 200 });
}`
      )
    );

    results.push(
      runK6(
        'Auth Login (bcrypt=10) (10 VUs, 6s)',
        `import http from 'k6/http';
import { check } from 'k6';
export const options = { vus: 10, duration: '6s' };
export default function () {
  const res = http.post('${BASE_URL}/auth/login', JSON.stringify({
    email: 'loaduser@estatedesk.test',
    password: 'LoadUserPassword123!'
  }), {
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' }
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}`
      )
    );

    results.push(
      runK6(
        'Admin & Import APIs (10 VUs, 6s)',
        `import http from 'k6/http';
import { check } from 'k6';
export const options = { vus: 10, duration: '6s' };
export default function () {
  const headers = { Cookie: '${cookieHeader}' };
  const endpoints = [
    '${BASE_URL}/imports/sync/status',
    '${BASE_URL}/imports/properties?page=1&limit=15',
    '${BASE_URL}/imports/properties/pending-verification?page=1&limit=15',
    '${BASE_URL}/properties?scope=admin&page=1&limit=15',
  ];
  const res = http.get(endpoints[__ITER % endpoints.length], { headers });
  check(res, { 'status 200': (r) => r.status === 200 });
}`
      )
    );

    // Concurrent import batch test (10 identical overlapping submissions)
    const batchPayload = {
      sourceName: 'Concurrent Load Fixture',
      sourceBaseUrl: 'https://partner.example.com',
      dryRun: false,
      records: [
        {
          sourceListingId: 'conc-1',
          sourceUrl: 'https://partner.example.com/listings/conc-1',
          title: 'Concurrent Dedup Penthouse',
          location: { city: 'Ahmedabad', locality: 'Bodakdev' },
          pricing: { numericPriceInr: 12500000 },
          specifications: { bhk: 4, areaValue: 2600 },
        },
      ],
    };

    const batchResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${BASE_URL}/imports/batch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:5173',
            Cookie: cookieHeader,
            'x-csrf-token': csrfToken,
          },
          body: JSON.stringify(batchPayload),
        })
      )
    );
    const batchStatuses = batchResponses.map((r) => r.status);

    // Concurrent sync lock contention test (6 parallel triggers on synthetic_test)
    const syncResponses = await Promise.all(
      Array.from({ length: 6 }, () =>
        fetch(`${BASE_URL}/imports/sync/trigger`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:5173',
            Cookie: cookieHeader,
            'x-csrf-token': csrfToken,
          },
          body: JSON.stringify({ sourceSlug: 'synthetic_test', dryRun: false }),
        })
      )
    );
    const syncStatuses = syncResponses.map((r) => r.status);

    await mongoose.connect(LOAD_DB_URI, { serverSelectionTimeoutMS: 5000 });
    const concDupCount = await ImportedProperty.countDocuments({
      sourceSlug: 'concurrent_load_fixture',
      sourceListingId: 'conc-1',
    });
    const activeLocks = await SyncLock.countDocuments({ jobStatus: 'active' });
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();

    console.log('\n=== MODULE 8 LOAD & CONCURRENCY RESULTS ===');
    console.log(JSON.stringify({ k6Benchmarks: results, batchStatuses, concDupCount, syncStatuses, activeLocks }, null, 2));
  } finally {
    serverProc.kill('SIGTERM');
    await sleep(500);
    if (!serverProc.killed) serverProc.kill();
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
