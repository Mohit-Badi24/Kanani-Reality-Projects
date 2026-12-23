# EstateDesk — Phase 3 Database Optimization & Performance Notes

---

## 1. Existing Database Architecture

EstateDesk uses MongoDB with Mongoose across three collections:
- **Users (`backend/models/User.js`):** Stores user identity (`name`, unique lowercase `email`, `password` hash, `role`, `timestamps`). Previously had only the unique index on `email`.
- **Properties (`backend/models/Property.js`):** Stores real estate listings (`title`, `description`, `price`, `propertyType`, `listingType`, `location`, `bedrooms`, `bathrooms`, `areaSqFt`, `imageUrl`, `availabilityStatus`, `createdBy`, `timestamps`). Previously had `{ propertyType: 1, listingType: 1, availabilityStatus: 1 }`, `{ price: 1 }`, and `{ createdAt: -1 }`.
- **Sessions (`backend/models/Session.js`):** Added in Phase 2 for hashed refresh tokens, rotation history, revocation state, and TTL expiry.

Prior bottlenecks identified in `ESTATEDESK_AUDIT.md`:
1. Unindexed `$regex` `$or` keyword search causing full collection scans (`COLLSCAN`).
2. Six separate database round trips on every `GET /api/properties/stats` call.
3. Unpaginated `GET /api/users` loading all users into Node memory + hardcoded `limit: 100` in `AdminDashboardPage.jsx`.
4. Unnecessary `.populate('createdBy')` on property list queries, missing `.lean()`, and lenient pagination parameter parsing.
5. Default Mongoose connection options and HTTP shutdown without closing MongoDB connections.

---

## 2. Indexes Added or Modified

Synchronized via `Model.syncIndexes()` against `127.0.0.1/estatedesk`:

### `User` (`backend/models/User.js`)
- `email_1` *(retained unique index)*
- `createdAt_-1` *(added)* — supports descending paginated user queries.
- `role_1_createdAt_-1` *(added)* — supports role-filtered user queries sorted by join date.

### `Property` (`backend/models/Property.js`)
- `property_text_search` *(added)* — weighted text index `{ title: 'text', location: 'text', description: 'text' }` with weights `{ title: 10, location: 6, description: 2 }`.
- `searchTokens_1` *(added)* — multikey index on normalized lowercase token array `searchTokens` (`select: false`) supporting bounded anchored prefix searches (`/^prefix/`).
- `availabilityStatus_1_listingType_1_propertyType_1_createdAt_-1` *(added; replaced `{ propertyType: 1, listingType: 1, availabilityStatus: 1 }`)* — ESR compound index supporting filtered queries sorted by `createdAt`.
- `availabilityStatus_1_listingType_1_propertyType_1_price_1` *(added)* — ESR compound index supporting filtered queries sorted by `price` or filtered by price range.
- `bedrooms_1_price_1` *(added)* — supports `minBedrooms` + price range queries.
- `location_1`, `createdBy_1`, `areaSqFt_-1` *(added)* — supports location lookups, creator lookups, and largest-area sorting.
- `price_1`, `createdAt_-1` *(retained)* — supports unfiltered price and recency sorts.

### `Session` (`backend/models/Session.js`)
- `expiresAt_1` *(retained TTL index `expireAfterSeconds: 0`)*
- `user_1_revokedAt_1_expiresAt_1` *(added; removed redundant `user_1` index)* — covers both user-level session lookups and active-session filtering via leading `user` prefix.

---

## 3. Search Optimization Decisions

