# EstateDesk — Comprehensive Technical, Security & Architecture Audit

**Audit Date:** December 18, 2026  
**Scope:** Full-stack inspection of `d:\practice\estatedesk` (Frontend, Backend, Security, Database, System Design/Scalability, Testing & Reliability)  
**Audit Constraints:** Read-only code & configuration inspection; no existing source files, dependencies, or schemas were modified. No load testing was performed (scalability projections are architectural estimates based on source inspection).

---

## 1. Existing Application Overview

**EstateDesk** is a MERN-stack (MongoDB, Express.js, React, Node.js) property management web application enabling administrators to manage real estate listings and view registered users, while guests and registered users browse, search, filter, and inspect properties.

- **Frontend:** React `19.3.1`, Vite `8.4.3`, Tailwind CSS `4.3.5` (`@tailwindcss/vite`), Axios `1.22.0`, React Router DOM `7.18.7`, `oxlint` `1.97.0`.
- **Backend:** Node.js (ES Modules), Express `5.3.0`, Mongoose `9.13.6`, `bcrypt` `6.0.0`, `jsonwebtoken` `9.0.3`, `cors` `2.8.6`, `dotenv` `18.0.10`.
- **Database:** MongoDB (`estatedesk` database) with `User` and `Property` collections.

---

## 2. Current Architecture and Folder Structure

### Architecture Summary
- **Backend (`backend/`):** Layered Express architecture (`routes -> middleware -> controllers -> models`, plus `config/` and `utils/`). `app.js` configures middleware and routes separately from `server.js` (database connection + HTTP listener). There is no dedicated service layer (`services/`) or repository abstraction.
- **Frontend (`frontend/`):** SPA using React Router DOM (`BrowserRouter`), `AuthContext` for authentication state, Axios service wrappers (`services/*.js`), reusable UI components (`components/`), and 10 route-level pages (`pages/`).

### Observed File Tree (Excluding `node_modules` & `dist`)
```text
estatedesk/
├── .gitignore
├── DEVELOPMENT_NOTES.md
├── README.md
├── backend/
│   ├── .env
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   ├── package.json
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── propertyController.js
│   │   └── userController.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   ├── errorMiddleware.js
│   │   ├── roleMiddleware.js
│   │   └── validateMiddleware.js
│   ├── models/
│   │   ├── Property.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── propertyRoutes.js
│   │   └── userRoutes.js
│   ├── scripts/
│   │   └── seed.js
│   └── utils/
│       ├── ApiError.js
│       ├── asyncHandler.js
│       ├── generateToken.js
│       └── validators.js
└── frontend/
    ├── .env
    ├── .env.example
    ├── .gitignore
    ├── .oxlintrc.json
    ├── index.html
    ├── package.json
    ├── README.md                  # Leftover Vite template file
    ├── vite.config.js
    ├── public/
    │   ├── favicon.svg            # Leftover Vite template asset
    │   └── icons.svg              # Leftover Vite template asset
    └── src/
        ├── App.css                # Unused Vite template CSS
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── assets/
        │   ├── brand-mark.svg
        │   ├── hero.png           # Unused Vite template asset
        │   ├── react.svg          # Unused Vite template asset
        │   └── vite.svg           # Unused Vite template asset
        ├── components/
        │   ├── AdminRoute.jsx
        │   ├── AlertBanner.jsx
        │   ├── ConfirmModal.jsx
        │   ├── EmptyState.jsx
        │   ├── Footer.jsx
        │   ├── Icons.jsx
        │   ├── LoadingSpinner.jsx
        │   ├── Navbar.jsx
        │   ├── PropertyCard.jsx
        │   ├── PropertyForm.jsx
        │   ├── ProtectedRoute.jsx
        │   ├── StatCard.jsx
        │   └── StatusBadge.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── pages/
        │   ├── AddPropertyPage.jsx
        │   ├── AdminDashboardPage.jsx
        │   ├── EditPropertyPage.jsx
        │   ├── HomePage.jsx
        │   ├── LoginPage.jsx
        │   ├── NotFoundPage.jsx
        │   ├── PropertiesPage.jsx
        │   ├── PropertyDetailsPage.jsx
        │   ├── RegisterPage.jsx
        │   └── UserDashboardPage.jsx
        ├── services/
        │   ├── api.js
        │   ├── authService.js
        │   ├── propertyService.js
        │   └── userService.js
        └── utils/
            └── formatters.js
```

---

## 3. Features Actually Implemented

