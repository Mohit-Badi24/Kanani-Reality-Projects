import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import { createApiLimiter, createAuthLimiter } from '../middleware/rateLimitMiddleware.js';
import Property from '../models/Property.js';
import Session from '../models/Session.js';
import {
  MemoryCache,
  buildNormalizedCacheKey,
  propertyCache,
} from '../utils/cache.js';

describe('Phase 4A: Rate Limiting, In-Memory Cache, Compression & Headers', () => {
  let server;
  let baseUrl;
  let adminCookieHeader;
  let adminCsrfToken;
  let adminSid;

  before(async () => {
    await connectDB();
    propertyCache.clear();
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
    adminCookieHeader = `${accessPair}; ${csrfPair}`;

    const session = await Session.findOne({ revokedAt: null }).sort({ createdAt: -1 }).lean();
    adminSid = session?._id;
  });

  after(async () => {
    if (adminSid) {
      await Session.deleteOne({ _id: adminSid });
    }
    propertyCache.clear();
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  describe('1. MemoryCache Unit Behaviour (TTL, LRU, Coalescing, Normalized Keys)', () => {
    it('supports hit/miss tracking and TTL expiration', async () => {
      const cache = new MemoryCache({ maxEntries: 10, defaultTtlMs: 40 });
      assert.equal(cache.get('missing'), undefined);

      cache.set('k1', { count: 42 }, 40);
      assert.deepEqual(cache.get('k1'), { count: 42 });

      await new Promise((r) => setTimeout(r, 60));
      assert.equal(cache.get('k1'), undefined);
    });

    it('evicts the least-recently-used entry when maxEntries is reached', () => {
      const cache = new MemoryCache({ maxEntries: 2, defaultTtlMs: 5000 });
      cache.set('a', 1);
      cache.set('b', 2);
      // Touch 'a' so 'b' becomes least-recently-used
      assert.equal(cache.get('a'), 1);
      cache.set('c', 3);

      assert.equal(cache.get('b'), undefined, 'LRU key b must be evicted');
      assert.equal(cache.get('a'), 1, 'Recently accessed key a must remain');
      assert.equal(cache.get('c'), 3);
      assert.equal(cache.getStats().evictions, 1);
    });

    it('coalesces concurrent getOrSet requests and prevents stale writes after invalidation', async () => {
      const cache = new MemoryCache({ maxEntries: 10, defaultTtlMs: 5000 });
      let loaderCalls = 0;

      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          cache.getOrSet('stats', async () => {
            loaderCalls += 1;
            await new Promise((r) => setTimeout(r, 30));
            return { total: 8 };
          })
        )
      );

      assert.equal(loaderCalls, 1, 'Concurrent callers must share one loader execution');
      assert.ok(results.every((r) => r.value.total === 8));

      // Verify in-flight invalidation discards stale result
      const stalePromise = cache.getOrSet('race', async () => {
        await new Promise((r) => setTimeout(r, 40));
        return { stale: true };
      });
      await new Promise((r) => setTimeout(r, 10));
      cache.delete('race');
      await stalePromise;
      assert.equal(cache.get('race'), undefined, 'Stale in-flight read must not repopulate cache');
    });

    it('normalizes query parameter order into deterministic keys', () => {
      const k1 = buildNormalizedCacheKey('properties:list', {
        listingType: 'Buy',
        page: 1,
        search: 'Austin',
      });
      const k2 = buildNormalizedCacheKey('properties:list', {
        search: ' Austin ',
        page: 1,
        listingType: 'Buy',
        empty: '',
      });
      const k3 = buildNormalizedCacheKey('properties:list', {
        listingType: 'Rent',
        page: 1,
      });

      assert.equal(k1, k2);
      assert.notEqual(k1, k3);
    });
  });

  describe('2. Property Endpoint Caching & Mutation Invalidation', () => {
    it('caches stats, distinct list queries, and details, and invalidates on POST/PUT/DELETE', async () => {
      propertyCache.clear();

      // Cache miss -> hit for stats
      const statsRes1 = await fetch(`${baseUrl}/properties/stats`);
      assert.equal(statsRes1.status, 200);
      const stats1 = await statsRes1.json();
      const missesAfterFirst = propertyCache.getStats().misses;

      const statsRes2 = await fetch(`${baseUrl}/properties/stats`);
      assert.equal(statsRes2.status, 200);
      const hitsAfterSecond = propertyCache.getStats().hits;
      assert.ok(hitsAfterSecond >= 1);
      assert.equal(propertyCache.getStats().misses, missesAfterFirst);

      // Separate query params create separate cache entries
      await fetch(`${baseUrl}/properties?listingType=Buy&page=1`);
      await fetch(`${baseUrl}/properties?listingType=Rent&page=1`);
      assert.ok(propertyCache.size() >= 3);

      // Create property -> invalidates stats and list caches
      const createRes = await fetch(`${baseUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminCookieHeader,
          'X-CSRF-Token': adminCsrfToken,
        },
        body: JSON.stringify({
          title: 'Phase4A Cache Test Penthouse',
          description: 'Verification property for Phase 4A cache invalidation testing.',
          price: 980000,
          propertyType: 'Apartment',
          listingType: 'Buy',
          location: 'Austin, TX',
          bedrooms: 3,
          bathrooms: 2,
          areaSqFt: 2100,
          imageUrl:
            'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
        }),
      });
      assert.equal(createRes.status, 201);
      const createdId = (await createRes.json()).property._id;

      // Stats reflects incremented total immediately
      const statsAfterCreate = await (await fetch(`${baseUrl}/properties/stats`)).json();
      assert.equal(statsAfterCreate.stats.totalProperties, stats1.stats.totalProperties + 1);

      // Detail endpoint caches and invalidates on PUT, and exposes no private user/admin fields
      const detail1 = await (await fetch(`${baseUrl}/properties/${createdId}`)).json();
      assert.equal(detail1.property.price, 980000);
      assert.equal(detail1.property.searchTokens, undefined);
      assert.equal(detail1.property.createdBy?._id, undefined);
      assert.equal(detail1.property.createdBy?.email, undefined);
      assert.equal(detail1.property.createdBy?.role, undefined);
      assert.ok(detail1.property.createdBy?.name);
      await fetch(`${baseUrl}/properties/${createdId}`); // cache hit

      const updateRes = await fetch(`${baseUrl}/properties/${createdId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          Cookie: adminCookieHeader,
          'X-CSRF-Token': adminCsrfToken,
        },
        body: JSON.stringify({ price: 995000 }),
      });
      assert.equal(updateRes.status, 200);

      const detailAfterUpdate = await (await fetch(`${baseUrl}/properties/${createdId}`)).json();
      assert.equal(detailAfterUpdate.property.price, 995000);

      // Delete -> invalidates stats, list, and detail
      const delRes = await fetch(`${baseUrl}/properties/${createdId}`, {
        method: 'DELETE',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: adminCookieHeader,
          'X-CSRF-Token': adminCsrfToken,
        },
      });
      assert.equal(delRes.status, 200);

      const statsAfterDelete = await (await fetch(`${baseUrl}/properties/stats`)).json();
      assert.equal(statsAfterDelete.stats.totalProperties, stats1.stats.totalProperties);
      assert.equal((await fetch(`${baseUrl}/properties/${createdId}`)).status, 404);
    });
  });

  describe('3. Rate Limiting (Normal, Exceeded 429, Login, Concurrent)', () => {
    it('returns standard RateLimit headers on main API and 429 via errorHandler when limit is exceeded', async () => {
      const normalRes = await fetch(`${baseUrl}/properties?limit=2`);
      assert.equal(normalRes.status, 200);
      const hasRateHeader =
        normalRes.headers.has('ratelimit-limit') || normalRes.headers.has('ratelimit');
      assert.ok(hasRateHeader, 'Standard RateLimit headers must be present');

      // Test isolated Express instance with small limits to deterministically trigger 429
      const testApp = express();
      testApp.use(express.json());
      testApp.use('/api', createApiLimiter({ windowMs: 60000, limit: 4 }));
      testApp.post(
        '/api/auth/login',
        createAuthLimiter({ windowMs: 60000, limit: 2 }),
        (_req, res) => res.json({ success: true })
      );
      testApp.get('/api/ping', (_req, res) => res.json({ ok: true }));
      testApp.use(errorHandler);

      const rlServer = testApp.listen(0);
      const rlPort = rlServer.address().port;
      try {
        // Login limiter allows 2 attempts, 3rd returns 429 without sensitive info
        const l1 = await fetch(`http://127.0.0.1:${rlPort}/api/auth/login`, { method: 'POST' });
        const l2 = await fetch(`http://127.0.0.1:${rlPort}/api/auth/login`, { method: 'POST' });
        const l3 = await fetch(`http://127.0.0.1:${rlPort}/api/auth/login`, { method: 'POST' });
        assert.equal(l1.status, 200);
        assert.equal(l2.status, 200);
        assert.equal(l3.status, 429);
        const l3Json = await l3.json();
        assert.equal(l3Json.success, false);
        assert.match(l3Json.message, /too many authentication attempts/i);

        // General API limiter exceeded by concurrent burst -> returns 429
        const burst = await Promise.all(
          Array.from({ length: 4 }, () => fetch(`http://127.0.0.1:${rlPort}/api/ping`))
        );
        assert.ok(burst.some((r) => r.status === 429));

        // Health endpoint remains accessible (skip: /health) even when API limiter is exhausted
        const healthApp = express();
        healthApp.set('trust proxy', false);
        healthApp.get('/api/health', (_req, res) => res.json({ success: true }));
        healthApp.use('/api', createApiLimiter({ windowMs: 60000, limit: 1 }));
        healthApp.get('/api/ping', (_req, res) => res.json({ ok: true }));
        healthApp.use(errorHandler);
        const hSrv = healthApp.listen(0);
        const hPort = hSrv.address().port;
        try {
          await fetch(`http://127.0.0.1:${hPort}/api/ping`, {
            headers: { 'X-Forwarded-For': '10.0.0.1' },
          });
          // Spoofing X-Forwarded-For must NOT bypass rate limit when trust proxy is false
          const spoofedBlocked = await fetch(`http://127.0.0.1:${hPort}/api/ping`, {
            headers: { 'X-Forwarded-For': '10.0.0.99' },
          });
          assert.equal(spoofedBlocked.status, 429);

          const healthRes = await fetch(`http://127.0.0.1:${hPort}/api/health`);
          assert.equal(healthRes.status, 200);
        } finally {
          await new Promise((resolve) => hSrv.close(resolve));
        }
      } finally {
        await new Promise((resolve) => rlServer.close(resolve));
      }
    });
  });

  describe('4. Compression, Helmet Security Headers & Cache-Control Headers', () => {
    it('sets Helmet security headers (without HSTS in HTTP dev), compresses large responses, and isolates no-store', async () => {
      // Property list > 1KB should negotiate gzip compression when Accept-Encoding: gzip is sent
      const listRes = await fetch(`${baseUrl}/properties?limit=12`, {
        headers: { 'Accept-Encoding': 'gzip' },
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.headers.get('x-powered-by'), null);
      assert.equal(listRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(listRes.headers.get('x-frame-options'), 'DENY');
      assert.equal(listRes.headers.get('referrer-policy'), 'no-referrer');
      assert.ok(listRes.headers.get('content-security-policy'));
      assert.equal(listRes.headers.get('strict-transport-security'), null);
      assert.equal(listRes.headers.get('content-encoding'), 'gzip');
      assert.match(listRes.headers.get('cache-control') || '', /^public/i);

      // Auth & User routes must send Cache-Control: no-store and NOT be stored in propertyCache
      const cacheKeysBefore = propertyCache.size();
      const meRes = await fetch(`${baseUrl}/auth/me`, {
        headers: { Cookie: adminCookieHeader },
      });
      assert.equal(meRes.status, 200);
      assert.match(meRes.headers.get('cache-control') || '', /no-store/i);

      const usersRes = await fetch(`${baseUrl}/users?page=1&limit=5`, {
        headers: { Cookie: adminCookieHeader },
      });
      assert.equal(usersRes.status, 200);
      assert.match(usersRes.headers.get('cache-control') || '', /no-store/i);
      assert.equal(propertyCache.size(), cacheKeysBefore, 'Auth/user calls must not enter propertyCache');
    });
  });

  describe('5. MongoDB waitQueueTimeoutMS Error Handling', () => {
    it('maps MongoWaitQueueTimeoutError to 503 via errorHandler', () => {
      const wqErr = new Error('Timed out while checking out a connection from connection pool');
      wqErr.name = 'MongoWaitQueueTimeoutError';

      let capturedStatus = null;
      let capturedBody = null;
      const mockRes = {
        status(code) {
          capturedStatus = code;
          return this;
        },
        json(payload) {
          capturedBody = payload;
          return this;
        },
      };

      errorHandler(wqErr, {}, mockRes, () => {});
      assert.equal(capturedStatus, 503);
      assert.equal(capturedBody.success, false);
      assert.match(capturedBody.message, /temporarily unavailable/i);
    });
  });
});
