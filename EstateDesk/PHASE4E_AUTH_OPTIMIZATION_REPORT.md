# EstateDesk — Phase 4E: Authentication Performance Optimization Report

**Date:** December 18, 2026  
**Scope:** Targeted, security-preserving authentication query optimizations in `backend/controllers/authController.js`, expanded security & concurrency regression testing, and before/after isolated benchmarking against `estatedesk_loadtest`.  
**Strict Rules Observed:** `bcrypt` cost factor `10` preserved; `UV_THREADPOOL_SIZE` left at default (`4`); rate limits, JWT expiry, `HttpOnly` cookies, CSRF checks, refresh-token rotation, and session revocation preserved; zero Redis/queue infrastructure added; no unrelated frontend or property modules modified; Phase 5 not started.

---

## 1. Changes Implemented & Execution Flow Review

### Login Flow Audit (`authController.js`, `User.js`, `Session.js`, `authMiddleware.js`, `generateToken.js`)
- **Database Queries per Login:** `2` (`User.findOne` + `Session.create`).
- **Hashing Operations per Login:** `1` async `bcrypt.compare` (cost `10`) + `1` synchronous SHA-256 `hashToken(refreshToken)`.
- **Targeted Optimizations Applied (`backend/controllers/authController.js`):**
  1. **`register` — Removed Redundant Preliminary `User.exists({ email })` Lookup:**
     - Removed `await User.exists({ email: data.email })`, reducing normal registrations from `3` DB operations to `2` (`User.create` + `Session.create`).
     - Preserved `validateRegisterPayload` email normalization (`trim().toLowerCase()`) and wrapped `User.create` in explicit MongoDB duplicate-key (`error?.code === 11000 || error?.cause?.code === 11000`) handling throwing `ApiError(409, 'An account with this email already exists.')` backed atomically by `User`'s unique `email` index.
  2. **`login` — Added `.lean()` + Minimal Projection:**
     - Updated `User.findOne({ email: data.email })` to `.select('_id name email role createdAt password').lean()` and called `bcrypt.compare(data.password, user.password)` directly instead of hydrating a full Mongoose `User` document (`user.comparePassword` remains intact on `User.js` for compatibility).
     - Preserved identical `401` responses for missing email and invalid password, and identical `createSessionAndIssueCookies` / `serializeUser` payloads.
  3. **`refresh` — Added `.lean()` & Narrow Projections:**
     - Added `lean: true, projection: { _id: 1, user: 1 }` to `Session.findOneAndUpdate(...)` so token rotation no longer hydrates the `Session` document or returns the `usedTokenHashes` array (up to 20 hashes) over the wire on every refresh.
     - Added `.select('revokedAt usedTokenHashes').lean()` to the reuse-detection fallback `Session.findById(decoded.sid)` and `.select('_id name email role createdAt').lean()` to `User.findById(updatedSession.user)`.

---

## 2. Files Modified / Added

### Application Code
- `backend/controllers/authController.js` — Removed preliminary `User.exists()` in `register` (with `11000` -> `409` handling), switched `login` `User.findOne` to `.lean()` + narrow field projection with `bcrypt.compare`, and added `.lean()` + minimal projections to `refresh`.

### Tests & Benchmarks
- `backend/tests/phase4eAuth.test.mjs` — Added Phase 4E authentication security & concurrency regression test suite.
- `backend/load-tests/auth-register.js` — Added reproducible `k6` registration benchmark targeting synthetic `loadtest.temp.reg.*` emails.
- `PHASE4E_AUTH_OPTIMIZATION_REPORT.md` — Phase 4E report.

No frontend files, property modules, models, security middlewares, or `estatedesk` dev DB data were altered by load tests.

---

## 3. Security Considerations

- **Password Hashing Unchanged:** `bcrypt` cost factor remains `10` for both `User` creation (`pre('save')`) and `login` (`bcrypt.compare`).
- **Atomic Duplicate-Registration Safety:** Relying on MongoDB's unique `email` index rather than a check-then-insert (`User.exists` -> `User.create`) eliminates the TOCTOU race condition and guarantees concurrent registrations with the same email (including mixed-case/whitespace variants) produce at most one account (`201`) and reject duplicates (`409`).
- **Trade-off on Sequential Duplicate Registration:** Without `User.exists`, an invalid duplicate `POST /api/auth/register` runs `User` `pre('save')` `bcrypt.hash` once before MongoDB rejects the insert (`11000`). `authLimiter` (`20` attempts / `15m`) prevents abuse of this path.
- **Zero Auth/CSRF/Session Weakening:** `HttpOnly` cookies, `SameSite=lax`, CSRF double-submit verification, refresh-token rotation + reuse revocation, and logout session revocation were untouched and verified.

