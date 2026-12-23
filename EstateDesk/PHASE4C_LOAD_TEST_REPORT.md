# EstateDesk — Phase 4C Load Testing & Performance Benchmark Report

**Date:** December 18, 2026  
**Scope:** Reproducible `k6` load testing, progressive VU scaling (`5 -> 10 -> 25 -> 50 -> 100`), rate-limit verification, cache cold/warm/invalidation comparison, and Node.js / MongoDB resource monitoring in an isolated test environment.  
**Rules Observed:** No production systems or real user data were touched; the normal `estatedesk` development database (`8` properties, `2` users) remained completely isolated and untouched. Zero application source files were modified to pass tests, and Phase 5 has not started.

---

## 1. Environment & Hardware Specifications

### Host Machine (Measured via Node `os` module)
- **OS:** Windows (`win32`, release `10.0.26300`, `x64`)
- **CPU:** `Intel(R) Core(TM) i5-10210U CPU @ 1.60GHz` (`8` logical processors)
- **RAM:** `7.84 GB` total physical memory (`0.52 GB` free prior to benchmark execution)
- **Co-location Note:** `k6`, the Express Node.js backend, and `mongod` all executed concurrently on the same host machine; CPU and memory numbers reflect single-host sharing rather than an isolated multi-host staging topology.

### Software Stack
- **Load Generator:** Grafana `k6 v2.4.0` (`go1.26.11`, `windows/amd64`) installed via `winget` (`GrafanaLabs.k6`)
- **Backend Runtime:** Node.js `v22.20.0`, Express `5.3.0`, Mongoose `9.13.6`
- **Database:** MongoDB `9.0.8` (`mongosh 2.8.3`)
- **Middleware:** `helmet ^9.0.0`, `compression ^1.8.2`, `express-rate-limit ^8.7.6`, `bcrypt ^6.0.0`

### Isolated Test Environment & Dataset
- **Target Database:** `mongodb://127.0.0.1:27017/estatedesk_loadtest` (enforced by safety checks in `seed-loadtest-db.mjs`, `cleanup-loadtest-db.mjs`, and `run-benchmarks.mjs`)
- **Dataset Size (Measured via `db.stats()` / `collStats`):**
  - `properties`: `2,500` synthetic listings (`2.64 MB` document data, `2.08 MB` across `11` indexes including `property_text_search`, `searchTokens_1`, and ESR compound indexes)
  - `users`: `11` synthetic accounts (`1` admin `loadtest.admin@estatedesk.test` + `10` buyer accounts `loadtest.user1..10@estatedesk.test`)
  - `db.stats()` total: `2,511` objects, `2.64 MB` data, `1.42 MB` storage, `2.39 MB` index size
- **Isolated Server Configuration:**
  - **Capacity/Throughput runs (`127.0.0.1:5055`):** Launched `server.js` with `RATE_LIMIT_MAX=1000000` and `AUTH_RATE_LIMIT_MAX=1000000` via environment variables so HTTP `429` throttling did not mask backend/MongoDB latency.
  - **Rate-Limit Verification run (`127.0.0.1:5056`):** Launched `server.js` with default limits (`RATE_LIMIT_MAX=120 / 60000ms`, `AUTH_RATE_LIMIT_MAX=20 / 900000ms`).
  - **Telemetry Preload:** Loaded `backend/load-tests/telemetry-preload.mjs` via `node --import` (zero edits to application code) using `perf_hooks.monitorEventLoopDelay({ resolution: 10 })`, `process.cpuUsage()`, and `process.memoryUsage()` sampled every `1s`.

---

## 2. Reproducible Load-Test Suite (`backend/load-tests/`)

All scripts read target URLs and synthetic test credentials from environment variables (`BASE_URL`, `ORIGIN`, `TEST_USER_*`, `TEST_ADMIN_*`, `VUS`, `RAMP_UP`, `HOLD`, `RAMP_DOWN`):

