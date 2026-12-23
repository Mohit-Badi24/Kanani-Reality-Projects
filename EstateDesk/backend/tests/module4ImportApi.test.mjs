import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { DEFAULT_SYNTHETIC_SNAPSHOT } from '../imports/adapters/syntheticSourceAdapter.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import ImportedProperty from '../models/ImportedProperty.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Session from '../models/Session.js';
import SyncLock from '../models/SyncLock.js';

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

describe('Module 4 — Import Management Admin API Extensions', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;

  const cleanup = async () => {
    await Promise.all([
      ImportedProperty.deleteMany({ sourceSlug: 'synthetic_test' }),
      PropertyHistory.deleteMany({ sourceSlug: 'synthetic_test' }),
      PropertyImportLog.deleteMany({ sourceSlug: 'synthetic_test' }),
      PropertySource.deleteMany({ sourceSlug: 'synthetic_test' }),
      SyncLock.deleteMany({ sourceSlug: 'synthetic_test' }),
    ]);
  };

  before(async () => {
    await connectDB();
    await cleanup();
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
    await cleanup();
    await Session.deleteMany({ user: { $in: [adminAuth.user._id, userAuth.user._id] } });
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  it('serves overview aggregations, property filters/sorting, populated history, attention runs, and explicit status confirmation', async () => {
    // Seed initial synthetic run + price change + detail timeout
    await syncSource({ sourceSlug: 'synthetic_test' });
    const modified = JSON.parse(JSON.stringify(DEFAULT_SYNTHETIC_SNAPSHOT));
    modified[0].priceInr = 13900000;
    modified[0].displayPrice = '₹1.39 Cr';
    await syncSource({
      sourceSlug: 'synthetic_test',
      options: { records: modified, scenario: 'detail_timeout', failDetailIds: ['SYN-102'], pageSize: 5 },
    });

    // 1. Overview aggregation endpoint
    const statusRes = await fetch(`${baseUrl}/imports/sync/status`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.ok(statusData.totalImportedProperties >= 3);
    assert.ok(statusData.countsByReviewStatus.pending_review >= 3);
    assert.ok(Array.isArray(statusData.sourceBreakdown) && statusData.sourceBreakdown.length >= 1);
    assert.ok(Array.isArray(statusData.recentActivity) && statusData.recentActivity.length >= 1);
    assert.ok(
      Array.isArray(statusData.recentPriceChanges) &&
        statusData.recentPriceChanges.some((c) => c.importedProperty?.normalized?.title)
    );

    // 2. Imported properties filters & sortBy
    const filteredRes = await fetch(
      `${baseUrl}/imports/properties?sourceSlug=synthetic_test&propertyType=Villa&listingType=resale&sortBy=price_desc`,
      { headers: { Cookie: adminAuth.cookieHeader } }
    );
    assert.equal(filteredRes.status, 200);
    const filteredData = await filteredRes.json();
    assert.equal(filteredData.properties.length, 1);
    assert.equal(filteredData.properties[0].sourceListingId, 'syn-102');

    // 3. Attention runs filter (errors/partial/interrupted)
    const errRunsRes = await fetch(`${baseUrl}/imports/sync/runs?statusGroup=attention`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(errRunsRes.status, 200);
    const errRunsData = await errRunsRes.json();
    assert.ok(errRunsData.runs.some((r) => r.sourceSlug === 'synthetic_test' && r.executionStatus === 'partial'));

    // 4. Populated change history + search filter
    const histRes = await fetch(`${baseUrl}/imports/history?search=Aurelia&changeType=price_change`, {
      headers: { Cookie: adminAuth.cookieHeader },
    });
    assert.equal(histRes.status, 200);
    const histData = await histRes.json();
    assert.ok(histData.history.some((h) => h.importedProperty?.normalized?.title?.includes('Aurelia')));

    // 5. Explicit confirmation required on PATCH /properties/:id/status + RBAC enforcement
    const targetId = filteredData.properties[0]._id;
    const unconfirmedRes = await fetch(`${baseUrl}/imports/properties/${targetId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceStatus: 'available', confirm: false }),
    });
    assert.equal(unconfirmedRes.status, 400);

    const nonAdminStatusRes = await fetch(`${baseUrl}/imports/properties/${targetId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: userAuth.cookieHeader,
        'X-CSRF-Token': userAuth.csrfToken,
      },
      body: JSON.stringify({ sourceStatus: 'available', confirm: true }),
    });
    assert.equal(nonAdminStatusRes.status, 403);

    const confirmRes = await fetch(`${baseUrl}/imports/properties/${targetId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'X-CSRF-Token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceStatus: 'available',
        note: 'Verified active with synthetic provider.',
        confirm: true,
      }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.equal(confirmBody.importedProperty.sourceStatus, 'available');

    const auditRecord = await PropertyHistory.findOne({
      importedProperty: targetId,
      origin: 'admin',
      fieldPath: 'sourceStatus',
    }).lean();
    assert.ok(auditRecord);
    assert.equal(auditRecord.newValue, 'available');
  });
});