| Feature | Implementation Status | Notes |
| :--- | :--- | :--- |
| User Registration (`POST /api/auth/register`) | Implemented | Validates name/email/password, blocks duplicate email (`409`), hashes password with `bcrypt` (10 rounds), forces `role: 'user'`. |
| User Login (`POST /api/auth/login`) | Implemented | Compares `bcrypt` hash, returns JWT (`id`, `role`) + sanitized user DTO. |
| User Logout (`POST /api/auth/logout`) | Partially Implemented | Client clears `localStorage`; backend endpoint is a stateless no-op returning `200` (does not revoke tokens). |
| Session Verification (`GET /api/auth/me`) | Implemented | Verifies JWT signature/expiry and confirms user still exists in MongoDB. |
| Role-Based Access Control (RBAC) | Implemented | `authorizeRoles('admin')` protects property `POST`/`PUT`/`DELETE` and `GET /api/users`. Frontend guards routes via `ProtectedRoute` and `AdminRoute`. |
| Property CRUD | Implemented | Create, read list, read by ID, update (`returnDocument: 'after'`), delete via Mongoose `Property` model. |
| Search, Filter, Sort & Pagination | Implemented | Server-side filtering by keyword (`$regex`), `propertyType`, `listingType`, `availabilityStatus`, price range, `minBedrooms`, sort options, and `page`/`limit` pagination. |
| Portfolio Stats (`GET /api/properties/stats`) | Implemented | Public endpoint returning total, available, buy, rent, sold/rented counts, and property-type aggregation. |
| Registered Users Directory (`GET /api/users`) | Implemented | Admin-only endpoint returning all users (password omitted) without pagination. |
| All 10 Frontend Pages | Implemented | Home, Properties, Property Details, Login, Register, User Dashboard, Admin Dashboard, Add Property, Edit Property, and 404. |
| Database Seeding (`backend/scripts/seed.js`) | Implemented | Seeds 1 admin, 1 standard user, and 8 sample properties if database is empty. |

---

## 4. Security Findings (Audit 3)

### 4.1 Lack of Rate Limiting & Brute-Force Protection
- **Severity:** High
- **Affected File / Module:** `backend/app.js`, `backend/routes/authRoutes.js`
- **Explanation:** Neither `POST /api/auth/login`, `POST /api/auth/register`, nor public API routes apply request rate limiting, account lockout, or progressive delay. Additionally, `POST /api/auth/register` returns `409` for existing emails vs `201`/`400`, enabling email enumeration.
- **Potential Impact:** Attackers can perform high-speed credential stuffing, password brute-force attacks against admin/user accounts, email enumeration, and automated spam account creation or API denial-of-service.
- **Recommended Solution:** Add `express-rate-limit` (backed by Redis in multi-instance production) with strict quotas on `/api/auth/login` and `/api/auth/register` (e.g., 5–10 attempts per 15 minutes per IP/email) and general API throttling. Add failed-login tracking / temporary lockout on repeated failures.

### 4.2 JWT Stored in `localStorage` Without Refresh Rotation or Revocation
- **Severity:** High
- **Affected File / Module:** `frontend/src/services/api.js`, `frontend/src/context/AuthContext.jsx`, `backend/utils/generateToken.js`, `backend/controllers/authController.js`
- **Explanation:** JWTs are stored in `localStorage` (`estatedesk_token`) with a 7-day expiration (`JWT_EXPIRES_IN=7d`). `POST /api/auth/logout` does not revoke the token server-side, and `User` lacks a `tokenVersion` or session table.
- **Potential Impact:** Any XSS flaw or malicious third-party script can read `localStorage` and steal long-lived admin JWTs. Logging out or changing passwords does not invalidate already-issued tokens for up to 7 days.
- **Recommended Solution:** Move access/refresh tokens to `HttpOnly`, `Secure`, `SameSite=Lax` cookies (paired with CSRF protection), shorten access token TTL (e.g., 15 minutes) with rotating refresh tokens, and add a `tokenVersion` (or Redis revocation store) checked in `authenticate` and incremented on logout/password reset.

### 4.3 Missing HTTP Security Headers (`helmet`) & Framework Fingerprinting
- **Severity:** High
- **Affected File / Module:** `backend/app.js`
- **Explanation:** `helmet` is not configured. Express sends `X-Powered-By: Express` by default and omits `X-Content-Type-Options`, `X-Frame-Options` / CSP `frame-ancestors`, `Referrer-Policy`, and `Strict-Transport-Security`.
- **Potential Impact:** Exposes the application to clickjacking, MIME-sniffing attacks, downgrade attacks over HTTP, and easier attacker fingerprinting.
- **Recommended Solution:** Disable `x-powered-by` (`app.disable('x-powered-by')`) and mount `helmet` with an explicit Content Security Policy (allowing trusted image/font origins).