- `backend/load-tests/seed-loadtest-db.mjs` — Seeds `estatedesk_loadtest` with `2,500` properties (including precomputed `searchTokens`) and `11` test accounts.
- `backend/load-tests/cleanup-loadtest-db.mjs` — Removes ephemeral sessions and `[LOADTEST-TEMP]` records (or `--drop` to remove `estatedesk_loadtest`).
- `backend/load-tests/lib/config.js` — Shared environment configuration, stage builder, `p(99)` summary stat configuration, and custom `unexpected_errors`, `rate_limited_responses`, `server_error_responses`, and `request_timeouts` counters.
- `backend/load-tests/properties-list.js` — `GET /api/properties` across paginated/sorted queries (`sleep: 0.2s`).
- `backend/load-tests/property-details.js` — Fetches 50 IDs in `setup()` and queries `GET /api/properties/:id` (`sleep: 0.2s`).
- `backend/load-tests/property-search.js` — Rotates full-word `$text` searches, multi-keyword queries, partial-word `searchTokens` prefix fallbacks (`Aust`, `Sant`), combined multi-filter queries, and 0-match queries (`sleep: 0.2s`).
- `backend/load-tests/property-stats.js` — `GET /api/properties/stats` (`sleep: 0.2s`).
- `backend/load-tests/auth-lifecycle.js` — Full cookie-jar cycle (`GET /api/auth/csrf` -> `POST /api/auth/login` -> `GET /api/auth/me` -> `POST /api/auth/refresh` -> `POST /api/auth/logout`, `sleep: 0.25s`, threshold `p(95) < 1000ms`).
- `backend/load-tests/mixed-traffic.js` — Weighted mix: `35%` stats + featured list, `30%` search/filters, `20%` details, `15%` login -> me -> logout (`sleep: 0.25s`, threshold `p(95) < 500ms`).
- `backend/load-tests/rate-limit.js` — Tests normal browsing (`2 req/s`), `authLimiter` burst (`26` logins), and `apiLimiter` burst (`120` requests) + `/api/health` availability.
- `backend/load-tests/cache-performance.js` — Measures cold-cache queries, warm-cache hits, and immediate invalidation on `POST /api/properties` (followed by cleanup `DELETE`).
- `backend/load-tests/run-benchmarks.mjs` — Automated runner capturing `k6` JSON summaries, MongoDB `serverStatus()` deltas, and Node.js telemetry.

---

## 3. Progressive Load-Test Results (`5 -> 10 -> 25 -> 50 -> 100` VUs)

Each VU level ran with `2s` ramp-up, `6s` steady hold (`8s` for `mixed-traffic.js`), `1s` ramp-down, and `1s` cooldown between runs. Initial evaluation targets: `p(95) < 500 ms` (`< 1000 ms` for `auth-lifecycle` due to intentional `bcrypt` cost 10) and `unexpected_errors < 1%`.

### A. Public Property Listing (`properties-list.js`) — **All Passed**

| VUs | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 184 | 20.42 | 6.25 | 5.53 | 8.45 | 34.13 | 40.81 | 0% / 0 | 26.36 | 83.51 | 50.10 |
| 10 | 374 | 41.33 | 3.44 | 3.12 | 5.57 | 9.15 | 18.35 | 0% / 0 | 32.48 | 83.57 | 27.03 |
| 25 | 930 | 102.57 | 3.25 | 2.81 | 5.74 | 12.63 | 28.86 | 0% / 0 | 48.39 | 99.00 | 25.89 |
| 50 | 1,866 | 202.80 | 2.91 | 2.49 | 5.91 | 11.65 | 23.34 | 0% / 0 | 93.72 | 100.85 | 26.07 |
| 100 | 3,604 | 394.65 | 10.09 | 5.51 | 33.57 | 44.37 | 50.59 | 0% / 0 | 127.53 | 103.05 | 44.27 |

### B. Property Details (`property-details.js`) — **All Passed**

| VUs | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 188 | 20.53 | 5.70 | 3.38 | 17.19 | 25.08 | 35.71 | 0% / 0 | 30.83 | 104.23 | 24.92 |
| 10 | 377 | 41.07 | 2.85 | 2.73 | 4.39 | 4.97 | 6.04 | 0% / 0 | 20.35 | 104.75 | 24.10 |
| 25 | 939 | 102.36 | 2.42 | 2.18 | 3.74 | 5.69 | 18.26 | 0% / 0 | 35.95 | 105.13 | 28.66 |
| 50 | 1,874 | 204.01 | 2.46 | 2.04 | 4.95 | 11.85 | 22.49 | 0% / 0 | 60.97 | 101.82 | 24.30 |
| 100 | 3,719 | 403.92 | 3.82 | 2.23 | 9.91 | 37.84 | 50.10 | 0% / 0 | 106.24 | 102.89 | 44.76 |