- **Hybrid Indexed Search (`$text` + `searchTokens` Anchored Prefix Fallback):**
  - Primary search uses `$text: { $search: trimmedSearch }` backed by `property_text_search` (`IXSCAN` / `TEXT_MATCH`), supporting whole-word, multi-keyword, and `sort=relevance` (`textScore`) queries.
  - When `$text` returns `0` matches (such as partial-word queries `"Aust"`, `"Penth"`, `"Sanct"`, `"Bellev"`), `getProperties` falls back to `{ searchTokens: { $in: prefixRegexes } }` using **case-sensitive anchored** prefix regexes (`/^[a-z0-9]{2,}/`, capped at 6 unique tokens) against the multikey-indexed `searchTokens_1` field (`IXSCAN`).
  - `searchTokens` (`select: false`) is kept synchronized on `Property` creation (`pre('save')`), updates (`updateProperty`), seeding (`scripts/seed.js`), and via the idempotent backfill script (`npm run migrate:search-tokens` / `backend/scripts/migrateSearchTokens.js`).
- **Trade-Offs Documented:**
  Anchored prefix matching on `searchTokens` restores partial-word search (`"Aust"` -> `"Austin"`) without unanchored collection-wide `COLLSCAN` regexes, and `>= 2` char minimum prevents 1-char full-index scans. Mid-word infixes (e.g. `"stin"` for `"Austin"`) and fuzzy typo tolerance are intentionally not matched without Atlas Search or trigram indexing. Also, if a query combines one full word and one partial word (e.g., `"Austin Penth"`), `$text` matches `"Austin"` (`total > 0`) and will not trigger the `total === 0` prefix fallback.

---

## 4. Aggregation Improvements

- **`GET /api/properties/stats` (`backend/controllers/propertyController.js`):**
  Consolidated 6 separate database operations (`5 countDocuments()` + `1 aggregate()`) into **1 single `$facet` aggregation pipeline** (`summary` + `byType`), with `.option({ maxTimeMS: 5000 })`. Empty collections cleanly default all counts to `0` and `byType` to `[]`.
- **`GET /api/users` (`backend/controllers/userController.js`):**
  Replaced in-memory `users.filter(...)` role counting with a `$group` aggregation returning `{ totalUsers, adminCount, userCount }`.

---

## 5. Pagination Implementation

- **Strict Validation Helper (`backend/utils/pagination.js`):**
  - `parsePaginationParams(query, { defaultLimit, maxLimit: 50 })` rejects non-positive, non-integer, or oversized `page` / `limit` values with `400 Bad Request` (preventing `?limit=10000` or `?page=-1` abuse).
  - `parseOptionalNonNegativeNumber` validates `minPrice`, `maxPrice`, and integer `minBedrooms`, returning `400` on invalid values instead of silently ignoring them.
  - Enum query parameters (`propertyType`, `listingType`, `availabilityStatus`, `role`) also return `400` on unrecognized values.
- **User Management Pagination (`GET /api/users` & `AdminDashboardPage.jsx`):**
  - `GET /api/users` now supports `page` (default `1`), `limit` (default `10`, max `50`), `role`, and `search`, returning `{ users, pagination: { total, page, limit, totalPages }, stats }`.
  - Removed the hardcoded `limit: 100` in `AdminDashboardPage.jsx` and wired server-side pagination (`PAGE_SIZE = 10`) and server-side search for both the Properties and Users tabs.

---

## 6. Query Optimization Changes

- Applied `.lean()` to all read-only queries (`getProperties`, `getPropertyById`, `updateProperty` response lookup, `getAllUsers`, and `authenticate` session/user checks in `authMiddleware.js`).
- Removed `.populate('createdBy', ...)` from `getProperties` list queries (which was running an unnecessary `$in` lookup on `users` that neither `PropertyCard` nor `AdminDashboardPage` uses).
- Kept `.populate('createdBy', 'name')` on `getPropertyById` / `updateProperty` (omitting creator email/role).
- Added explicit field projections (`LIST_PROJECTION` on properties, `'name email role createdAt'` on users and auth middleware).
- Changed duplicate-email check in `authController.js` (`register`) from `User.findOne(...)` to lighter `User.exists({ email: data.email })`.
- Added `.maxTimeMS(5000)` query timeouts on read and aggregation operations.

---

## 7. Reliability Improvements