### 4.4 Malformed JSON & CORS Rejections Return `500 Internal Server Error`
- **Severity:** High (Reliability & Information Leakage)
- **Affected File / Module:** `backend/app.js` (lines 17–32), `backend/middleware/errorMiddleware.js` (lines 8–45)
- **Explanation:**
  1. `errorHandler` reads `err.statusCode || 500`, ignoring `err.status` set by `express.json()` on `SyntaxError` (`entity.parse.failed`). Malformed JSON bodies return `500` and, in `development`, leak `stack`.
  2. The CORS callback (`app.js` line 24) passes `new Error(...)` with no `statusCode`, causing blocked origins to trigger a `500` error log and `500` response instead of `403`.
- **Potential Impact:** Clients sending malformed JSON trigger noisy server error alerts and stack-trace leakage in non-production environments; unauthorized cross-origin probes masquerade as server crashes.
- **Recommended Solution:** Handle `err instanceof SyntaxError && err.status === 400 && 'body' in err` as `400 Bad Request` in `errorHandler`, and pass `new ApiError(403, 'Origin not allowed by CORS policy')` from the CORS origin callback.

### 4.5 Weak Password Policy & Missing Minimum JWT Secret Entropy Check
- **Severity:** Medium
- **Affected File / Module:** `backend/models/User.js` (line 24), `backend/utils/validators.js` (line 31), `backend/config/env.js` (lines 5–11)
- **Explanation:** Passwords only require 6 characters (`'123456'` passes), with no upper bound (long passwords can cause excessive bcrypt CPU time, though bcrypt truncates at 72 bytes) and no complexity/breached-password check. `env.js` checks that `JWT_SECRET` is truthy but not its length/entropy.
- **Potential Impact:** Weak user or admin passwords are vulnerable to guessing; accidentally deploying with a short `JWT_SECRET` allows offline HMAC brute-forcing.
- **Recommended Solution:** Require at least 8–12 characters (capped at 72 or 128 chars) with strength rules, validate `JWT_SECRET.length >= 32` in `env.js` (especially when `NODE_ENV === 'production'`), and increase `bcrypt` salt rounds from `10` to `12`.

### 4.6 Unsanitized Query Objects & Missing Request-Body Unknown-Field Stripping
- **Severity:** Medium
- **Affected File / Module:** `backend/app.js`, `backend/controllers/propertyController.js`
- **Explanation:** While `validators.js` extracts explicit fields on write routes and `propertyController.js` checks `typeof search === 'string'` and enum inclusion on `getProperties`, there is no global NoSQL operator sanitization (e.g., stripping `$`-prefixed keys or `Object` values in `req.query`/`req.body`), and Express 5 `req.query` can still receive nested objects (e.g., `?minPrice[$gt]=0`), though `Number(minPrice)` currently coerces objects to `NaN`.
- **Potential Impact:** Future endpoints or refactors that forget manual field extraction could be exposed to MongoDB `$ne`/`$gt` operator injection or HTTP parameter pollution.
- **Recommended Solution:** Introduce a schema validation library (e.g., `zod`) at the route middleware boundary to strictly parse and strip unknown fields from `req.body`, `req.query`, and `req.params`, plus sanitize `$` / `.` keys in incoming payloads.

### 4.7 Hardcoded Fallback Credentials in Seed Script
- **Severity:** Medium
- **Affected File / Module:** `backend/scripts/seed.js` (lines 135–142)
- **Explanation:** `seed.js` falls back to `'Admin@12345'` and `'User@12345'` if `SEED_ADMIN_PASSWORD` / `SEED_USER_PASSWORD` are unset.
- **Potential Impact:** Running the seed script in a staging or production environment without explicit env vars creates an active admin account with publicly known credentials.
- **Recommended Solution:** Refuse to run `seed.js` in `NODE_ENV === 'production'` and require `SEED_ADMIN_PASSWORD` / `SEED_USER_PASSWORD` to be explicitly provided without hardcoded defaults.

### 4.8 Admin Email & Role Exposed on Public Property Endpoints
- **Severity:** Low
- **Affected File / Module:** `backend/controllers/propertyController.js` (lines 85, 132)
- **Explanation:** `getProperties` populates `createdBy` with `'name email role'`, and `getPropertyById` populates `'name email'`. Both routes are unauthenticated/public.
- **Potential Impact:** Exposes administrator email addresses to unauthenticated scrapers, aiding targeted phishing and credential-stuffing attacks against admin accounts.
- **Recommended Solution:** Project only `'name'` (or a public listing agent display name) on public property endpoints; restrict creator email/role metadata to authenticated admin endpoints.

