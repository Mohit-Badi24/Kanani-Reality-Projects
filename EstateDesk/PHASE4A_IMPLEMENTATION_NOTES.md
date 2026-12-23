# EstateDesk — Phase 4A Implementation Notes

**Phase:** 4A (Backend Performance and Resource Optimization)  
**Date:** December 18, 2026  
**Scope:** Rate limiting, bounded in-memory TTL/LRU caching, response compression, `Cache-Control: no-store` on private routes, HTTP server timeouts, and MongoDB `waitQueueTimeoutMS`. Phase 4B was not started.

---

## 1. Dependencies Added

Added to `backend/package.json`:
- `express-rate-limit` (`^8.7.6`) — IP-based request throttling and standard `RateLimit-*` headers.
- `compression` (`^1.8.2`) — gzip/deflate HTTP response compression with configurable size threshold.

No Redis, queue, or external infrastructure packages were added.

---

## 2. Files Created & Modified

### Created
- `backend/utils/cache.js` — `MemoryCache` (TTL + LRU eviction + single-flight `getOrSet` + generation-version stale-write guard), `buildNormalizedCacheKey`, shared `propertyCache`, and `invalidatePropertyCaches`.
- `backend/middleware/rateLimitMiddleware.js` — `createAuthLimiter`, `createApiLimiter`, `authLimiter`, and `apiLimiter`.
- `backend/middleware/cacheControlMiddleware.js` — `noStoreCache` middleware setting `Cache-Control: no-store, no-cache, must-revalidate, private` and `Pragma: no-cache`.
- `backend/tests/phase4a.test.mjs` — Automated Phase 4A unit and integration tests.
- `PHASE4A_IMPLEMENTATION_NOTES.md` — Phase 4A documentation.