*(Note: `details-5vu` showed `mongoQueryDelta: 101` while warming the 50 sampled IDs in `MemoryCache`; `details-10vu..100vu` served from cache with `0–1` DB queries.)*

### C. Property Search & Filtering (`property-search.js`) — **All Passed**

| VUs | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 188 | 20.87 | 3.70 | 2.82 | 7.31 | 18.50 | 29.13 | 0% / 0 | 15.45 | 103.21 | 25.56 |
| 10 | 376 | 40.99 | 2.74 | 2.52 | 4.40 | 5.24 | 6.52 | 0% / 0 | 23.42 | 103.29 | 24.61 |
| 25 | 936 | 102.23 | 2.57 | 2.31 | 4.60 | 6.45 | 11.40 | 0% / 0 | 52.92 | 103.73 | 24.53 |
| 50 | 1,870 | 205.71 | 2.57 | 2.21 | 5.11 | 8.89 | 23.43 | 0% / 0 | 68.74 | 105.04 | 26.05 |
| 100 | 3,708 | 405.64 | 4.31 | 2.69 | 11.30 | 36.77 | 44.82 | 0% / 0 | 96.79 | 146.04 | 40.40 |

*(Note: At `50 VUs`, the 30s cache TTL expired mid-run and cleanly refreshed (`mongoQueryDelta: 12`) with `p95: 5.11 ms`.)*

### D. Property Statistics (`property-stats.js`) — **All Passed**

| VUs | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 189 | 20.56 | 2.68 | 2.31 | 4.01 | 4.25 | 20.44 | 0% / 0 | 7.73 | 149.74 | 22.63 |
| 10 | 377 | 41.12 | 2.58 | 2.22 | 4.08 | 5.44 | 19.88 | 0% / 0 | 29.50 | 152.96 | 38.24 |
| 25 | 939 | 102.75 | 2.25 | 2.07 | 3.71 | 4.56 | 6.99 | 0% / 0 | 49.97 | 101.39 | 25.44 |
| 50 | 1,878 | 205.14 | 2.09 | 1.87 | 4.03 | 7.06 | 12.28 | 0% / 0 | 62.41 | 102.22 | 26.51 |
| 100 | 3,743 | 408.21 | 2.39 | 1.94 | 5.15 | 10.97 | 21.60 | 0% / 0 | 103.01 | 102.90 | 27.36 |

### E. Mixed Browsing + Auth Traffic (`mixed-traffic.js`) — **Passed `5..50` VUs; Failed `p95` Target at `100` VUs**

| VUs | Status | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | Mongo Queries / Inserts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | PASS | 286 | 25.31 | 21.51 | 5.65 | 167.29 | 180.48 | 269.41 | 0% / 0 | 150 / 25 | 101.30 | 97.06 | 83.17 |
| 10 | PASS | 570 | 50.61 | 20.99 | 4.43 | 168.45 | 176.19 | 217.03 | 0% / 0 | 182 / 56 | 178.15 | 100.40 | 25.92 |
| 25 | PASS | 1,401 | 125.54 | 20.22 | 4.06 | 170.15 | 185.78 | 254.86 | 0% / 0 | 408 / 128 | 295.37 | 105.54 | 25.82 |
| 50 | PASS | 2,701 | 241.11 | 26.93 | 5.15 | 205.76 | 326.04 | 451.61 | 0% / 0 | 739 / 246 | 500.15 | 129.99 | 24.07 |
| 100 | **FAIL (`exit 99`)** | 3,098 | 233.51 | 186.06 | 7.35 | **2,009.31** | **2,552.90** | 2,635.31 | 0% / 0 | 985 / 327 | 512.72 | 175.73 | 36.80 |

### F. Authentication Lifecycle (`auth-lifecycle.js`) — **Passed `5..25` VUs (`<1000ms`); Failed `50` & `100` VUs**

