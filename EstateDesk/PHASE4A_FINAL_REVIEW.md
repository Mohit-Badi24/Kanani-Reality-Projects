# EstateDesk — Phase 4A Final Security Review

**Review Date:** December 18, 2026  
**Scope:** Helmet security headers, public property cache response audit, rate-limit & proxy IP spoofing verification, and full regression verification across Phase 2, Phase 3, and Phase 4A. Phase 4B was not started.

---

## 1. Helmet Security Headers (`backend/package.json`, `backend/app.js`)

- Installed `helmet` (`^9.0.0`) and configured it once in `backend/app.js` while preserving `app.disable('x-powered-by')`.
- **Policy Configuration:**
  - `contentSecurityPolicy`: `{ defaultSrc: ["'self'"], baseUri: ["'none'"], formAction: ["'none'"], frameAncestors: ["'none'"], objectSrc: ["'none'"] }` — protects direct browser hits to API responses without interfering with React/Vite or cross-origin API calls.
  - `frameguard`: `{ action: 'deny' }` -> `X-Frame-Options: DENY`.
  - `referrerPolicy`: `{ policy: 'no-referrer' }` -> `Referrer-Policy: no-referrer`.
  - `X-Content-Type-Options: nosniff` (Helmet default).
  - **Environment-Aware HSTS:** `hsts: env.isProduction ? { maxAge: 15552000, includeSubDomains: true } : false` — enables `Strict-Transport-Security` only in production HTTPS deployments and **omits** it on local HTTP development.

---

## 2. Public Property Cache Review (`backend/controllers/propertyController.js`)

Inspected the actual JSON payloads returned and cached for all three public endpoints:

1. **`GET /api/properties` (`LIST_PROJECTION`):**
   - Fields returned: `_id`, `title`, `description`, `price`, `propertyType`, `listingType`, `location`, `bedrooms`, `bathrooms`, `areaSqFt`, `imageUrl`, `availabilityStatus`, `createdAt`, `updatedAt`.
   - Zero private user data, emails, roles, session tokens, `createdBy`, or `searchTokens`.
2. **`GET /api/properties/:id` (`getPropertyById`):**
   - **Finding & Fix Applied:** Mongoose `.populate('createdBy', 'name')` previously included the admin user's internal `User._id` inside `property.createdBy` (`{ _id, name }`), even though the frontend (`PropertyDetailsPage.jsx`) only renders `property.createdBy.name`.
   - Updated `getPropertyById` to map `createdBy` strictly to `{ name: doc.createdBy.name }` (or `null`), removing `User._id`, `email`, `role`, `searchTokens`, and `__v` from the cached public detail payload.
3. **`GET /api/properties/stats` (`getPropertyStats`):**
   - Returns `{ totalProperties, availableCount, buyCount, rentCount, soldOrRentedCount, byType }` — pure aggregate counts with zero user, session, or sensitive admin records.
4. **Private Route Isolation:**
   - `/api/auth/*` and `/api/users/*` are never stored in `propertyCache` and carry `Cache-Control: no-store, no-cache, must-revalidate, private`.

---

## 3. Rate-Limit & Proxy Review (`backend/middleware/rateLimitMiddleware.js`, `backend/app.js`, `backend/config/env.js`)

- **Stricter Auth Limits:** `authLimiter` (`20` attempts / `15m`) protects `POST /api/auth/login` and `POST /api/auth/register`, compared to `apiLimiter` (`120` requests / `60s`) on general `/api` browsing routes.
- **Anti-Spoofing Proxy Config:** `env.trustProxy` defaults to `false` locally (ignoring client-supplied `X-Forwarded-For` headers so attackers cannot spoof IPs to bypass rate limits) and `1` in `production` (trusting only the immediate reverse proxy hop, configurable via `TRUST_PROXY`).
- **Health Check Accessibility:** `GET /api/health` is mounted before `apiLimiter` and also explicitly skipped (`skip: /health`), ensuring monitoring probes remain accessible even if API limits are hit.

---

## 4. Final Regression Results

| Check | Result | Observed Details |
| :--- | :---: | :--- |
| `backend` `npm test` (`phase3Fixes.test.mjs` + `phase4a.test.mjs`) | **Passed (`16/16`)** | Verified Helmet headers (`nosniff`, `DENY`, `no-referrer`, `CSP`, no `HSTS` in HTTP dev), `createdBy` `_id`/`email`/`role` stripped on `GET /api/properties/:id`, `X-Forwarded-For` spoofing blocked (`429`), `/api/health` (`200`), cache hit/miss/TTL/LRU/invalidation, compression, `no-store`, `MongoWaitQueueTimeoutError` (`503`), and Phase 3 suite. |
| `verify_phase2_auth.mjs` | **Passed (`14/14`)** | All registration, login, `HttpOnly` cookie, CSRF, refresh rotation, reuse detection, logout revocation, and admin RBAC checks passed. |
| `verify_phase3_db.mjs` | **Passed (`9/9`)** | All pagination, multi-filter, `$text` search, `explain()` `IXSCAN`, `$facet` stats, empty-DB, invalid-param (`400`), and duplicate-email (`409`) checks passed. |
| `verify_frontend_axios_refresh.mjs` | **Passed** | 3 concurrent `401`s triggered exactly 1 `/auth/refresh` call and replayed cleanly. |
| `frontend` `npm run lint` (`oxlint`) | **Passed** | `0 errors`, `1 warning` (`AuthContext.jsx` fast-refresh warning for `useAuth`). |
| `frontend` `npm run build` (`vite build`) | **Passed** | Built 112 modules in `552ms`. |
| Live `server.js` + `vite` proxy smoke test | **Passed** | `{ health: 'connected', frontendStatus: 200, props: { status: 200, enc: 'gzip', xcto: 'nosniff', xfo: 'DENY', rp: 'no-referrer', hsts: null, rl: '120' }, statsKeys: [...] }`. |

---

## 5. Files Modified / Created in Final Review

- `backend/package.json` & `backend/package-lock.json` — Added `helmet` (`^9.0.0`).
- `backend/app.js` — Configured `helmet(...)` once with strict CSP, `DENY`, `no-referrer`, and production-only HSTS.
- `backend/controllers/propertyController.js` — Stripped `createdBy._id` from cached `getPropertyById` payload (`createdBy: { name }`).
- `backend/tests/phase4a.test.mjs` — Added Helmet header, `createdBy` projection, `X-Forwarded-For` spoof, and `/api/health` accessibility assertions.
- `PHASE4A_FINAL_REVIEW.md` — Final review documentation.
