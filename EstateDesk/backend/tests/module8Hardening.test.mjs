import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { env } from '../config/env.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property, { extractSearchTokens } from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';

const ISOLATED_M8_URI = 'mongodb://127.0.0.1:27017/estatedesk_module8_hardening';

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

describe('Module 8 — System Hardening, Index Explain & Security Regression Suite', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAuth;

  before(async () => {
    await mongoose.connect(ISOLATED_M8_URI, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, 'estatedesk_module8_hardening');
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
        name: 'M8 Admin',
        email: 'm8-admin@estatedesk.test',
        password: 'M8AdminPassword123!',
        role: 'admin',
      },
      {
        name: 'M8 Standard User',
        email: 'm8-user@estatedesk.test',
        password: 'M8UserPassword123!',
        role: 'user',
      },
    ]);

    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    adminAuth = await loginAs(baseUrl, 'm8-admin@estatedesk.test', 'M8AdminPassword123!');
    userAuth = await loginAs(baseUrl, 'm8-user@estatedesk.test', 'M8UserPassword123!');
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Eliminates COLLSCAN and in-memory SORT on pending verification and pending approval queues', async () => {
    const bulkImp = [];
    const bulkProp = [];
    const now = Date.now();

    for (let i = 0; i < 60; i += 1) {
      bulkImp.push({
        sourceName: 'Synthetic Test',
        sourceSlug: i % 2 === 0 ? 'synthetic_test' : 'partner_fixture',
        sourceListingId: `m8-imp-${i}`,
        sourceUrl: `https://partner.example.com/m8/${i}`,
        sourceRecordKey: `synthetic_test::m8-imp-${i}`,
        sourceStatus: i < 15 ? 'pending_verification' : 'available',
        lastCheckedAt: new Date(now - i * 10000),
        normalized: {
          title: `Queue Check ${i}`,
          location: { city: 'Ahmedabad', locality: 'Bodakdev' },
          pricing: { numericPriceInr: 7500000 },
        },
      });
      const title = `Moderation Check ${i}`;
      bulkProp.push({
        title,
        description: 'Property moderation index verification item.',
        price: 8200000,
        propertyType: 'Apartment',
        listingType: 'Buy',
        location: 'Bodakdev, Ahmedabad',
        bedrooms: 3,
        bathrooms: 2,
        areaSqFt: 1500,
        imageUrl: 'https://cdn.example.com/m8.jpg',
        approvalStatus: i < 10 ? 'Pending Approval' : 'Approved',
        availabilityStatus: 'Available',
        searchTokens: extractSearchTokens({
          title,
          location: 'Bodakdev, Ahmedabad',
          description: 'Property moderation index verification item.',
        }),
        createdBy: adminAuth.user._id,
        createdAt: new Date(now - i * 10000),
      });
    }

    await ImportedProperty.collection.insertMany(bulkImp);
    await Property.collection.insertMany(bulkProp);

    const pendingVerExplain = await mongoose.connection.db
      .collection('importedproperties')
      .find({ sourceStatus: 'pending_verification' })
      .sort({ lastCheckedAt: -1 })
      .limit(15)
      .explain('executionStats');

    const pendingVerTree = JSON.stringify(pendingVerExplain.queryPlanner?.winningPlan || {});
    assert.equal(pendingVerTree.includes('"stage":"COLLSCAN"'), false);
    assert.equal(pendingVerTree.includes('"stage":"SORT"'), false);

    const pendingAppExplain = await mongoose.connection.db
      .collection('properties')
      .find({ approvalStatus: 'Pending Approval' })
      .sort({ createdAt: -1 })
      .limit(15)
      .explain('executionStats');

    const pendingAppTree = JSON.stringify(pendingAppExplain.queryPlanner?.winningPlan || {});
    assert.equal(pendingAppTree.includes('"stage":"COLLSCAN"'), false);
    assert.equal(pendingAppTree.includes('"stage":"SORT"'), false);
  });

  it('2. Unlinks ImportedProperty references atomically when a published EstateDesk Property is deleted', async () => {
    const syncRes = await syncSource({
      sourceSlug: 'synthetic_test',
      triggeredBy: adminAuth.user._id,
      dryRun: false,
    });
    assert.equal(syncRes.executionStatus, 'completed');

    const impDoc = await ImportedProperty.findOne({
      sourceSlug: 'synthetic_test',
      'normalized.pricing.numericPriceInr': { $gt: 0 },
    }).lean();
    assert.ok(impDoc);

    const approveRes = await fetch(`${baseUrl}/imports/properties/${impDoc._id}/review`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ adminReviewStatus: 'approved' }),
    });
    assert.equal(approveRes.status, 200);

    const linkRes = await fetch(`${baseUrl}/imports/properties/${impDoc._id}/link`, {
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
          imageUrl: 'https://assets.estatedesk.example.com/curated/m8-check.jpg',
        },
      }),
    });
    assert.equal(linkRes.status, 200);
    const linkJson = await linkRes.json();
    const publishedId = linkJson.linkedProperty._id;
    assert.ok(publishedId);

    const delRes = await fetch(`${baseUrl}/properties/${publishedId}`, {
      method: 'DELETE',
      headers: {
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
    });
    assert.equal(delRes.status, 200);

    const reloadedImp = await ImportedProperty.findById(impDoc._id).lean();
    assert.equal(reloadedImp.linkedPropertyId, null);
    assert.equal(reloadedImp.linkedAt, null);
  });

  it('3. Enforces RBAC, CSRF protection, untrusted origin rejection, and health availability', async () => {
    // Health endpoint stays accessible
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);

    // Non-admin user blocked from import management endpoints -> 403
    const userImportsRes = await fetch(`${baseUrl}/imports/sync/status`, {
      headers: { Cookie: userAuth.cookieHeader },
    });
    assert.equal(userImportsRes.status, 403);

    // Missing CSRF token on state-changing admin action -> 403
    const noCsrfRes = await fetch(`${baseUrl}/imports/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        Cookie: adminAuth.cookieHeader,
      },
      body: JSON.stringify({ sourceName: 'Bad', records: [] }),
    });
    assert.equal(noCsrfRes.status, 403);

    // Untrusted Origin header rejected -> 403
    const badOriginRes = await fetch(`${baseUrl}/imports/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example.com',
        Cookie: adminAuth.cookieHeader,
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ sourceName: 'Bad', records: [] }),
    });
    assert.equal(badOriginRes.status, 403);
  });
});