- **Connection Pooling & Timeouts (`backend/config/db.js`):**
  Configured `maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, and `socketTimeoutMS: 45000`, plus connection lifecycle listeners (`error`, `disconnected`, `reconnected`) and `closeDB()`.
- **Graceful Shutdown (`backend/server.js`):**
  Updated `SIGINT`, `SIGTERM`, `unhandledRejection`, and `uncaughtException` handlers with a duplicate-execution guard (`shuttingDown`), `server.closeIdleConnections?.()` to drop idle keep-alive sockets while allowing active requests to finish, `await closeDB()`, and a 10-second forced-exit safety timer.
- **Database Error Mapping (`backend/middleware/errorMiddleware.js`):**
  Mapped `MongooseServerSelectionError`, `MongoNetworkError`, `MongoNetworkTimeoutError`, `MongoWaitQueueTimeoutError`, `MongoNotConnectedError`, Mongo timeout `code === 50` / `MaxTimeMSExpired`, and Mongoose buffering timeout `MongooseError` (`/buffering timed out|client must be connected|not connected/i`) to `503 Service Unavailable` with a safe generic message (preserving `400`/`404`/`409`/`500` for validation, cast, application, and non-DB errors).

---

## 8. Files Created & Modified

### Created
- `backend/utils/pagination.js` — Strict pagination and numeric query-parameter validation helpers.
- `backend/scripts/migrateSearchTokens.js` — Idempotent search token backfill and index sync script (`npm run migrate:search-tokens`).
- `backend/tests/phase3Fixes.test.mjs` — Node test suite (`npm test`) covering search, indexes, pagination, `503` error handling, and graceful shutdown.
- `DATABASE_OPTIMIZATION_NOTES.md` — Phase 3 documentation.

### Modified
- `backend/package.json` — Added `migrate:search-tokens` and `test` scripts.
- `backend/config/db.js` — Connection pool settings, timeouts, event listeners, and `closeDB`.
- `backend/server.js` — Graceful shutdown with `closeIdleConnections`, `closeDB`, `uncaughtException`, and duplicate-signal guard.
- `backend/models/User.js` — Added `createdAt` and `role + createdAt` indexes.
- `backend/models/Property.js` — Added `searchTokens` + `searchTokens_1` multikey index, weighted `$text` index, ESR compound indexes, and field indexes.
- `backend/models/Session.js` — Added `{ user: 1, revokedAt: 1, expiresAt: 1 }` and removed redundant `user_1` index.
- `backend/controllers/propertyController.js` — Hybrid `$text` + indexed `searchTokens` prefix fallback search, `$facet` stats aggregation, strict query/pagination validation, `.lean()`, projections, `searchTokens` updates on edit, and `maxTimeMS(5000)`.
- `backend/scripts/seed.js` — Populates `searchTokens` on seeded properties.
- `backend/controllers/userController.js` — Server-side paginated `GET /api/users` with `$group` stats, `.lean()`, and projections.
- `backend/controllers/authController.js` — Used `User.exists()` in `register`.
- `backend/middleware/authMiddleware.js` — Added `.lean()` and lean field projections on `Session`/`User` checks.
- `backend/middleware/errorMiddleware.js` — Mapped DB connectivity/buffering timeout errors to `503`.
- `frontend/src/services/userService.js` — Parameterized `getAllUsers(params)`.
- `frontend/src/pages/PropertiesPage.jsx` — Added `Relevance` option to the sort dropdown.
- `frontend/src/pages/AdminDashboardPage.jsx` — Removed `limit: 100`, added server-side pagination, search, and last-page deletion step-back.

---

## 9. Tests Performed & Actual Results

1. **MongoDB `explain('executionStats')` Verification (`verify_phase3_db.mjs`):**
   - Unfiltered newest sort: `LIMIT -> FETCH -> IXSCAN -> index:createdAt_-1`
   - Filtered (`availabilityStatus`, `listingType`, `propertyType`) + `createdAt: -1`: `LIMIT -> FETCH -> IXSCAN -> index:availabilityStatus_1_listingType_1_propertyType_1_createdAt_-1` (no `SORT` stage)
   - Filtered + `price: 1`: `LIMIT -> FETCH -> IXSCAN -> index:availabilityStatus_1_listingType_1_propertyType_1_price_1` (no `SORT` stage)
   - Text search (`$text: { $search: 'Austin' }`): `SORT -> TEXT_MATCH -> index:property_text_search -> FETCH -> IXSCAN -> index:property_text_search`
   - Paginated users (`sort({ createdAt: -1 })`): `LIMIT -> PROJECTION_SIMPLE -> FETCH -> IXSCAN -> index:createdAt_-1`
2. **Phase 3 Functional & Edge-Case Suite (`verify_phase3_db.mjs`):**
   - `[1]` Paginated property listing (`page=1&limit=3`, `page=2&limit=3`): non-overlapping pages, `createdBy` omitted on list view (`200`).
   - `[2]` Multi-filter query (`listingType=Buy&propertyType=Villa&availabilityStatus=Available&minPrice=1000000&minBedrooms=3`): passed (`200`).
   - `[3]` Text search across keywords (`Austin`, `Penthouse`, `Office`): passed (`200`).
   - `[4]` Sorting (`price_asc`, `price_desc`, `oldest`): passed (`200`).
   - `[5]` `$facet` stats matched exact DB counts (`totalProperties`, `availableCount`, `buyCount`, `rentCount`, `soldOrRentedCount`).
   - `[6]` Paginated `GET /api/users?page=1&limit=1` and `page=2&limit=1`: passed (`200`), password omitted.
   - `[7]` Empty database check (isolated temp DB `estatedesk_empty_verify`, dropped after test): `GET /api/properties` returned `[]`, `total: 0`, `totalPages: 1`; `GET /api/properties/stats` returned all `0` counts and `byType: []`.
   - `[8]` Invalid pagination/filter params (`page=0`, `page=-2`, `page=abc`, `limit=0`, `limit=51`, `limit=xyz`, `minPrice=-10`, `minPrice=bad`, `minBedrooms=1.5`, `propertyType=Castle`, and `/users?page=-1&limit=100`): all returned `400`.
   - `[9]` Duplicate user registration: returned `409`.
3. **Phase 2 Auth & Frontend Regression Checks:**
   - `verify_phase2_auth.mjs` (14 auth/cookie/CSRF/rotation/revocation scenarios): all 14 passed (`exit code 0`).
   - `verify_frontend_axios_refresh.mjs` (3 concurrent `401`s -> 1 `/auth/refresh` + replay): passed (`exit code 0`).
   - Frontend `npm run lint` (`oxlint`): `0 errors`, `1 warning` (`AuthContext.jsx` fast-refresh rule).
   - Frontend `npm run build` (`vite build`): succeeded in `1.04s`.
   - Live `server.js` + `vite` proxy probe: `{ health: 'connected', frontendStatus: 200, props: 3, totalStats: 8 }`.

---

## 10. Remaining Performance Concerns

1. **Deep Offset Pagination (`skip`):** Offset pagination degrades linearly on very deep pages (e.g., `page=500` over hundreds of thousands of listings); cursor/keyset pagination can be added if the catalog grows to very high page depths.
2. **Whole-Word `$text` Tokenization vs Partial Substring Search:** MongoDB `$text` matches whole words/stems rather than arbitrary substrings (`"Aust"` won't match `"Austin"`). Atlas Search or an external search index would be needed for full typeahead/fuzzy search.
3. **Admin User Search Regex:** Optional `?search=` on `GET /api/users` uses an escaped `$regex` filter; since it is admin-only and `User` collections are typically smaller, this is acceptable now, though an index-friendly prefix or text index can be added if user volume grows large.
4. **Uncached Public `/api/properties/stats`:** While reduced from 6 queries to 1 `$facet` aggregation, high-traffic bursts (1,000+ req/s) would benefit from short-TTL caching (in-memory or Redis) in a future scalability phase.