### 4.9 External `imageUrl` Arbitrary HTTP/HTTPS Input (Future SSRF / Mixed-Content Risk)
- **Severity:** Low
- **Affected File / Module:** `backend/models/Property.js` (lines 73–83), `backend/utils/validators.js` (lines 9–17)
- **Explanation:** `imageUrl` accepts any `http://` or `https://` URL, including private IPs (`http://127.0.0.1/...`, `http://169.254.169.254/...`) or plain `http://` links.
- **Potential Impact:** Plain `http://` images cause mixed-content warnings on HTTPS deployments; tracking URLs leak visitor IPs; and if backend image proxying/PDF generation is added later, unvalidated URLs introduce SSRF risk.
- **Recommended Solution:** Enforce `https://` in production, validate against private/loopback IP ranges if fetched server-side, or migrate to managed object storage uploads (S3/Cloudinary) with strict MIME/size/magic-byte validation.

---

## 5. Backend Weaknesses (Audit 2)

### 5.1 Missing Service Layer & Direct Controller-to-Mongoose Coupling
- **Severity:** Medium
- **Affected File / Module:** `backend/controllers/authController.js`, `backend/controllers/propertyController.js`, `backend/controllers/userController.js`
- **Explanation:** Controllers directly orchestrate Mongoose queries, filter building, pagination calculations, and DTO shaping.
- **Potential Impact:** Makes unit testing business rules without a live database difficult and leads to duplicated patterns as features (inquiries, favorites, audit logs, billing) grow.
- **Recommended Solution:** Extract `backend/services/` (`authService.js`, `propertyService.js`, `userService.js`) so controllers only handle HTTP request/response mapping.

### 5.2 Duplicated User Serialization Logic
- **Severity:** Low
- **Affected File / Module:** `backend/controllers/authController.js` (lines 32–38, 64–70)
- **Explanation:** `register` and `login` manually construct `{ _id, name, email, role, createdAt }` objects rather than using a shared `serializeUser(user)` helper or relying consistently on `User` schema `toJSON`.
- **Potential Impact:** Adding new profile fields later requires updating multiple places and risks inconsistent API payloads.
- **Recommended Solution:** Create a shared `formatUserResponse` helper or rely on `user.toJSON()`.

### 5.3 No Structured Logging, Request Tracing, or Audit Trail
- **Severity:** Medium
- **Affected File / Module:** `backend/server.js`, `backend/config/db.js`, `backend/middleware/errorMiddleware.js`
- **Explanation:** Logging uses plain `console.log`/`console.error`. There is no HTTP access logger, no correlation ID per request, and no audit log for sensitive admin mutations (creating/editing/deleting properties).
- **Potential Impact:** Debugging production incidents, measuring endpoint latency, and investigating unauthorized or accidental data changes are severely limited.
- **Recommended Solution:** Add `pino` + `pino-http` for structured JSON logging with request IDs, and log admin CRUD actions with actor ID and target resource ID.

### 5.4 Incomplete Graceful Shutdown (Database Connection Left Open)
- **Severity:** Medium
- **Affected File / Module:** `backend/server.js` (lines 12–21)
- **Explanation:** `gracefulShutdown` closes the HTTP server and calls `process.exit(0)` without awaiting `mongoose.connection.close()`.
- **Potential Impact:** In-flight DB writes during container restarts or rolling deployments may abort mid-operation or leave dangling sockets on MongoDB.
- **Recommended Solution:** Close the HTTP server, await `mongoose.connection.close(false)`, add a force-exit timeout guard (e.g., 10s), and handle `unhandledRejection` / `uncaughtException`.

### 5.5 Silent Query-Filter Ignoring & Inconsistent Validation
- **Severity:** Low
- **Affected File / Module:** `backend/controllers/propertyController.js` (lines 41–76)
- **Explanation:** Invalid filter values (e.g., `propertyType=Castle`, `minPrice=abc`, `sort=invalid`) are silently ignored rather than returning `400 Bad Request`, and `minBedrooms` allows fractional numbers.
- **Potential Impact:** API consumers or buggy frontend links receive unfiltered results silently without realizing query parameters were invalid.
- **Recommended Solution:** Validate query parameters explicitly with `zod` and return clear `400` errors on invalid types/enums (or normalize explicitly documented defaults).

---

## 6. Frontend Weaknesses (Audit 1)

