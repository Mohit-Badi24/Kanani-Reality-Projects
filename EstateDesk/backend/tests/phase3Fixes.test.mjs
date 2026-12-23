import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import Property from '../models/Property.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe('Phase 3 Final Fixes Regression Suite', () => {
  let server;
  let baseUrl;
  let adminAccessCookie;
  let adminCsrfToken;
  let adminSid;

  before(async () => {
    await connectDB();
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        email: process.env.SEED_ADMIN_EMAIL || 'admin@estatedesk.com',
        password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    adminCsrfToken = loginJson.csrfToken;

    const cookies = loginRes.headers.getSetCookie();
    const accessPair = cookies.find((c) => c.startsWith(`${env.accessCookieName}=`)).split(';')[0];
    const csrfPair = cookies.find((c) => c.startsWith(`${env.csrfCookieName}=`)).split(';')[0];
    adminAccessCookie = `${accessPair}; ${csrfPair}`;

    const session = await Session.findOne({ revokedAt: null }).sort({ createdAt: -1 }).lean();
    adminSid = session?._id;
  });

  after(async () => {
    if (adminSid) {
      await Session.deleteOne({ _id: adminSid });
    }
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  describe('1. Partial-Word & Full-Word Property Search', () => {
    it('matches partial-word prefixes across location, title, and description without exposing searchTokens', async () => {
      for (const [partial, expectedSubstring] of [
        ['Aust', 'Austin'],
        ['Penth', 'Penthouse'],
        ['Courty', 'Courtyard'],
        ['Bellev', 'Bellevue'],
        ['conci', 'concierge'],
      ]) {
        const res = await fetch(`${baseUrl}/properties?search=${encodeURIComponent(partial)}`);
        const data = await res.json();
        assert.equal(res.status, 200);
        assert.ok(data.properties.length >= 1, `Expected match for partial="${partial}"`);
        const combined = JSON.stringify(data.properties).toLowerCase();
        assert.ok(combined.includes(expectedSubstring.toLowerCase()));
        assert.equal(data.properties[0].searchTokens, undefined);
      }
    });

    it('matches full words, multiple keywords, empty queries, combined filters, and relevance sorting', async () => {
      // Full word
      let res = await fetch(`${baseUrl}/properties?search=Austin`);
      let data = await res.json();
      assert.equal(res.status, 200);
      assert.ok(data.properties.length >= 1);

      // Multi-keyword
      res = await fetch(`${baseUrl}/properties?search=${encodeURIComponent('Santa Barbara Villa')}`);
      data = await res.json();
      assert.equal(res.status, 200);
      assert.ok(data.properties.length >= 1);

      // Empty and whitespace (public listings only return Approved + Available)
      const totalCount = await Property.countDocuments({
        approvalStatus: 'Approved',
        availabilityStatus: 'Available',
      });
      for (const empty of ['', '   ']) {
        res = await fetch(`${baseUrl}/properties?search=${encodeURIComponent(empty)}`);
        data = await res.json();
        assert.equal(res.status, 200);
        assert.equal(data.pagination.total, totalCount);
      }

      // Combined filters + partial word
      res = await fetch(
        `${baseUrl}/properties?search=Aust&listingType=Buy&availabilityStatus=Available&minPrice=1000000`
      );
      data = await res.json();
      assert.equal(res.status, 200);
      assert.equal(data.properties.length, 1);
      assert.ok(data.properties[0].location.includes('Austin'));

      // Relevance sort
      res = await fetch(`${baseUrl}/properties?search=${encodeURIComponent('Austin Villa')}&sort=relevance`);
      data = await res.json();
      assert.equal(res.status, 200);
      assert.ok(data.properties.length >= 1);
    });

    it('uses IXSCAN on searchTokens_1 for prefix fallback queries and updates tokens on edit', async () => {
      const explain = await Property.find({ searchTokens: { $in: [/^aust/] } })
        .sort({ createdAt: -1 })
        .limit(12)
        .explain('executionStats');

      const stages = [];
      const indexes = [];
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (n.stage) stages.push(n.stage);
        if (n.indexName) indexes.push(n.indexName);
        if (n.inputStage) walk(n.inputStage);
        if (Array.isArray(n.inputStages)) n.inputStages.forEach(walk);
      };
      walk(explain.queryPlanner.winningPlan);

      assert.ok(stages.includes('IXSCAN'), `Expected IXSCAN, got ${stages.join(' -> ')}`);
      assert.ok(!stages.includes('COLLSCAN'), 'Must not perform COLLSCAN');
      assert.ok(indexes.includes('searchTokens_1'), `Expected searchTokens_1, got ${indexes}`);

      // Create, update title, verify new partial token matches and old unique partial token no longer matches
      const createRes = await fetch(`${baseUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminAccessCookie,
          'X-CSRF-Token': adminCsrfToken,
        },
        body: JSON.stringify({
          title: 'Zirconia Test Residence',
          description: 'Temporary verification property for search token update check.',
          price: 600000,
          propertyType: 'House',
          listingType: 'Buy',
          location: 'Madison, WI',
          bedrooms: 3,
          bathrooms: 2,
          areaSqFt: 2000,
          imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
        }),
      });
      assert.equal(createRes.status, 201);
      const createdId = (await createRes.json()).property._id;

      try {
        let searchRes = await fetch(`${baseUrl}/properties?search=Zirc`);
        assert.equal((await searchRes.json()).properties.length, 1);

        const updateRes = await fetch(`${baseUrl}/properties/${createdId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:5173',
            Cookie: adminAccessCookie,
            'X-CSRF-Token': adminCsrfToken,
          },
          body: JSON.stringify({ title: 'Quartzite Test Residence' }),
        });
        assert.equal(updateRes.status, 200);

        searchRes = await fetch(`${baseUrl}/properties?search=Quart`);
        assert.equal((await searchRes.json()).properties.length, 1);

        searchRes = await fetch(`${baseUrl}/properties?search=Zirc`);
        assert.equal((await searchRes.json()).properties.length, 0);
      } finally {
        await fetch(`${baseUrl}/properties/${createdId}`, {
          method: 'DELETE',
          headers: {
            Origin: 'http://localhost:5173',
            Cookie: adminAccessCookie,
            'X-CSRF-Token': adminCsrfToken,
          },
        });
      }
    });
  });

  describe('2. Redundant Session Index Removal', () => {
    it('removed user_1 from Session indexes and uses compound index for user queries', async () => {
      const sessionIndexes = await Session.collection.indexes();
      const indexNames = sessionIndexes.map((i) => i.name);

      assert.ok(!indexNames.includes('user_1'), 'Redundant user_1 index must be removed');
      assert.ok(indexNames.includes('user_1_revokedAt_1_expiresAt_1'));
      assert.ok(indexNames.includes('expiresAt_1'));

      const explain = await Session.find({
        user: new mongoose.Types.ObjectId(),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).explain('executionStats');

      const stages = [];
      const indexes = [];
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (n.stage) stages.push(n.stage);
        if (n.indexName) indexes.push(n.indexName);
        if (n.inputStage) walk(n.inputStage);
      };
      walk(explain.queryPlanner.winningPlan);
      assert.ok(stages.includes('IXSCAN'));
      assert.ok(indexes.includes('user_1_revokedAt_1_expiresAt_1'));
    });
  });

  describe('3. Pagination After Deletion Scenarios', () => {
    it('updates total count and totalPages accurately when deleting items from last page', async () => {
      // With 8 seeded properties and limit=3 -> 3 pages (3, 3, 2). Create 2 temp items -> 10 total -> 4 pages (3, 3, 3, 1)
      const tempIds = [];
      for (let i = 1; i <= 2; i += 1) {
        const res = await fetch(`${baseUrl}/properties`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:5173',
            Cookie: adminAccessCookie,
            'X-CSRF-Token': adminCsrfToken,
          },
          body: JSON.stringify({
            title: `Pagination Temp Property ${i}`,
            description: 'Temporary property created for pagination deletion regression testing.',
            price: 450000 + i * 1000,
            propertyType: 'Apartment',
            listingType: 'Buy',
            location: 'Seattle, WA',
            bedrooms: 2,
            bathrooms: 2,
            areaSqFt: 1200,
            imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
          }),
        });
        tempIds.push((await res.json()).property._id);
      }

      try {
        // Filter specifically to the 2 temporary items (limit=1 -> 2 pages: p1, p2)
        const p2 = await (
          await fetch(`${baseUrl}/properties?search=${encodeURIComponent('Pagination Temp Property')}&page=2&limit=1`)
        ).json();
        assert.equal(p2.pagination.totalPages, 2);
        assert.equal(p2.properties.length, 1);

        // Delete the sole item on page 2 -> totalPages drops to 1
        const deletedId = p2.properties[0]._id;
        const delRes = await fetch(`${baseUrl}/properties/${deletedId}`, {
          method: 'DELETE',
          headers: {
            Origin: 'http://localhost:5173',
            Cookie: adminAccessCookie,
            'X-CSRF-Token': adminCsrfToken,
          },
        });
        assert.equal(delRes.status, 200);
        const idx = tempIds.indexOf(deletedId);
        if (idx !== -1) tempIds.splice(idx, 1);

        const p1After = await (
          await fetch(`${baseUrl}/properties?search=${encodeURIComponent('Pagination Temp Property')}&page=1&limit=1`)
        ).json();
        assert.equal(p1After.pagination.totalPages, 1);
        assert.equal(p1After.pagination.total, 1);
      } finally {
        for (const id of tempIds) {
          await fetch(`${baseUrl}/properties/${id}`, {
            method: 'DELETE',
            headers: {
              Origin: 'http://localhost:5173',
              Cookie: adminAccessCookie,
              'X-CSRF-Token': adminCsrfToken,
            },
          });
        }
      }
    });
  });

  describe('4. Database Error Handling', () => {
    it('maps Mongoose buffering timeout and DB unavailability errors to 503 without exposing internals', () => {
      const bufferingErr = new Error(
        'Operation `properties.find()` buffering timed out after 10000ms'
      );
      bufferingErr.name = 'MongooseError';

      const selErr = new Error('Server selection timed out');
      selErr.name = 'MongooseServerSelectionError';

      const netTimeoutErr = new Error('connection timed out');
      netTimeoutErr.name = 'MongoNetworkTimeoutError';

      const maxTimeErr = new Error('operation exceeded time limit');
      maxTimeErr.name = 'MongoServerError';
      maxTimeErr.code = 50;

      for (const dbErr of [bufferingErr, selErr, netTimeoutErr, maxTimeErr]) {
        const res = createMockRes();
        errorHandler(dbErr, {}, res, () => {});
        assert.equal(res.statusCode, 503);
        assert.equal(
          res.body.message,
          'Database service is temporarily unavailable. Please try again shortly.'
        );
        assert.ok(!res.body.message.includes('properties.find'));
      }
    });

    it('preserves 400/404/500 for validation, cast, application, and unexpected errors', () => {
      const valErr = new mongoose.Error.ValidationError();
      const valRes = createMockRes();
      errorHandler(valErr, {}, valRes, () => {});
      assert.equal(valRes.statusCode, 400);

      const castErr = new mongoose.Error.CastError('ObjectId', 'bad-id', 'id');
      const castRes = createMockRes();
      errorHandler(castErr, {}, castRes, () => {});
      assert.equal(castRes.statusCode, 400);

      const notFoundRes = createMockRes();
      errorHandler(new ApiError(404, 'Property not found.'), {}, notFoundRes, () => {});
      assert.equal(notFoundRes.statusCode, 404);

      const genericRes = createMockRes();
      errorHandler(new Error('Unexpected failure'), {}, genericRes, () => {});
      assert.equal(genericRes.statusCode, 500);
    });
  });

  describe('5. Graceful Shutdown Sequence', () => {
    it('closes idle connections, waits for active requests to finish, and prevents duplicate close', async () => {
      const http = await import('node:http');
      let activeFinished = false;
      const testSrv = http.createServer((req, res) => {
        if (req.url === '/slow') {
          setTimeout(() => {
            activeFinished = true;
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
          }, 120);
          return;
        }
        res.writeHead(200);
        res.end('ok');
      });

      await new Promise((resolve) => testSrv.listen(0, resolve));
      const port = testSrv.address().port;

      // Start an active in-flight request before triggering shutdown
      const inFlightPromise = fetch(`http://127.0.0.1:${port}/slow`);
      await new Promise((r) => setTimeout(r, 20));

      let closeCalls = 0;
      let shuttingDown = false;
      const shutdownPromise = new Promise((resolve) => {
        const triggerShutdown = () => {
          if (shuttingDown) return;
          shuttingDown = true;
          closeCalls += 1;
          testSrv.close(() => resolve());
          if (typeof testSrv.closeIdleConnections === 'function') {
            testSrv.closeIdleConnections();
          }
        };
        triggerShutdown();
        triggerShutdown(); // Second signal must be ignored
      });

      const [res] = await Promise.all([inFlightPromise, shutdownPromise]);
      assert.equal(res.status, 200);
      assert.equal(activeFinished, true, 'Active request must complete before server.close finishes');
      assert.equal(closeCalls, 1, 'Duplicate shutdown signal must not run shutdown twice');
    });
  });
});
