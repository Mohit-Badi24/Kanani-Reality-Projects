# EstateDesk — Phase 4: Backend Scalability & Performance Audit

**Audit Date:** December 18, 2026  
**Scope:** Read-only backend scalability, API performance, caching strategy, background processing, concurrency/resource management, and load-testing plan across `d:\practice\estatedesk`.  
**Strict Constraints Observed:** No source code was modified, no dependencies were installed, no database schemas/indexes were changed, and no Redis or background queues were implemented. All latency/concurrency bottlenecks identified below are analytical estimates derived from code inspection (`ESTATEDESK_AUDIT.md`, `DATABASE_OPTIMIZATION_NOTES.md`, `PHASE3_VERIFICATION_REPORT.md`, and live source files); no load testing has been executed yet.

---

## Current Architecture Overview

- **Runtime:** Single-process Node.js (`v22.20.0`, ES Modules) running Express `5.3.0` (`backend/server.js` + `backend/app.js`).
- **Database:** MongoDB connected via Mongoose `9.13.6` (`maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, `maxTimeMS(5000)` on read/aggregation queries).
- **Authentication:** `HttpOnly` JWT cookies (`ed_access` 15m, `ed_refresh` 7d), SHA-256 hashed MongoDB `Session` records with rotation & reuse detection, and double-submit `ed_csrf` / `X-CSRF-Token` + trusted origin checks.
- **Middleware Stack (`app.js`):** `cors` -> `cookieParser` -> `express.json({ limit: '1mb' })` -> `express.urlencoded({ extended: true })` -> `/api/health` -> `/api/auth`, `/api/properties`, `/api/users` -> `notFoundHandler` -> `errorHandler`.

---

## 1. API Performance Analysis

### Route-by-Route Inspection

| Endpoint | DB Queries per Call | Key Findings & Bottleneck Risk |
| :--- | :---: | :--- |
| `GET /api/properties/stats` | `1` (`$facet` aggregation) | **Highest Read Bottleneck.** Scans the entire `properties` collection on every call because `$facet` has no `$match` filter. Called automatically by `HomePage`, `UserDashboardPage`, and `AdminDashboardPage` with zero caching. |
| `GET /api/properties` | `2` (up to `4` on partial/0-hit search) | **High Traffic Bottleneck.** (1) Executes `countDocuments(filter)` on every page request even when `filter` is empty (`estimatedDocumentCount()` would be O(1) metadata). (2) When `$text` returns `0` matches (e.g., unmatched terms or typos), falls back and runs 2 more queries against `searchTokens` (`4` DB queries total). (3) `LIST_PROJECTION` includes full `description` (up to `3,000` chars per item), inflating JSON payload size when cards only render 2 lines. |
| `GET /api/properties/:id` | `2` (`findById` + `populate('createdBy', 'name')`) | **Low-Medium Risk.** Fast `_id` lookup + lean projection, though uncached for popular listings. |
| `POST /api/auth/login` | `2` (`User.findOne` + `Session.create`) | **CPU & Brute-Force Bottleneck.** `bcrypt.compare` (10 rounds) runs on Node's `libuv` threadpool (default 4 threads). No rate limiting exists, allowing concurrent login bursts or brute-force attempts to saturate CPU/threadpool. |
| `POST /api/auth/register` | `3` (`User.exists` + `User.create` + `Session.create`) | **CPU & Abuse Risk.** `bcrypt.genSalt` + `bcrypt.hash` on `libuv` threadpool with no rate limiting against automated signups. |
| `POST /api/auth/refresh` | `2–3` (`Session.findOneAndUpdate`, `User.findById`) | **Minor Query Optimization Gap.** `User.findById(updatedSession.user).select('-password')` (`authController.js` line 192) omits `.lean()`. |
| `GET /api/auth/me` | `2` (`Session.findById` + `User.findById`) | **Frequent Call.** Called on every frontend page load/refresh by `AuthContext.jsx`. Both queries are lean `_id` lookups (fast), though every protected route repeats these 2 queries via `authenticate`. |
| `GET /api/users` | `5` (`2` in `authenticate` + `3` in `getAllUsers`) | **Admin-Only Medium Risk.** Runs `User.find`, `User.countDocuments`, and `User.aggregate($group)`. Optional `?search=` uses unindexed `$regex` `$or` on `name`/`email`. Acceptable for low-frequency admin usage; degrades if user count grows large. |
| `POST/PUT/DELETE /api/properties` | `3–4` (`2` in `authenticate` + `1–2` write/lookup) | **Low Traffic.** Admin-only; `PUT` fetches existing `{ title, location, description }` when text fields change to rebuild `searchTokens`. |
| `GET /api/health` | `0` (`readyState === 1`) | **Fast.** In-memory state check; does not verify live MongoDB round-trip (`db.admin().ping()`). |

### Frontend-Induced Request Amplification Observed
- **`AdminDashboardPage.jsx` (lines 41–61):** `fetchAdminData()` calls `getProperties`, `getPropertyStats`, and `getAllUsers` together in `Promise.all` whenever `propertyPage`, `searchQuery`, or `userPage` changes—meaning paging properties redundantly re-queries `/api/users` and `/api/properties/stats`, and paging users redundantly re-queries `/api/properties` and `/api/properties/stats`.
- **`PropertiesPage.jsx` (lines 206–226):** Numeric `minPrice`/`maxPrice` inputs fire `GET /api/properties` on every keystroke without debouncing or `AbortController`.

### Missing Transport & Protection Middleware (`app.js`)
- **No Rate Limiting:** Zero protection on auth (`bcrypt` CPU protection) or public search/stats endpoints.
- **No Compression:** `compression` middleware is absent, sending uncompressed JSON payloads across listing responses.

---

## 2. Caching Strategy

### Endpoint Suitability Evaluation

| Data / Endpoint | Cacheable? | Recommended TTL / Invalidation | Security Considerations |
| :--- | :---: | :--- | :--- |
| **Property Statistics (`GET /api/properties/stats`)** | **Yes (High Priority)** | TTL `60s` + explicit invalidation on property `POST`/`PUT`/`DELETE`. | Public, non-sensitive aggregate counts; safe to cache in memory and set `Cache-Control: public, max-age=30`. |
| **Property Listings (`GET /api/properties`)** | **Yes (Selective)** | Short TTL `30s` on normalized query keys (especially default homepage `limit=6&sort=newest` and popular non-search filters) + invalidation on property mutations. | Public data (`searchTokens` and creator emails already excluded). Cap cached key count to prevent cache-busting memory exhaustion from arbitrary query strings. |
| **Property Details (`GET /api/properties/:id`)** | **Yes (Medium Priority)** | TTL `60s` keyed by property ID + invalidation on `PUT`/`DELETE` of that ID. | Public listing details (`createdBy` exposes only `name`). |
| **Admin Dashboard Stats (`userStats` inside `GET /api/users`)** | **No / Defer** | Not recommended at current scale. | Admin-only endpoint mixing user directory records and stats. Low traffic; keep uncached (`Cache-Control: no-store`). |
| **User Profiles & Auth Sessions (`/api/auth/*`, `/api/users`)** | **Never in Shared Cache** | Must NEVER be cached in shared or HTTP public caches. | Enforce `Cache-Control: no-store` to prevent proxy/browser caching of sensitive user/CSRF/session state. |

### Comparison: No Caching vs In-Memory Caching vs Redis Caching

| Criteria | No Caching | In-Memory Caching (TTL + LRU Cap) | Redis Caching |
| :--- | :--- | :--- | :--- |
| **Infrastructure & Cost** | None | None (built into Node process) | Extra Redis service / memory / ops |
| **Read Latency** | DB round-trip (`$facet` full scan on `/stats`) | Sub-millisecond for cache hits | Network hop (~1–2ms) |
| **Invalidation** | Not needed | Instant synchronous `clear()` / `del()` inside single Node process | Pub/Sub or shared key deletion across multiple API instances |
| **Multi-Instance Consistency** | Consistent (DB is source of truth) | Per-process cache (eventual consistency up to TTL if >1 Node instance) | Globally consistent across replicas |
| **Suitability Now** | Bottlenecks on `/stats` under concurrent traffic | **Best fit for current single-instance architecture** | Overengineering until running multiple horizontal API replicas |

**Recommended Approach:** Implement a **bounded in-memory TTL cache** (`maxEntries` LRU cap + short TTLs of 30–60s) with explicit invalidation hooks in `createProperty`, `updateProperty`, and `deleteProperty`—starting with `GET /api/properties/stats` and unfiltered/hot `GET /api/properties` pages, paired with `Cache-Control` headers (`no-store` on `/api/auth/*` and `/api/users*`).

---

## 3. Background Processing Assessment

| Future Use Case | Operational Profile | Queue Needed at Current Scale? | Practical Recommendation |
| :--- | :--- | :---: | :--- |
| **Scheduled Maintenance (Expired Sessions)** | Periodic cleanup | **No** | Already handled natively by MongoDB's TTL index (`Session.expiresAt_1`, `expireAfterSeconds: 0`). |
| **Email Notifications** (welcome, inquiries, alerts) | Low-volume network I/O (`SMTP`/API) | **No** | Use non-blocking async dispatch with timeout/retry logging when implemented; introduce a queue only if bulk campaigns/digests are added. |
| **Image Processing** (uploads, resizing, WebP) | Heavy CPU (`sharp`) + binary storage | **Not yet** (no upload feature today) | When uploads are added, prefer direct-to-object-storage signed URLs + CDN/image-CDN transforms over local Node CPU processing. |
| **Bulk Property Data Imports / MLS Sync** | Large batch writes / parsing | **Yes, when feature is built** | Only add async job tracking (DB-backed job table or queue) if bulk CSV/MLS ingestion is introduced so HTTP requests don't time out. |

**Verdict:** **A dedicated background queue (BullMQ/Redis) is NOT justified at the current project scale.** Avoiding Redis and separate worker processes keeps deployment simple and reliable until long-running batch features (bulk imports or media pipelines) are actually added.

---

## 4. Concurrency and Resource Management

1. **Express Request Handling & Body Limits (`app.js`):**
   - `express.json({ limit: '1mb' })` is properly bounded; `express.urlencoded({ extended: true })` should explicitly set `limit: '100kb'` and `parameterLimit: 100`.
   - Add `compression()` middleware to reduce JSON payload bandwidth on listing endpoints.
2. **HTTP Server Timeouts & Keep-Alive (`server.js`):**
   - `app.listen(env.port)` currently uses Node defaults (`keepAliveTimeout: 5000ms`, `requestTimeout: 300000ms`).
   - Behind standard reverse proxies (Nginx/ALB with 60s idle timeout), Node's 5s `keepAliveTimeout` can cause race-condition `502` errors; configure `server.keepAliveTimeout = 65000`, `server.headersTimeout = 66000`, and `server.requestTimeout = 30000` (preventing slowloris/hung sockets).
3. **MongoDB Connection Pool (`db.js`):**
   - `maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000` are sensible for a single Node process.
   - **Gap:** `waitQueueTimeoutMS` is unset (defaults to `0` = wait indefinitely if all 20 pool sockets are busy). Setting `waitQueueTimeoutMS: 5000` prevents unbounded memory queuing under DB stalls.
4. **Memory Usage & Large Result Handling:**
   - Pagination is safely capped (`maxLimit: 50`) and queries set `maxTimeMS(5000)`.
   - `LIST_PROJECTION` returns full `description` (up to `3,000` chars * `50` items). Truncating/omitting `description` or adding a dedicated summary projection reduces memory and serialization overhead.
5. **CPU / Threadpool Contention (`bcrypt`):**
   - `bcrypt` (cost 10) executes on `libuv`'s 4-thread pool. Setting `UV_THREADPOOL_SIZE` (e.g., `8` on multi-core hosts) + adding strict rate limiting on `/api/auth/login` and `/api/auth/register` prevents auth bursts from starving threadpool I/O.
6. **Graceful Shutdown (`server.js`):**
   - Already robust (`shuttingDown` guard, `server.closeIdleConnections?.()`, `server.close`, `closeDB()`, 10s force timer).

---

## 5. Load Testing Strategy (`k6`)

Use **k6** (free, open-source, scriptable in JS, supports cookie jars and `p95`/`p99` threshold gates) against a **dedicated local or staging test database** (seeded with realistic volumes, e.g., 5,000–25,000 properties and 1,000 test users—never against production).

### Test Scenarios (Weighted Traffic Mix)
1. **Homepage & Stats (`35%`):** `GET /api/properties?limit=6&sort=newest` + `GET /api/properties/stats`
2. **Search & Multi-Filter Directory (`30%`):** Mix of `GET /api/properties?search=Austin`, partial prefix `?search=Aust`, `?listingType=Buy&propertyType=Villa&minPrice=500000&sort=price_asc`, and deep pages (`page=1..10`)
3. **Property Details (`20%`):** `GET /api/properties/:id` across sampled IDs
4. **Authentication Lifecycle (`10%`):** `GET /api/auth/csrf` -> `POST /api/auth/login` -> `GET /api/auth/me` -> `POST /api/auth/refresh` -> `POST /api/auth/logout` (verifying `HttpOnly` cookie jar + `X-CSRF-Token`)
5. **Admin Write Mix (`5%`):** `POST /api/properties` -> `PUT /api/properties/:id` -> `DELETE /api/properties/:id` (with `ed_csrf` + `X-CSRF-Token`, cleaning up created records)

### Ramp Stages & Measurable SLO Targets (To Be Measured, Not Assumed)
- **Stage 1 — Baseline:** `10 VUs` for 1 min (verify 0 errors, baseline `p50`/`p95`).
- **Stage 2 — Moderate Load:** `50 VUs` for 2 min.
- **Stage 3 — Peak Target:** `150 VUs` for 3 min.
- **Stage 4 — Stress / Saturation:** Ramp `150 -> 400 VUs` to identify CPU (`bcrypt`), event-loop, or MongoDB saturation limits.
- **Success Thresholds (Target SLOs):**
  - Read endpoints (`/properties`, `/properties/:id`, `/stats`): `http_req_duration p(95) < 150ms`, `p(99) < 300ms`, `http_req_failed < 0.5%`.
  - Auth endpoints (`/login`, `/register`): `p(95) < 400ms` (reflecting `bcrypt` cost).
  - Zero unexpected `5xx` errors; graceful `429` under rate-limit stress.

---

## 6. Prioritized Architecture Recommendations

### Critical Priority (Implement First)
1. **Rate Limiting on Auth & Public API Routes**
   - **Why:** Prevents `bcrypt` CPU exhaustion, brute-force attacks, and unthrottled search/stats scraping.
   - **Affected Files:** `backend/package.json` (`express-rate-limit`), `backend/app.js`, `backend/routes/authRoutes.js`, new `backend/middleware/rateLimitMiddleware.js`.
   - **Expected Benefits:** Protects server availability and auth security under abuse/traffic spikes.
   - **Complexity:** Low.
   - **Risks:** Overly tight shared-IP limits behind corporate NATs; mitigate with sensible quotas (e.g., 15 req/15m on `/login` & `/register`, 120 req/1m on general `/api`) and `trust proxy` configuration when behind a proxy.
   - **How Tested:** Automated integration test asserting `429` after threshold + normal requests under threshold succeed.

2. **Bounded In-Memory TTL Cache for `/api/properties/stats` & Hot Public Listings**
   - **Why:** Eliminates repeated full-collection `$facet` scans on `/stats` and repeated queries for default homepage/featured listings.
   - **Affected Files:** New `backend/utils/cache.js`, `backend/controllers/propertyController.js`.
   - **Expected Benefits:** Near-zero DB load for `/stats` and hot listing reads, with instant invalidation on admin `POST`/`PUT`/`DELETE`.
   - **Complexity:** Low.
   - **Risks:** Memory growth if cache keys are unbounded; mitigate with strict `maxEntries` cap (e.g., 200 keys) + short TTL (30–60s) and zero caching of auth/user/admin routes.
   - **How Tested:** Unit/integration tests verifying cache hit, TTL expiration, and immediate invalidation on `createProperty`/`updateProperty`/`deleteProperty`.

### High Priority
3. **Response Compression, `Cache-Control` Headers, `helmet`, & Explicit URL-Encoded Limits**
   - **Why:** Reduces JSON response size over the network, enforces `Cache-Control: no-store` on `/api/auth/*` and `/api/users/*`, adds security headers, and tightens body-parser limits.
   - **Affected Files:** `backend/package.json` (`compression`, `helmet`), `backend/app.js`, `backend/routes/authRoutes.js`, `backend/routes/userRoutes.js`.
   - **Expected Benefits:** Lower bandwidth consumption and stronger HTTP/proxy caching hygiene.
   - **Complexity:** Low.
   - **Risks:** `helmet` CSP blocking frontend assets if API serves HTML (not applicable here since Vite serves frontend, though configuring explicit CSP is good practice).
   - **How Tested:** Integration tests checking `Content-Encoding: gzip`, `Cache-Control: no-store` on `/api/auth/me` & `/api/users`, and security headers.

4. **Server & Pool Timeout Hardening + Query/Payload Trimming**
   - **Why:** Prevents reverse-proxy `502` keep-alive races, hung requests, indefinite pool waiting, and oversized list payloads.
   - **Affected Files:** `backend/server.js` (`keepAliveTimeout`, `headersTimeout`, `requestTimeout`), `backend/config/db.js` (`waitQueueTimeoutMS: 5000`), `backend/controllers/propertyController.js` (`estimatedDocumentCount()` when `filter` empty, lean/truncated `description` or summary on list), `backend/controllers/authController.js` (`.lean()` on line 192).
   - **Expected Benefits:** Predictable failure bounds under DB slowdown and smaller listing JSON payloads.
   - **Complexity:** Low-Medium.
   - **Risks:** Ensure `PropertyCard` and `AdminDashboardPage` don't break if `description` is truncated to ~240 chars in list responses (full `description` remains on `GET /api/properties/:id`).
   - **How Tested:** Regression tests checking `PropertyCard`/list responses, `refresh` `.lean()`, and timeout config.

5. **Eliminate Frontend Duplicate Calls & Keystroke Storms**
   - **Why:** Stops `AdminDashboardPage` from re-fetching `/api/users` and `/api/properties/stats` when paging properties, and stops `PropertiesPage` from firing API requests on every `minPrice`/`maxPrice` keystroke.
   - **Affected Files:** `frontend/src/pages/AdminDashboardPage.jsx`, `frontend/src/pages/PropertiesPage.jsx`.
   - **Expected Benefits:** Cuts dashboard API calls by up to two-thirds per interaction and eliminates price-input race conditions.
   - **Complexity:** Low-Medium.
   - **Risks:** Must preserve pagination/delete refresh consistency in `AdminDashboardPage`.
   - **How Tested:** Frontend component/build checks and manual/automated verification of isolated tab fetches and debounced search.

### Medium Priority
6. **Structured Request Logging & Readiness Health Probe**
   - **Why:** Replaces `console.log`/`console.error` with structured JSON logs (`pino-http`) including latency and request IDs, and adds `/api/health/ready` (`db.admin().ping()`).
   - **Affected Files:** `backend/package.json` (`pino`, `pino-http`), `backend/app.js`, `backend/middleware/errorMiddleware.js`.
   - **Complexity:** Low-Medium.
   - **Risks:** Ensure Pino redacts `req.headers.cookie`, `req.headers['x-csrf-token']`, and password fields so secrets never reach logs.
   - **How Tested:** Verify log redaction and `/api/health/ready` response (`200` / `503`).

7. **Execute `k6` Load Test Suite Before/After Caching**
   - **Why:** Replace theoretical estimates with measured `p50`/`p95`/`p99` and RPS baselines.
   - **Affected Files:** `backend/tests/load/k6-estatedesk.js` (or `docs/`).
   - **Complexity:** Medium.
   - **Risks:** Must run only against isolated local/staging DBs.

### Deferred Until Traffic Justifies
8. **Redis (Shared Cache + Distributed Rate Limiting):** Needed only when scaling horizontally across multiple Node.js instances.
9. **Background Queue (BullMQ):** Needed only when bulk CSV/MLS imports, media processing, or bulk email notifications are built.
10. **MongoDB Replica Set / Atlas Search / Cursor Pagination:** Needed only when dataset size (>100k listings) or concurrent read/write volume exceeds single-node MongoDB capacity.

---

## Next Implementation Step

**Next Step Only (Pending Your Approval):**  
Implement **Phase 4A (Low-Complexity, High-Impact Backend Core)**:
1. Add `express-rate-limit` middleware protecting `/api/auth/*` and `/api/*`.
2. Add a bounded in-memory TTL cache (`backend/utils/cache.js`) for `GET /api/properties/stats` and hot `GET /api/properties` / `GET /api/properties/:id` reads with synchronous invalidation on property mutations.
3. Add `compression`, `helmet`, explicit `Cache-Control: no-store` on `/api/auth/*` and `/api/users/*`, HTTP server timeouts (`keepAliveTimeout`, `headersTimeout`, `requestTimeout`), and `waitQueueTimeoutMS: 5000` in `db.js`.

**Stopping here for your review and approval before making any implementation changes.**