### 6.1 Un-debounced Price Filter Inputs Trigger API Spam
- **Severity:** High
- **Affected File / Module:** `frontend/src/pages/PropertiesPage.jsx` (lines 206–226, 83–87)
- **Explanation:** `minPrice` and `maxPrice` inputs call `updateFilter` on every `onChange` event, triggering an immediate `GET /api/properties` request and URL replacement on every keystroke.
- **Potential Impact:** Typing a 6-digit price (`1500000`) fires 7 concurrent requests, creating race conditions (out-of-order responses overwriting newer results) and unnecessary backend/DB load.
- **Recommended Solution:** Debounce numeric/text filter inputs (300–400ms) and cancel stale in-flight Axios requests via `AbortController`.

### 6.2 Stale Filter State on External URL Query Navigation
- **Severity:** Medium
- **Affected File / Module:** `frontend/src/pages/PropertiesPage.jsx` (lines 18–29)
- **Explanation:** `filters` and `searchInput` are initialized once via `useState(searchParams.get(...))`. Navigating to `/properties?listingType=Rent` while already mounted on `/properties` does not reset or sync `filters`.
- **Potential Impact:** Users clicking filtered links or using browser Back/Forward navigation on `/properties` can see stale listings that do not match the URL bar.
- **Recommended Solution:** Derive filter state directly from `searchParams` (single source of truth) rather than mirroring URL params in separate `useState`.

### 6.3 Admin Portal Hardcodes `limit: 100` & Performs Client-Side Search
- **Severity:** Medium
- **Affected File / Module:** `frontend/src/pages/AdminDashboardPage.jsx` (lines 34, 90–98)
- **Explanation:** `AdminDashboardPage` fetches `{ limit: 100 }` properties and filters them in memory (`properties.filter(...)`), while `userService.getAllUsers()` fetches every user in one payload.
- **Potential Impact:** Properties beyond the newest 100 are completely invisible and unmanageable in the Admin Portal; large user lists degrade rendering and network performance.
- **Recommended Solution:** Implement server-backed search, filtering, and pagination directly inside both the Properties and Users tabs of `AdminDashboardPage`.

### 6.4 Infinite Fallback Image Error Loop Risk & Duplicated `<img>` Logic
- **Severity:** Medium
- **Affected File / Module:** `frontend/src/components/PropertyCard.jsx` (line 18), `frontend/src/pages/PropertyDetailsPage.jsx` (line 123), `frontend/src/components/PropertyForm.jsx` (line 378), `frontend/src/pages/AdminDashboardPage.jsx` (line 246)
- **Explanation:** Four components inline `onError={(e) => { e.currentTarget.src = FALLBACK_PROPERTY_IMAGE; }}` without setting `e.currentTarget.onerror = null`.
- **Potential Impact:** If `FALLBACK_PROPERTY_IMAGE` (an external Unsplash URL) is unreachable or rate-limited, browsers repeatedly fire `error` events in a loop.
- **Recommended Solution:** Extract a shared `<PropertyImage />` component using a local static fallback asset (or inline SVG data URI) and clear `onerror = null` after fallback.

### 6.5 Unmemoized `AuthContext` & `oxlint` Fast-Refresh Warning
- **Severity:** Medium
- **Affected File / Module:** `frontend/src/context/AuthContext.jsx` (lines 69–113)
- **Explanation:** `login`, `register`, and `logout` are recreated every render and passed into an unmemoized `value` object. Exporting `useAuth` alongside `AuthProvider` triggers the sole remaining `oxlint` warning (`react(only-export-components)`).
- **Potential Impact:** Causes unnecessary re-renders across all context consumers and breaks Vite Fast Refresh during development.
- **Recommended Solution:** Wrap handlers in `useCallback`, memoize `value` with `useMemo`, and move `useAuth` into a dedicated `src/context/useAuth.js` (or `src/hooks/useAuth.js`).

### 6.6 Missing Code Splitting, Error Boundaries & Accessibility Gaps
- **Severity:** Medium
- **Affected File / Module:** `frontend/src/App.jsx`, `frontend/src/components/ConfirmModal.jsx`, `frontend/src/main.jsx`
- **Explanation:**
  1. `App.jsx` statically imports all 10 pages (including admin pages) into the main bundle (`390.74 kB` built JS).
  2. There is no React `ErrorBoundary` around routes or sections.
  3. `ConfirmModal.jsx` lacks `Escape`-key dismissal, backdrop click close, focus trapping, and focus restoration.
  4. `PropertyForm.jsx` initializes form state once from `initialValues` via `useState`, so async updates to `initialValues` would not sync without a `key` prop.