| VUs | Status | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Errors / Timeouts | Mongo Queries / Inserts | CPU Peak (%) | RSS Peak (MB) | EL Max (ms) |
|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | PASS | 410 | 44.85 | 45.22 | 10.53 | 198.09 | 235.14 | 289.50 | 0% / 0 | 328 / 82 | 239.05 | 98.42 | 80.02 |
| 10 | PASS | 845 | 91.57 | 42.25 | 10.34 | 187.26 | 226.59 | 277.28 | 0% / 0 | 676 / 169 | 400.98 | 101.41 | 26.10 |
| 25 | PASS | 1,320 | 139.31 | 99.90 | 8.86 | 610.22 | 670.92 | 715.43 | 0% / 0 | 1,056 / 264 | 484.31 | 117.11 | 26.54 |
| 50 | **FAIL (`exit 99`)** | 1,315 | 125.39 | 272.63 | 7.80 | **1,660.12** | **1,695.56** | 1,746.03 | 0% / 0 | 1,052 / 263 | 465.75 | 159.72 | 25.84 |
| 100 | **FAIL (`exit 99`)** | 1,555 | 127.92 | 544.08 | 7.07 | **3,533.77** | **3,565.66** | 3,584.36 | 0% / 0 | 1,244 / 311 | 477.94 | 166.96 | 43.68 |

---

## 4. Rate-Limit Verification (`rate-limit.js`) — **All Passed**

Executed against port `5056` with default configuration (`RATE_LIMIT_MAX=120 / 60s`, `AUTH_RATE_LIMIT_MAX=20 / 15m`):

| Phase | Requests Sent | Allowed (`200`) | Rate-Limited (`429`) | Unexpected Statuses | Outcome |
|---|---:|---:|---:|---:|:---|
| Normal browsing (`2 req/s`, `5s`) | 11 | 11 | 0 (`0%`) | 0 | **PASS** — browsing unblocked |
| Auth login burst (`26` requests) | 26 | 20 | 6 | 0 | **PASS** — `authLimiter` enforced at 20 |
| General API burst (`120` requests) | 120 | 83 | 37 | 0 | **PASS** — `apiLimiter` enforced at 120 total (`11 + 26 + 83 = 120`) |
| `/api/health` during burst | 15 | 15 | 0 | 0 | **PASS** — health probe bypassed limiter |

**Observation from Run Ordering:** In an initial test run where `api_burst` (`140` requests) executed *before* `auth_burst`, the general `apiLimiter` mounted at `app.use('/api', apiLimiter)` blocked all `26` subsequent `/api/auth/login` requests before `authLimiter` was reached. Because `apiLimiter` counts `/api/auth/*` traffic in the same `120/min` bucket, an exhausted general API IP budget also rate-limits auth routes.

---

## 5. Cache Performance Comparison (`cache-performance.js`)

| Cache State | Reqs | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Mongo Query Delta | Notes |
|---|---:|---:|---:|---:|---:|---:|---:|:---|
| **Cold Cache** (unique `minPrice` + uncached IDs, `10 VUs`) | 161 | 286.80 | 31.24 | 30.32 | 56.25 | 80.61 | **159** | Every list + detail request hit MongoDB (`cpuPeak: 88.8%`) |
| **Warm Cache** (hot `/stats`, `/properties`, `/:id`, `10 VUs`) | 241 | 801.72 | 11.71 | 10.11 | 23.43 | 34.40 | **3** | `2.80x` higher RPS (`286.80 -> 801.72`), `~67%` lower `p50` (`30.32 -> 10.11 ms`); `0` DB queries during warm iterations (only `setup()` list fetch) |
| **Post-Invalidation** (`POST /api/properties` -> `GET /stats`) | 9 | 40.57 | 23.65 | 7.57 | 102.35 | 149.67 | **5** (`insertDelta: 2`) | `/stats` immediately reflected `totalProperties + 1` on the first `GET` after `POST`, then served warm again; temp record deleted immediately |

---

## 6. Database & Resource Monitoring Summary

- **MongoDB Connections:** Observed peak active server connections stayed between `12` and `24` across all tests (well within Mongoose `maxPoolSize: 20` plus the benchmark telemetry connection); **zero** `MongoWaitQueueTimeoutError`, connection drops, or `503` responses occurred.
- **Query Execution Plans (`explain('executionStats')` on `2,500` properties):**
  - Compound filter + sort (`{ availabilityStatus: 'Available', listingType: 'Buy', propertyType: 'Apartment' }.sort({ price: 1 }).limit(12)`): `IXSCAN` -> `FETCH` -> `LIMIT`, `nReturned: 12`, `keysExamined: 12`, `docsExamined: 12`, `1 ms` (zero in-memory sort).
  - Full-text search (`{ $text: { $search: 'Austin' } }.limit(12)`): `TEXT_MATCH` (`property_text_search`), `nReturned: 12`, `keysExamined: 12`, `docsExamined: 12`, `0 ms`.
  - Prefix fallback (`{ searchTokens: { $in: [/^aust/] } }.sort({ createdAt: -1 }).limit(12)`): MongoDB optimizer selected `createdAt_-1` scan (`nReturned: 12`, `keysExamined: 133`, `docsExamined: 133`, `5 ms`) to avoid an in-memory sort.
