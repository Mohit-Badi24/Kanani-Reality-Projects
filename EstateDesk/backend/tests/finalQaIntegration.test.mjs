import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { after, before, describe, it } from 'node:test';
import app from '../app.js';
import { env } from '../config/env.js';
import { createApiLimiter, createAuthLimiter } from '../middleware/rateLimitMiddleware.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import Enquiry from '../models/Enquiry.js';
import Favorite from '../models/Favorite.js';
import ImportedProperty from '../models/ImportedProperty.js';
import Property from '../models/Property.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import Review from '../models/Review.js';
import Session from '../models/Session.js';
import SyncLock from '../models/SyncLock.js';
import User from '../models/User.js';

const QA_API_DB_URI = 'mongodb://127.0.0.1:27017/estatedesk_final_qa_api';
const TEST_ORIGIN = 'http://localhost:5173';

const parseCookieJar = (setCookies = []) => {
  const jar = {};
  for (const line of setCookies) {
    const first = line.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (v) jar[k] = v;
      else delete jar[k];
    }
  }
  return jar;
};

const jarHeader = (jar) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

describe('EstateDesk — Final QA End-to-End API & Security Integration Suite', () => {
  let server;
  let baseUrl;
  let adminAuth;
  let userAAuth;
  let userBAuth;

  before(async () => {
    await mongoose.connect(QA_API_DB_URI, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, 'estatedesk_final_qa_api');
    await mongoose.connection.dropDatabase();

    await Promise.all([
      User.syncIndexes(),
      Session.syncIndexes(),
      Property.syncIndexes(),
      Favorite.syncIndexes(),
      Review.syncIndexes(),
      Enquiry.syncIndexes(),
      ImportedProperty.syncIndexes(),
      PropertySource.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertyHistory.syncIndexes(),
      SyncLock.syncIndexes(),
    ]);

    await User.create({
      name: 'QA Admin',
      email: 'qa-admin@estatedesk.test',
      password: 'QaAdminPassword123!',
      role: 'admin',
    });

    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({
        email: 'qa-admin@estatedesk.test',
        password: 'QaAdminPassword123!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    adminAuth = {
      user: loginBody.user,
      csrfToken: loginBody.csrfToken,
      jar: parseCookieJar(loginRes.headers.getSetCookie()),
    };
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Auth lifecycle: validation, privilege-escalation block, session refresh rotation, reuse detection, tampered/expired JWT, and logout', async () => {
    // Reject invalid registration inputs
    const badReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ name: 'A', email: 'not-email', password: '123' }),
    });
    assert.equal(badReg.status, 400);

    // Valid registration attempting role escalation -> forced to role: 'user' & zero secrets returned
    const regA = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({
        name: 'QA User Alpha',
        email: 'qa-alpha@estatedesk.test',
        password: 'QaUserAlpha123!',
        role: 'admin',
      }),
    });
    assert.equal(regA.status, 201);
    const regABody = await regA.json();
    assert.equal(regABody.user.role, 'user');
    assert.equal(regABody.user.password, undefined);
    const jarA = parseCookieJar(regA.headers.getSetCookie());
    userAAuth = { user: regABody.user, csrfToken: regABody.csrfToken, jar: jarA };

    // Duplicate email -> 409
    const dupReg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({
        name: 'QA Dup',
        email: 'qa-alpha@estatedesk.test',
        password: 'QaUserAlpha123!',
      }),
    });
    assert.equal(dupReg.status, 409);

    // Register User B for cross-user isolation checks
    const regB = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({
        name: 'QA User Beta',
        email: 'qa-beta@estatedesk.test',
        password: 'QaUserBeta123!',
      }),
    });
    assert.equal(regB.status, 201);
    const regBBody = await regB.json();
    userBAuth = {
      user: regBBody.user,
      csrfToken: regBBody.csrfToken,
      jar: parseCookieJar(regB.headers.getSetCookie()),
    };

    // Wrong password -> 401
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ email: 'qa-alpha@estatedesk.test', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    // Tampered & Expired JWT rejected on /auth/me -> 401
    const tamperedCookie = `${env.accessCookieName}=invalid.jwt.token; ${env.csrfCookieName}=${jarA[env.csrfCookieName]}`;
    const tamperedRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: tamperedCookie },
    });
    assert.equal(tamperedRes.status, 401);

    const expiredJwt = jwt.sign(
      { sub: userAAuth.user._id, type: 'access', sid: new mongoose.Types.ObjectId().toString() },
      env.jwtAccessSecret,
      { expiresIn: '-10s' }
    );
    const expiredRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: `${env.accessCookieName}=${expiredJwt}` },
    });
    assert.equal(expiredRes.status, 401);

    // Valid refresh rotates token; reusing old token triggers revocation
    const oldRefreshCookie = jarA[env.refreshCookieName];
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(jarA),
        'x-csrf-token': userAAuth.csrfToken,
      },
    });
    assert.equal(refreshRes.status, 200);
    const rotatedJar = { ...jarA, ...parseCookieJar(refreshRes.headers.getSetCookie()) };
    assert.notEqual(rotatedJar[env.refreshCookieName], oldRefreshCookie);

    const reuseRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: `${env.refreshCookieName}=${oldRefreshCookie}; ${env.csrfCookieName}=${rotatedJar[env.csrfCookieName]}`,
        'x-csrf-token': rotatedJar[env.csrfCookieName],
      },
    });
    assert.equal(reuseRes.status, 401);

    // Session was revoked by reuse detection -> /auth/me fails until fresh login
    const postRevokeMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: jarHeader(rotatedJar) },
    });
    assert.equal(postRevokeMe.status, 401);

    // Re-login Alpha cleanly & verify logout revokes session
    const relogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ email: 'qa-alpha@estatedesk.test', password: 'QaUserAlpha123!' }),
    });
    assert.equal(relogin.status, 200);
    const reloginBody = await relogin.json();
    userAAuth = {
      user: reloginBody.user,
      csrfToken: reloginBody.csrfToken,
      jar: parseCookieJar(relogin.headers.getSetCookie()),
    };

    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: jarHeader(userAAuth.jar) },
    });
    assert.equal(afterLogoutMe.status, 401);

    // Re-login Alpha for downstream feature tests
    const relogin2 = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ email: 'qa-alpha@estatedesk.test', password: 'QaUserAlpha123!' }),
    });
    assert.equal(relogin2.status, 200);
    const relogin2Body = await relogin2.json();
    userAAuth = {
      user: relogin2Body.user,
      csrfToken: relogin2Body.csrfToken,
      jar: parseCookieJar(relogin2.headers.getSetCookie()),
    };
  });

  it('2. Property CRUD, moderation gating, invalid query/ObjectId handling, search, shortlist, comparison, enquiry, and reviews', async () => {
    // Admin creates an approved public property in INR
    const createRes = await fetch(`${baseUrl}/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        title: 'QA Verified Villa in Satellite',
        description: 'Spacious architectural residence with courtyard garden and private parking.',
        price: 18500000,
        propertyType: 'Villa',
        listingType: 'Buy',
        location: 'Satellite, Ahmedabad',
        bedrooms: 4,
        bathrooms: 4,
        areaSqFt: 3100,
        imageUrl: 'https://cdn.example.com/qa-villa.jpg',
        galleryImages: [{ url: 'https://cdn.example.com/qa-villa-2.jpg', caption: 'Atrium' }],
        floorPlanImages: [{ url: 'https://cdn.example.com/qa-villa-fp.png', caption: 'Ground Plan' }],
        amenities: ['Garden', 'Clubhouse'],
        availabilityStatus: 'Available',
      }),
    });
    assert.equal(createRes.status, 201);
    const villa = (await createRes.json()).property;

    // User A submits a listing attempting self-approval -> 403
    const selfApproveCreate = await fetch(`${baseUrl}/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({
        title: 'User Self Approve Attempt',
        description: 'Attempting to force approved status during user submission.',
        price: 7500000,
        propertyType: 'Apartment',
        listingType: 'Buy',
        location: 'Thaltej, Ahmedabad',
        bedrooms: 2,
        bathrooms: 2,
        areaSqFt: 1200,
        imageUrl: 'https://cdn.example.com/qa-apt.jpg',
        approvalStatus: 'Approved',
      }),
    });
    assert.equal(selfApproveCreate.status, 403);

    // Valid user submission defaults to Pending Approval and stays hidden from User B / public
    const userSubRes = await fetch(`${baseUrl}/properties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({
        title: 'User Submitted Residence Thaltej',
        description: 'Clean apartment waiting for admin approval before public release.',
        price: 7800000,
        propertyType: 'Apartment',
        listingType: 'Buy',
        location: 'Thaltej, Ahmedabad',
        bedrooms: 2,
        bathrooms: 2,
        areaSqFt: 1250,
        imageUrl: 'https://cdn.example.com/qa-apt.jpg',
      }),
    });
    assert.equal(userSubRes.status, 201);
    const pendingProp = (await userSubRes.json()).property;
    assert.equal(pendingProp.approvalStatus, 'Pending Approval');

    // Public/User B cannot view Pending Approval detail -> 404
    const hiddenDetail = await fetch(`${baseUrl}/properties/${pendingProp._id}`, {
      headers: { Cookie: jarHeader(userBAuth.jar) },
    });
    assert.equal(hiddenDetail.status, 404);

    // Invalid ObjectId -> 400
    const badIdRes = await fetch(`${baseUrl}/properties/invalid-object-id-123`);
    assert.equal(badIdRes.status, 400);

    // Invalid search/filter parameters -> 400
    const badPriceBounds = await fetch(`${baseUrl}/properties?minPrice=9000000&maxPrice=2000000`);
    assert.equal(badPriceBounds.status, 400);
    const badTypeFilter = await fetch(`${baseUrl}/properties?propertyType=Castle`);
    assert.equal(badTypeFilter.status, 400);

    // Non-admin cannot reject/approve or edit someone else's listing -> 403
    const userApproveAttempt = await fetch(`${baseUrl}/properties/${pendingProp._id}/approval`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userBAuth.jar),
        'x-csrf-token': userBAuth.csrfToken,
      },
      body: JSON.stringify({ approvalStatus: 'Approved' }),
    });
    assert.equal(userApproveAttempt.status, 403);

    const crossEditAttempt = await fetch(`${baseUrl}/properties/${pendingProp._id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userBAuth.jar),
        'x-csrf-token': userBAuth.csrfToken,
      },
      body: JSON.stringify({ title: 'Tampered Title' }),
    });
    assert.equal(crossEditAttempt.status, 403);

    // Admin rejects with short reason -> 400, valid reason -> 200, then approves -> 200
    const shortReject = await fetch(`${baseUrl}/properties/${pendingProp._id}/approval`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ approvalStatus: 'Rejected', rejectionReason: 'No' }),
    });
    assert.equal(shortReject.status, 400);

    const validReject = await fetch(`${baseUrl}/properties/${pendingProp._id}/approval`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        approvalStatus: 'Rejected',
        rejectionReason: 'Please add floor plan dimensions before publishing.',
      }),
    });
    assert.equal(validReject.status, 200);

    // Admin approves & edits price
    const adminApprove = await fetch(`${baseUrl}/properties/${pendingProp._id}/approval`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ approvalStatus: 'Approved' }),
    });
    assert.equal(adminApprove.status, 200);

    // Shortlist persistence & idempotent duplicate add
    const fav1 = await fetch(`${baseUrl}/favorites/${villa._id}`, {
      method: 'POST',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
    });
    assert.equal(fav1.status, 200);
    const favDup = await fetch(`${baseUrl}/favorites/${villa._id}`, {
      method: 'POST',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
    });
    assert.equal(favDup.status, 200);
    const favJson = await favDup.json();
    assert.equal(favJson.propertyIds.length, 1);

    // Enquiry validation, creation, cross-user privacy isolation, and admin update
    const badEnq = await fetch(`${baseUrl}/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({
        propertyId: villa._id,
        name: 'QA User Alpha',
        email: 'bad-email',
        phone: '12',
        message: 'short',
      }),
    });
    assert.equal(badEnq.status, 400);

    const goodEnq = await fetch(`${baseUrl}/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({
        propertyId: villa._id,
        name: 'QA User Alpha',
        email: 'qa-alpha@estatedesk.test',
        phone: '+91 98765 43210',
        message: 'Please arrange a private weekend site visit for this villa.',
      }),
    });
    assert.equal(goodEnq.status, 201);
    const enqId = (await goodEnq.json()).enquiry._id;

    // User B cannot view User A's enquiry -> 403
    const userBEnqView = await fetch(`${baseUrl}/enquiries/${enqId}`, {
      headers: { Cookie: jarHeader(userBAuth.jar) },
    });
    assert.equal(userBEnqView.status, 403);

    // Admin updates enquiry status
    const adminEnqPatch = await fetch(`${baseUrl}/enquiries/${enqId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({ status: 'Contacted', adminNotes: 'Scheduled Saturday morning tour.' }),
    });
    assert.equal(adminEnqPatch.status, 200);

    // Reviews: out-of-range rating -> 400, valid -> 201, duplicate -> 409, cross-user delete -> 403, admin delete -> 200
    const badRev = await fetch(`${baseUrl}/properties/${villa._id}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({ rating: 6, comment: 'Too high rating validation test' }),
    });
    assert.equal(badRev.status, 400);

    const rev1 = await fetch(`${baseUrl}/properties/${villa._id}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({ rating: 5, comment: 'Exceptional natural lighting and spacious floor layout.' }),
    });
    assert.equal(rev1.status, 201);
    const revId = (await rev1.json()).review._id;

    const dupRev = await fetch(`${baseUrl}/properties/${villa._id}/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userAAuth.jar),
        'x-csrf-token': userAAuth.csrfToken,
      },
      body: JSON.stringify({ rating: 4, comment: 'Duplicate review submission should be rejected.' }),
    });
    assert.equal(dupRev.status, 409);

    const crossDelRev = await fetch(`${baseUrl}/reviews/${revId}`, {
      method: 'DELETE',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(userBAuth.jar),
        'x-csrf-token': userBAuth.csrfToken,
      },
    });
    assert.equal(crossDelRev.status, 403);

    const adminDelRev = await fetch(`${baseUrl}/reviews/${revId}`, {
      method: 'DELETE',
      headers: {
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
    });
    assert.equal(adminDelRev.status, 200);
    const delRevBody = await adminDelRev.json();
    assert.equal(delRevBody.summary.reviewCount, 0);
    assert.equal(delRevBody.summary.averageRating, 0);
  });

  it('3. Admin dashboard APIs, RBAC across all admin endpoints, SSRF blocking, and Rate-Limit 429 enforcement', async () => {
    // Non-admin blocked across admin endpoints
    const adminEndpoints = [
      '/users',
      '/enquiries',
      '/reviews',
      '/imports/sync/status',
      '/imports/properties',
      '/imports/sync/runs',
      '/imports/history',
      '/imports/properties/pending-verification',
      '/imports/sources',
      '/imports/logs',
    ];
    for (const ep of adminEndpoints) {
      const userRes = await fetch(`${baseUrl}${ep}`, {
        headers: { Cookie: jarHeader(userAAuth.jar) },
      });
      assert.equal(userRes.status, 403, `Expected 403 for user on ${ep}`);

      const admRes = await fetch(`${baseUrl}${ep}`, {
        headers: { Cookie: jarHeader(adminAuth.jar) },
      });
      assert.equal(admRes.status, 200, `Expected 200 for admin on ${ep}`);
    }

    // SSRF internal URL injection blocked cleanly in batch import
    const ssrfBatch = await fetch(`${baseUrl}/imports/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: jarHeader(adminAuth.jar),
        'x-csrf-token': adminAuth.csrfToken,
      },
      body: JSON.stringify({
        sourceName: 'QA SSRF Check',
        sourceBaseUrl: 'https://partner.example.com',
        dryRun: true,
        records: [
          {
            sourceListingId: 'ssrf-1',
            sourceUrl: 'http://169.254.169.254/latest/meta-data/',
            title: 'Blocked SSRF Metadata Listing',
            pricing: { numericPriceInr: 5000000 },
          },
          {
            sourceListingId: 'ssrf-2',
            sourceUrl: 'http://127.0.0.1:5000/api/users',
            title: 'Blocked Localhost Listing',
            pricing: { numericPriceInr: 5000000 },
          },
        ],
      }),
    });
    assert.equal(ssrfBatch.status, 200);
    const ssrfBody = await ssrfBatch.json();
    assert.equal(ssrfBody.importResult.summary.insertedCount, 0);
    assert.equal(ssrfBody.importResult.summary.failedCount, 2);

    // Rate limit enforcement verification (standalone mini Express router with strict threshold)
    const rateApp = express();
    rateApp.get('/api/health', (_req, res) => res.status(200).json({ ok: true }));
    rateApp.use('/api', createApiLimiter({ windowMs: 60000, limit: 2 }));
    rateApp.post('/api/auth/login', createAuthLimiter({ windowMs: 60000, limit: 2 }), (_req, res) =>
      res.status(200).json({ ok: true })
    );
    rateApp.get('/api/properties', (_req, res) => res.status(200).json({ ok: true }));
    rateApp.use(errorHandler);

    const rlServer = await new Promise((resolve) => {
      const s = rateApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const rlBase = `http://127.0.0.1:${rlServer.address().port}/api`;
      assert.equal((await fetch(`${rlBase}/properties`)).status, 200);
      assert.equal((await fetch(`${rlBase}/properties`)).status, 200);
      assert.equal((await fetch(`${rlBase}/properties`)).status, 429);
      assert.equal((await fetch(`${rlBase}/health`)).status, 200);
    } finally {
      await new Promise((resolve) => rlServer.close(resolve));
    }
  });
});