---

## 4. Tests Performed (`cd estatedesk/backend && npm test`)

All **`20/20`** tests passed across **`13`** suites (`0` failed, `0` skipped):
- **`tests/phase3Fixes.test.mjs`** & **`tests/phase4a.test.mjs`**: `16/16` passed (Phase 3 search/indexes/error/shutdown + Phase 4A cache/rate-limit/compression/Helmet).
- **`tests/phase4eAuth.test.mjs`**: `4/4` new suites passed covering all 12 required scenarios:
  1. Valid registration with normalized email, sequential duplicate rejection (`409`), and `HttpOnly` `ed_access` / `ed_refresh` cookies.
  2. Concurrent duplicate registration race (`6` simultaneous requests with mixed case/whitespace -> `1` created `201`, `5` rejected `409`, `1` user document in DB).
  3. Valid `login`, invalid password (`401`), non-existent email (`401`), `Session` creation, `GET /auth/me`, missing `X-CSRF-Token` (`403`), refresh-token rotation (`200`), reuse detection (`401` + `revokedReason: 'refresh_token_reuse_detected'`), and `logout` revocation (`401` on subsequent `/auth/me`).
  4. `authLimiter` rate-limit enforcement (`429` after limit exceeded).

---

## 5. Before / After Benchmark Comparison (`estatedesk_loadtest`)

### Controlled Same-Condition Before vs. After (Per-Endpoint & Registration)

| Workload | Metric | Before Phase 4E | After Phase 4E | Measured Delta / Interpretation |
|---|---|---:|---:|---|
| **`diag-auth-50vu`** (`50 VUs`, same cool start) | Total RPS (`exitCode`) | `244.49` (`0`) | `243.07` (`0`) | Within ~0.6% noise (`0%` errors/timeouts) |
| | `POST /api/auth/login` p50 / p95 / p99 | `631.77` / `779.88` / `813.11 ms` | `650.42` / `811.96` / `844.77 ms` | **Unchanged within ~4% variance** (`bcrypt` cost 10 remains the sole bound on `/login`) |
| | `POST /api/auth/refresh` avg / p50 / p95 | `14.41` / `10.92` / `37.57 ms` | `10.79` / `6.97` / `28.52 ms` | **`-25%` avg / `-36%` p50 / `-24%` p95** (`.lean()` + narrow projection on session/user) |
| | `GET /api/auth/me` avg / p50 / p95 | `9.78` / `7.44` / `27.29 ms` | `7.74` / `4.56` / `21.87 ms` | Healthy (`~20–27 ms` p95) |
| | Node CPU / EL Max | `421.2%` (`52.7%` host) / — | `431.99%` avg (`488.86%` peak) / `40.08 ms` | Main event loop responsive |
| **`diag-mixed-100vu`** (`100 VUs`) | Total RPS (`exitCode`) | `502.61` (`0`) | `504.71` (`0`) | Consistent (`0%` errors/timeouts) |
| | Overall p50 / p95 / p99 | `2.82` / `134.99` / `242.54 ms` | `2.81` / `140.47` / `227.71 ms` | Consistent |
| | `POST /api/auth/login` p50 / p95 | `149.69` / `254.29 ms` | `151.45` / `250.26 ms` | Consistent (`~250 ms` p95) |
| | `GET /api/properties/stats` p95 | `8.99 ms` | `7.05 ms` | Read endpoints remain `< 10 ms` p95 |
| **`register-10vu`** (`40` iters) | RPS | `25.67` | `48.26` | Saved `1` DB round-trip (`User.exists` removed); see thermal note below |
| | p50 / p95 / p99 | `331.67` / `510.83` / `612.55 ms` | `178.07` / `233.71` / `290.85 ms` | Reflects DB query removal **plus** cooler CPU turbo clock at test start |