- **Node.js CPU, Memory & Event Loop:**
  - Read-heavy cached endpoints (`100 VUs` at `~400 RPS`): `96.79%–127.53%` CPU peak, `102.89–146.04 MB` RSS peak, event-loop lag `max <= 44.76 ms`.
  - Auth / Mixed workloads (`50–100 VUs`): CPU peaked at `465.75%–512.72%` across Node's main thread + 4 `libuv` worker threads running `bcrypt` (cost 10), RSS reached `175.73 MB`, while event-loop max delay stayed `<= 43.68 ms` (`p95 <= 32.95 ms`).

---

## 7. Identified Bottlenecks & Failed Thresholds

1. **`bcrypt` Worker-Pool Saturation (Failed `auth-50vu`, `auth-100vu`, `mixed-100vu`):**
   - **Measured Evidence:** `auth-lifecycle` throughput plateaued at `125–139 RPS` (`~25–28` full auth cycles/sec) from `25` to `100 VUs`, while `p95` climbed from `187.26 ms` (`10 VUs`) -> `610.22 ms` (`25 VUs`) -> `1,660.12 ms` (`50 VUs`) -> `3,533.77 ms` (`100 VUs`), and `mixed-100vu` `p95` jumped from `205.76 ms` (`50 VUs`) to `2,009.31 ms` (`100 VUs`). Because `p50` stayed at `7–8 ms` and event-loop lag remained `< 44 ms`, queuing is specifically isolated to `libuv`'s default 4-thread `bcrypt` pool rather than the Express event loop or MongoDB.
2. **Gzip Serialization CPU on Large Cached List Payloads:**
   - **Measured Evidence:** At `100 VUs` (`394.65 RPS`), `properties-list` consumed `127.53%` peak CPU and `p95` rose to `33.57 ms` (vs `5.15 ms` on tiny `stats` responses), driven by gzip compression and full `description` serialization per listing.
3. **Revoked `Session` Document Retention Until TTL:**
   - **Measured Evidence:** Short-lived auth iterations created `1,892` `Session` documents in `estatedesk_loadtest` (cleaned safely via `cleanup-loadtest-db.mjs` after tests) because `logout` marks `revokedAt` and relies on MongoDB's `expiresAt` TTL (`7d`) rather than shortening TTL on revoked records.
4. **Shared `apiLimiter` Bucket Over Auth Routes:**
   - Mounting `apiLimiter` (`120/min`) globally on `/api` means high general read bursts can exhaust the IP allowance for `/api/auth/*`.

---

## 8. Recommendations (Pending Approval — Not Implemented)

1. **Tune `UV_THREADPOOL_SIZE` (e.g., `8`) in Deployment Environment:** Lowers `bcrypt` queuing under legitimate multi-user login spikes without weakening password hash security (`cost 10`), though `authLimiter` should remain strict (`20/15m`) to cap single-IP abuse.
2. **Consider Pre-Compressed / Summary List Projection:** Trimming `description` on list responses (Phase 4 scalability audit item) and/or caching serialized list payloads can cut per-request `100+ VU` CPU overhead (`127.53%` -> lower).
3. **Optionally Shorten TTL on Revoked `Session` Records:** Setting a shorter `expiresAt` retention window (e.g., `24h` after `logout` revocation) keeps `sessions` collection size smaller under high login/logout churn while preserving reuse-detection auditing briefly.
4. **Optionally Exempt or Separate `apiLimiter` for `/api/auth/*`:** So `authLimiter` owns auth quotas cleanly without colliding with general browsing bursts.
5. **Re-benchmark on Separate Client/DB Hosts When Moving to Staging:** Eliminates single-laptop `k6` + `mongod` + `node` CPU/RAM contention (`0.52 GB` baseline free RAM).