### Modified
- `backend/package.json` & `backend/package-lock.json` — Added `express-rate-limit` and `compression`; set `--test-concurrency=1` on `npm test`.
- `backend/.env.example` — Documented `TRUST_PROXY`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`, and `AUTH_RATE_LIMIT_MAX`.
- `backend/config/env.js` — Added `trustProxy` and rate-limit configuration parsing.
- `backend/config/db.js` — Added `waitQueueTimeoutMS: 5000` and cleared `propertyCache` on `closeDB()`.
- `backend/server.js` — Set `server.keepAliveTimeout = 65000`, `server.headersTimeout = 66000`, and `server.requestTimeout = 30000` while preserving graceful shutdown.
- `backend/app.js` — Added `app.set('trust proxy', env.trustProxy)`, `compression({ threshold: 1024 })`, explicit `urlencoded` limits (`limit: '100kb', parameterLimit: 100`), `apiLimiter` on `/api`, and `noStoreCache` on `/api/auth` and `/api/users`.
- `backend/routes/authRoutes.js` — Mounted `authLimiter` on `POST /register` and `POST /login`.
- `backend/controllers/propertyController.js` — Integrated `propertyCache` (`getOrSet`) on `getProperties`, `getPropertyStats`, and `getPropertyById`; integrated `invalidatePropertyCaches` on `createProperty`, `updateProperty`, and `deleteProperty`; added `Cache-Control: public` headers on public property GET responses.
- `backend/tests/phase3Fixes.test.mjs` — Scoped pagination deletion test to temporary test items so seeded properties remain intact across sequential test runs.

---

## 3. Rate-Limit Configuration

Implemented in `backend/middleware/rateLimitMiddleware.js` and `backend/app.js`:
- **Proxy / IP Handling:** `app.set('trust proxy', env.trustProxy)` defaults to `false` in local development (preventing `X-Forwarded-For` spoofing) and `1` in `production` (override via `TRUST_PROXY`).
- **General API Limiter (`apiLimiter` on `/api`):** `120` requests per `60s` (`RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX`), skipping `/api/health` so liveness probes are never throttled.
- **Auth Limiter (`authLimiter` on `POST /api/auth/login` & `POST /api/auth/register`):** Stricter `20` attempts per `15m` (`AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX`) to protect `bcrypt` CPU resources and mitigate brute-force attempts.
- **Headers & Error Formatting:** Sends `standardHeaders: true` (`RateLimit-*`), disables legacy `X-RateLimit-*` headers, and forwards exceeded limits through `next(new ApiError(429, ...))` -> `errorHandler` (`{ success: false, message }` with zero sensitive info).

---

## 4. Cache Architecture & Invalidation Strategy

Implemented in `backend/utils/cache.js` (`propertyCache`):
- **Bounded TTL + LRU:** `maxEntries: 200` using `Map` insertion ordering; reads refresh recency (`delete` + `set`), expired entries are purged on access, and full capacity evicts the least-recently-used key.
- **Concurrent Stampede & Stale-Write Protection (`getOrSet`):** Coalesces concurrent misses via an `inFlight` map and tracks a `version` counter so if a mutation invalidates the cache while a DB read is in flight, the stale DB response is discarded instead of overwriting fresh state.
- **Normalized Cache Keys (`buildNormalizedCacheKey`):** Trims, removes empty values, and sorts query keys alphabetically (`?listingType=Buy&page=1` == `?page=1&listingType=Buy`).
- **Cached Endpoints & TTLs:**
  - `GET /api/properties/stats` -> `'properties:stats'` (`60s` TTL)
  - `GET /api/properties` -> `'properties:list?...'` (`30s` TTL)
  - `GET /api/properties/:id` -> `'properties:detail:<id>'` (`60s` TTL)
- **Invalidation:**
  - `createProperty` -> invalidates `'properties:stats'` and all `'properties:list'` entries.
  - `updateProperty` / `deleteProperty` -> invalidates `'properties:stats'`, all `'properties:list'` entries, and `'properties:detail:<id>'`.
  - `closeDB()` -> calls `propertyCache.clear()`.

---

## 5. Security Considerations & Headers

- **Private Routes Never Cached:** `/api/auth/*` and `/api/users/*` are explicitly excluded from `propertyCache` and mount `noStoreCache` (`Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`).
- **Helmet Verification Note:** Code inspection confirmed `helmet` was **not** installed in `backend/package.json` or configured in `backend/app.js` (only `app.disable('x-powered-by')` was present). Per the Phase 4A instruction *"Do not install or configure duplicate Helmet middleware. Preserve existing security-header configuration"*, no Helmet package was added in Phase 4A and `app.disable('x-powered-by')` was preserved.
- **Compression Safety:** `compression({ threshold: 1024 })` skips payloads under `1KB` and respects `x-no-compression` / `no-transform`.

---

## 6. Server Timeout & MongoDB Pool Configuration

- **HTTP Server Timeouts (`backend/server.js`):**
  - `server.keepAliveTimeout = 65000` (65s, exceeding typical 60s reverse-proxy idle timeouts to avoid `502` connection-reuse races).
  - `server.headersTimeout = 66000` (66s, strictly > `keepAliveTimeout`).
  - `server.requestTimeout = 30000` (30s cap on slow/hung requests).
  - Graceful shutdown (`SIGINT`, `SIGTERM`, `unhandledRejection`, `uncaughtException`) preserved.
- **MongoDB Pool (`backend/config/db.js`):**
  - Added `waitQueueTimeoutMS: 5000` alongside `maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`.
  - `errorMiddleware.js` maps `MongoWaitQueueTimeoutError` to HTTP `503 Service Unavailable`.

---

## 7. Tests Performed & Actual Results

1. **`backend` `npm test` (`phase3Fixes.test.mjs` + `phase4a.test.mjs`):**
   - **`16/16` tests passed (`0` failed, `0` deprecation warnings):**
     - `MemoryCache`: hit/miss, TTL expiration, LRU eviction (`maxEntries: 2`), 5-way concurrent `getOrSet` coalescing (1 loader call), in-flight invalidation stale-write discard, and normalized key ordering.
     - Property caching & invalidation: `/stats`, distinct list queries, `/:id` detail cache, and immediate invalidation after `POST`, `PUT`, `DELETE`.
     - Rate limiting: `RateLimit-*` headers on `/api/properties`, `429` JSON response on exceeded `authLimiter` (3rd login attempt) and concurrent `apiLimiter` burst.
     - Compression & headers: `content-encoding: gzip` on `/api/properties?limit=12`, `x-powered-by: null`, `Cache-Control: public` on `/properties`, and `Cache-Control: no-store` on `/api/auth/me` and `/api/users` with zero cache entries added.
     - DB wait-queue timeout: `MongoWaitQueueTimeoutError` mapped to `503` via `errorHandler`.
     - Phase 3 suite: all 8 search, `IXSCAN`, `Session` index, last-page deletion, DB `503`, and graceful shutdown tests passed.
2. **Regression Scripts:**
   - `verify_phase2_auth.mjs` (14 auth/cookie/CSRF/rotation/revocation scenarios): passed (`exit code 0`).
   - `verify_phase3_db.mjs` (9 DB/stats/`explain()`/pagination/empty-DB checks): passed (`exit code 0`).
   - `verify_frontend_axios_refresh.mjs` (3 concurrent `401`s -> 1 `/auth/refresh` + replay): passed (`exit code 0`).
3. **Frontend & Live Proxy:**
   - `frontend` `npm run lint` (`oxlint`): `0 errors`, `1 warning` (`AuthContext.jsx` fast-refresh rule for `useAuth`).
   - `frontend` `npm run build` (`vite build`): succeeded (`440ms`, `112` modules).
   - Live `server.js` + `vite` proxy smoke probe: `{ health: 'connected', frontendStatus: 200, props: { status: 200, enc: 'gzip', rl: '120', cc: 'public, max-age=15' }, csrf: { status: 200, cc: 'no-store, no-cache, must-revalidate, private' } }`.

---

## 8. Remaining Limitations

1. **Single-Process In-Memory Store:** Both `MemoryCache` and `express-rate-limit` default stores are local to a single Node.js process; horizontal multi-instance scaling will require a shared store (e.g., Redis) in a future phase.
2. **Helmet Security Headers Absent:** As verified above, `helmet` is not currently installed in `backend/package.json` / `app.js` (only `x-powered-by` is disabled). Installing/configuring `helmet` can be approved separately if desired.
3. **No Load Benchmark Yet:** Throughput and `p95`/`p99` latency under load have not yet been measured with `k6`.