- **Potential Impact:** Slower initial load for public visitors; uncaught UI exceptions blank out the entire app; keyboard/screen-reader users cannot easily dismiss dialogs.
- **Recommended Solution:** Use `React.lazy` + `Suspense` for admin and secondary routes, add a top-level `ErrorBoundary`, implement full keyboard/focus accessibility on modals, and key `PropertyForm` by `property._id`.

### 6.7 UI Inconsistencies, Template Leftovers & Upgrade Gaps for a Premium Platform
- **Severity:** Low
- **Affected File / Module:** `frontend/index.html`, `frontend/src/index.css`, `frontend/src/pages/HomePage.jsx`, `frontend/src/pages/UserDashboardPage.jsx`, leftover template files
- **Explanation:**
  - `index.html` lacks an EstateDesk `<link rel="icon">` pointing to `brand-mark.svg`, while unused Vite template files remain (`App.css`, `assets/hero.png`, `assets/react.svg`, `assets/vite.svg`, `public/favicon.svg`, `public/icons.svg`, `frontend/README.md`).
  - Components hardcode hex colors (`#1C1E21`, `#B8924A`, `#E6E3DC`) rather than consuming the semantic CSS tokens defined in `src/index.css`.
  - No skeleton loading cards (causing layout shifts), no toast feedback system (`location.state.notice` is brittle), no multi-image gallery, no saved properties/favorites, and no inquiry/contact workflow on `PropertyDetailsPage` or `UserDashboardPage`.
- **Recommended Solution:** Remove leftover template assets, standardize Tailwind `@theme` semantic tokens, introduce a toast provider, skeleton loaders, and plan premium real-estate features (multi-image gallery, saved listings, inquiry/tour scheduling).

---

## 7. Database Improvements (Audit 4)

### 7.1 Unindexed Regex Search Causes Full Collection Scans (`COLLSCAN`)
- **Severity:** High
- **Affected File / Module:** `backend/controllers/propertyController.js` (lines 36–39), `backend/models/Property.js`
- **Explanation:** Keyword search uses `new RegExp(escapeRegex(...), 'i')` inside `$or` across `title`, `location`, and `description`. Because the regex is case-insensitive and unanchored, MongoDB cannot use B-tree indexes efficiently and scans every document in the collection.
- **Potential Impact:** At 50,000+ property documents, search latency spikes into hundreds of milliseconds or seconds and saturates MongoDB CPU/disk I/O.
- **Recommended Solution:** Add a weighted MongoDB text index on `{ title: 'text', location: 'text', description: 'text' }` for basic deployments, or migrate to MongoDB Atlas Search / dedicated search index (e.g., Meilisearch / OpenSearch) for partial/fuzzy matching and faceted counts.

### 7.2 Incomplete Indexing Strategy for Combined Filters & Sorts
- **Severity:** Medium
- **Affected File / Module:** `backend/models/Property.js` (lines 110–112)
- **Explanation:** Current indexes (`{ propertyType: 1, listingType: 1, availabilityStatus: 1 }`, `{ price: 1 }`, `{ createdAt: -1 }`) do not cover queries combining filters + sort (e.g., `{ availabilityStatus: 'Available', listingType: 'Buy' }` sorted by `createdAt: -1` or `price: 1`), `bedrooms`, `areaSqFt`, or `createdBy`.
- **Potential Impact:** MongoDB performs blocking in-memory sorts, which fail once sorted result sets exceed MongoDB's 100 MB sort memory limit.
- **Recommended Solution:** Design ESR (Equality, Sort, Range) compound indexes aligned with actual query patterns (e.g., `{ availabilityStatus: 1, listingType: 1, propertyType: 1, createdAt: -1 }`, `{ availabilityStatus: 1, listingType: 1, price: 1 }`, `{ createdBy: 1 }`), and verify plans with `.explain('executionStats')`.

### 7.3 Offset Pagination (`skip`) & Unpaginated User Listing
- **Severity:** Medium
- **Affected File / Module:** `backend/controllers/propertyController.js` (lines 78–90), `backend/controllers/userController.js` (line 5)
- **Explanation:** `getProperties` uses `skip`/`limit` + `countDocuments` + `.populate('createdBy')` on every request; `getAllUsers` returns the entire `users` collection unbounded.
- **Potential Impact:** Deep pagination becomes progressively slower (`O(skip)`), `countDocuments(filter)` doubles query work on every page turn, and `GET /api/users` will fail or OOM at large user counts.
- **Recommended Solution:** Add pagination and search to `GET /api/users`, omit unnecessary `.populate('createdBy')` on list views (or store denormalized agent display info), and support cursor/keyset pagination for infinite scroll / high-volume feeds.