### Multi-Level Runs vs. Phase 4C Baseline (`mixed` & `auth` at `50` and `100` VUs)

| Workload | Before (Phase 4C) | After (Phase 4E) | Notes on Environmental Difference |
|---|---|---|---|
| `mixed-50vu` | `241.11 RPS`, `p50: 5.15 ms`, `p95: 205.76 ms`, `p99: 326.04 ms`, CPU peak `500.15%`, EL max `24.07 ms` (`exitCode 0`) | `266.41 RPS`, `p50: 2.00 ms`, `p95: 81.76 ms`, `p99: 146.47 ms`, CPU peak `312.54%`, EL max `36.93 ms` (`exitCode 0`) | `0%` errors/timeouts |
| `mixed-100vu` | `233.51 RPS`, `p50: 7.35 ms`, `p95: 2,009.31 ms`, `p99: 2,552.90 ms`, CPU peak `512.72%`, EL max `36.80 ms` (`exitCode 99`) | `504.06 RPS`, `p50: 2.38 ms`, `p95: 161.08 ms`, `p99: 258.61 ms`, CPU peak `482.94%`, EL max `21.71 ms` (`exitCode 0`) | **See note below** — cooler CPU clock explains majority of `bcrypt` throughput jump |
| `auth-50vu` | `125.39 RPS`, `p50: 7.80 ms`, `p95: 1,660.12 ms`, `p99: 1,695.56 ms`, CPU peak `465.75%`, EL max `25.84 ms` (`exitCode 99`) | `228.45 RPS`, `p50: 3.84 ms`, `p95: 831.32 ms`, `p99: 853.19 ms`, CPU peak `460.51%`, EL max `25.72 ms` (`exitCode 0`) | `0%` errors/timeouts |
| `auth-100vu` | `127.92 RPS`, `p50: 7.07 ms`, `p95: 3,533.77 ms`, `p99: 3,565.66 ms`, CPU peak `477.94%`, EL max `43.68 ms` (`exitCode 99`) | `231.41 RPS`, `p50: 4.18 ms`, `p95: 1,918.26 ms`, `p99: 1,948.31 ms`, CPU peak `465.21%`, EL max `24.54 ms` (`exitCode 99`) | **Still fails `p95 < 1000 ms` at `100` tight-loop login VUs** (`0%` errors/timeouts) |

**Environmental Comparison Caveat (Important):**  
In the controlled `diag-auth-50vu` and `diag-mixed-100vu` comparisons (which both ran early in short test bursts), `login` p95 was essentially unchanged (`779.88` -> `811.96 ms` and `254.29` -> `250.26 ms`). Therefore, the larger throughput differences observed against Phase 4C's `mixed-100vu` / `auth-50vu` and `register-10vu` reflect **CPU thermal / turbo-boost headroom differences on the `i5-10210U` 15W laptop processor** (Phase 4C ran `mixed`/`auth` after 20 consecutive endpoint tests had heated the package) rather than `.lean()` or `User.exists()` removal speeding up `bcrypt` itself. Where `.lean()` and projection actually removed overhead (`POST /api/auth/refresh`), `diag-auth-50vu` measured a real `~24%–36%` latency reduction (`37.57 ms` -> `28.52 ms` p95).

---

## 6. Remaining Bottlenecks & Recommendations

1. **Remaining Bottleneck (`auth-100vu` still `p95: 1,918.26 ms`):** `bcrypt` (cost `10`) across 4 `libuv` worker threads remains CPU-bound on high concurrent login loops (`~228–243` 5-step auth RPS / `~45–48` logins/s peak on this CPU when cool, dropping under thermal throttling).
2. **Event Loop & Public APIs Healthy:** Main event-loop max lag stayed `21.71–40.08 ms`, and public GET routes remained `< 10 ms` p95 even during `100 VU` mixed load.
3. **Recommendations (Pending Approval):**
   - Keep current security settings (`bcrypt` cost `10`, `authLimiter`, `UV_THREADPOOL_SIZE` default `4` on 4-core hosts).
   - If future real traffic requires higher concurrent login throughput beyond single-node CPU limits, prefer **horizontal scaling with shared rate-limit storage (Redis)** or **dedicated sustained-clock server instances** rather than weakening password hashing.

Waiting for your explicit approval before proceeding to any next phase or additional changes.