### 7.4 Missing Connection Pool Config, Event Listeners & Schema Extensibility
- **Severity:** Medium
- **Affected File / Module:** `backend/config/db.js`, `backend/models/Property.js`, `backend/models/User.js`
- **Explanation:**
  - `db.js` uses default Mongoose options without explicit `maxPoolSize`, `serverSelectionTimeoutMS`, `socketTimeoutMS`, or disconnect/reconnect handlers.
  - `Property` lacks multi-image array (`images`), structured address/GeoJSON `location` (`2dsphere` index for map/radius queries), `slug`, and soft-delete (`deletedAt`) fields.
  - `User` lacks `isActive`, `lastLoginAt`, `tokenVersion`, and `savedProperties` references.
- **Potential Impact:** Slow failure detection during DB brownouts and schema friction when adding map search, multi-photo galleries, or soft deletes.
- **Recommended Solution:** Configure explicit Mongoose timeouts/pool sizes and connection lifecycle logging; plan non-breaking schema extensions for structured location, gallery images, soft deletes, and user bookmarks.

---

## 8. System Design & Scalability Concerns (Audit 5)

> **Note:** No load or stress testing was executed during this audit. The behavior projections below are architectural estimates derived from inspecting the codebase.

### Behavior Under Load
- **100 Concurrent Users:** Expected to run smoothly on a single Node.js instance + MongoDB for small catalogs, though rapid typing in `PropertiesPage` price filters and uncached `getPropertyStats` (6 DB queries per load) already create avoidable DB overhead.
- **1,000 Concurrent Users:**
  - **Bottlenecks:** `HomePage` and dashboards hit `GET /api/properties/stats` (6 queries each -> 6,000 DB ops for 1,000 concurrent loads); unindexed `$regex` searches scan the `Property` collection; `AdminDashboardPage` fetching `limit=100` and all users saturates bandwidth/memory; `bcrypt` comparisons share the default 4-thread `libuv` pool during login bursts.
  - **Mitigation:** Cache `/api/properties/stats` in Redis (e.g., 30–60s TTL or invalidated on property mutation), replace `$regex` with full-text/Atlas Search, paginate `/api/users`, and tune `UV_THREADPOOL_SIZE`.
- **10,000 Concurrent Users:**
  - **Bottlenecks:** Single Express process event loop, uncached MongoDB standalone instance, and lack of CDN/edge caching for API/images will cause cascading timeouts (`503`/socket exhaustion).
  - **Mitigation:** Run multiple stateless API replicas behind a reverse proxy/load balancer, deploy MongoDB as a Replica Set (read scaling + HA) with Redis caching, offload search to Atlas Search/OpenSearch, serve frontend + uploaded images via CDN, and add horizontal rate limiting via Redis.

### Failure Scenarios
- **Database Downtime:** `GET /api/health` accurately reports `503` when `readyState !== 1`. However, `connectDB` calls `process.exit(1)` on startup failure, and Mongoose's default command buffering causes requests during mid-run disconnects to hang until timeout instead of failing fast with `503`. Configure `bufferCommands: false` (or an explicit DB-readiness guard middleware) and container health checks.
- **External API / Image Host Failures:** External `imageUrl` hosts (e.g., Unsplash) failing trigger repeated `onError` retries in browsers (Section 6.4). Storing optimized images on a CDN-backed object store with a local SVG fallback prevents this failure mode.

---

## 9. Performance Improvements Summary

1. **Debounce Search/Price Inputs & Cancel Stale Requests (`PropertiesPage.jsx`)** — eliminates keystroke API storms and race conditions.
2. **Cache `/api/properties/stats` & Replace 6 Queries with 1 `$facet` Aggregation (`propertyController.js`)** — reduces stats DB round-trips from 6 queries to 1 query, and near-zero with Redis caching.
3. **Remove Unnecessary `.populate('createdBy')` on List Endpoints (`propertyController.js`)** — avoids extra `$in` user lookups on every property page load.
4. **Add Proper Text & Compound ESR Indexes (`Property.js`)** — eliminates `COLLSCAN` and blocking in-memory sorts.
5. **Lazy-Load Admin Routes (`App.jsx`)** — shrinks initial JS bundle downloaded by guests and standard users.
6. **Use `lean()` on Read-Only Mongoose Queries** — skips Mongoose document hydration overhead on list and stats endpoints.

---

## 10. Testing & Reliability Audit (Audit 6)

### Current Coverage Assessment
- **Backend Automated Tests:** `0` committed tests (`backend/package.json` has no `test` script). Validation during initial build relied on an ad-hoc external script, leaving regressions unguarded.
- **Frontend Automated Tests:** `0` unit/component/E2E tests. Only `oxlint` (`0` errors, `1` warning) and `vite build` exist.
- **Observed Reliability Bugs:**
  1. Malformed JSON payloads return `500` instead of `400`.
  2. Blocked CORS requests return `500` instead of `403`.
  3. External fallback image failure causes infinite `onError` loop.
  4. `PropertiesPage` ignores external URL `searchParams` updates once mounted.
  5. No React `ErrorBoundary` to isolate render crashes.

### Recommended Testing Strategy
1. **Backend Integration & Unit Tests (`Vitest` or `node:test` + `Supertest` + `mongodb-memory-server`):**
   - Unit test `validators.js`, `ApiError`, and token helpers.
   - Integration test every endpoint for happy paths, invalid payloads (`400`), malformed JSON (`400`), invalid ObjectIds (`400`), missing resources (`404`), unauthenticated requests (`401`), expired/tampered JWTs (`401`), standard-user RBAC blocks (`403`), duplicate emails (`409`), and search/filter/pagination accuracy.
2. **Frontend Component & Flow Tests (`Vitest` + `@testing-library/react` + `MSW`):**
   - Test `AuthContext`, `ProtectedRoute`, `AdminRoute`, `PropertyForm` validation, `PropertiesPage` URL sync + debounced filtering, and `ConfirmModal` keyboard accessibility.
3. **End-to-End Tests (`Playwright`):**
   - Smoke-test register -> login -> browse/filter -> view details -> admin create/edit/delete -> logout against a real test database.
4. **CI Gate:** Run `lint`, `build`, backend integration tests, and frontend tests on every pull request.

---

## 11. Prioritized Implementation Roadmap & Action List

### Phase 1 — Critical Security & Bug Fixes (Immediate)
1. **[High]** Add `helmet`, disable `x-powered-by`, and add `express-rate-limit` on `/api/auth/*` and global API routes (`backend/app.js`, `backend/routes/authRoutes.js`).
2. **[High]** Fix `errorHandler` for malformed JSON (`400`) and CORS errors (`403`) (`backend/app.js`, `backend/middleware/errorMiddleware.js`).
3. **[High]** Migrate JWT delivery from `localStorage` to `HttpOnly`, `SameSite=Lax`, `Secure` cookies + short-lived access tokens + refresh rotation / `tokenVersion` revocation + CSRF protection (`authController.js`, `authMiddleware.js`, `api.js`, `AuthContext.jsx`).
4. **[Medium]** Remove hardcoded seed passwords (`seed.js`), enforce minimum `JWT_SECRET` length (`env.js`), strengthen password validation + bcrypt rounds=12 (`User.js`, `validators.js`).
5. **[Low]** Strip `email` and `role` from public `createdBy` population (`propertyController.js`).

### Phase 2 — Reliability, Database & Backend Refactoring
6. **[High]** Replace `$regex` search with MongoDB text index / Atlas Search and add ESR compound indexes + `.lean()` (`Property.js`, `propertyController.js`).
7. **[Medium]** Consolidate `getPropertyStats` into a single `$facet` aggregation + optional caching (`propertyController.js`).
8. **[Medium]** Add pagination & search to `GET /api/users` and server-driven pagination to `AdminDashboardPage` (`userController.js`, `AdminDashboardPage.jsx`).
9. **[Medium]** Add `zod` request validation middleware (query + body + params), `pino` structured logging, and graceful DB shutdown (`server.js`, `db.js`).
10. **[Medium]** Establish automated test suites (`node:test`/`Supertest` + `Vitest`/`RTL` + `Playwright`).

### Phase 3 — Frontend Architecture & Premium UX Upgrade
11. **[High]** Debounce `PropertiesPage` filters, add `AbortController`, and derive state directly from `searchParams`.
12. **[Medium]** Fix `onError` infinite image loop via a reusable `<PropertyImage />` with local fallback; memoize `AuthContext` and split `useAuth` to resolve `oxlint` warning.
13. **[Medium]** Add `React.lazy` code splitting, React `ErrorBoundary`, and accessible keyboard/focus handling on `ConfirmModal`.
14. **[Low]** Remove leftover Vite template files, unify Tailwind `@theme` tokens, and introduce premium features (multi-image gallery, saved favorites, inquiry/tour request workflow, skeleton loaders, toast notifications).
