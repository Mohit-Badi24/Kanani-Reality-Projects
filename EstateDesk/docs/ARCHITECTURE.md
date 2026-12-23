# EstateDesk System Architecture

This document details EstateDesk's full-stack architecture, module boundaries, database models, authentication session flow, and property import/approval pipelines.

---

## 1. High-Level System Overview

```mermaid
flowchart LR
  subgraph Client["Frontend (React 19 + Vite + Tailwind CSS v4)"]
    UI["Pages & UI Components"]
    Ctx["Contexts (Auth, Shortlist, Compare, Toast)"]
    Api["Axios Client (withCredentials, Single-Flight Refresh & CSRF)"]
    UI --> Ctx --> Api
  end

  subgraph Server["Backend (Node.js ESM + Express 5)"]
    Sec["Helmet + CORS + Compression + Rate Limit"]
    AuthMW["JWT Cookie Auth + RBAC + CSRF Guards"]
    Ctrl["Domain Controllers"]
    Cache["Bounded LRU/TTL Cache"]
    ImportEng["Adapter Registry -> Normalization -> Dedup -> Sync & Locking"]
    Sec --> AuthMW --> Ctrl
    Ctrl --> Cache
    Ctrl --> ImportEng
  end

  subgraph Data["Persistence & External Boundaries"]
    DB[("MongoDB (11 Mongoose Models)")]
    Feed["Authorized Partner REST Feed (Disabled by Default)"]
    Ctrl --> DB
    ImportEng --> DB
    ImportEng -.->|"Gated: PARTNER_FEED_ENABLED=false"| Feed
  end

  Api -->|"HTTPS/HTTP JSON + Cookies"| Sec
```

---

## 2. Backend Layer Architecture (`backend/`)

- **Entry & Lifecycle ([server.js](../backend/server.js), [db.js](../backend/config/db.js)):** Connects MongoDB with bounded pool settings (`maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, `waitQueueTimeoutMS: 5000`), configures HTTP keep-alive/request timeouts (`65s` keep-alive, `66s` headers, `30s` request), initializes interrupted sync lock recovery (`SYNC_SCHEDULER_ENABLED=false` by default), and handles `SIGINT`/`SIGTERM` graceful drains.
- **Express Pipeline ([app.js](../backend/app.js)):** Mounts `trust proxy`, `helmet` CSP & security headers, origin-allowlisted `cors`, response `compression`, `cookieParser`, JSON (`1MB`) and URL-encoded (`100KB`) body parsers, `/api/health`, `apiLimiter`, `noStoreCache` on private/admin paths, domain routes, and centralized `errorHandler`.
- **Route Modules (`backend/routes/`):**
  - `/api/auth`: CSRF issuance, registration, login, token refresh, logout, current profile.
  - `/api/properties`: Public/admin listing & search, statistics aggregation, user submissions, single-listing retrieval, CRUD, admin approval moderation, and nested property reviews.
  - `/api/favorites`: Authenticated persistent user shortlist & guest-to-account sync.
  - `/api/enquiries`: Public/authenticated enquiry creation, user enquiry inbox, and admin enquiry status management.
  - `/api/reviews`: Admin moderation listing and owner/admin review update/deletion with automatic property rating recalculation.
  - `/api/users`: Admin-only paginated user directory and role summary.
  - `/api/imports`: Admin-only import dashboard, batch ingestion, sync execution/locking, history audit, source configuration, and promotion to live catalog.

---

## 3. Database Data Model (`backend/models/`)

1. **`User`:** Account identity (`name`, lowercase unique `email`, `bcrypt`-hashed `password`, `role: 'user' | 'admin'`).
2. **`Session`:** Dedicated refresh-session store (`user`, `tokenHash`, `usedTokenHashes`, `expiresAt` with TTL `expireAfterSeconds: 0`, `revokedAt`, `revokedReason`).
3. **`Property`:** Live real-estate catalog (`title`, `description`, numeric INR `price`, `propertyType`, `listingType`, `location`, `bedrooms`, `bathrooms`, `areaSqFt`, `imageUrl`, `galleryImages`, `floorPlanImages`, `amenities`, `availabilityStatus`, `approvalStatus`, `averageRating`, `reviewCount`, `searchTokens`, `createdBy`). Indexed for weighted `$text` search, anchored prefix search, ESR filtering/sorting, and admin approval queue (`{ approvalStatus: 1, createdAt: -1 }`).
4. **`Favorite`, `Review`, `Enquiry`:** User shortlist pairs (`{ user, property }` unique), property ratings (`{ property, user }` unique), and property enquiries with admin notes/status (`New`, `Contacted`, `In Progress`, `Closed`).
5. **`ImportedProperty`:** External/synthetic staging records kept strictly isolated from live `Property` listings until admin approval & promotion (`sourceRecordKey`, `(sourceSlug, sourceUrl)`, `(sourceSlug, sourceListingId)` unique indexes; `normalized.*` fields; `dataQuality` score/breakdown; `fieldProvenance`; `possibleCrossSourceMatches`; `rawSourceData`).
6. **`PropertySource`, `PropertyImportLog`, `PropertyHistory`, `SyncLock`:** Source configuration and authorization metadata (`integrationType`, `authorization.fieldPermissions`), per-batch/per-run telemetry (`scanCompleteness`), field-level audit log, and atomic per-source DB mutex lock (`sourceSlug` unique + `expiresAt`).

---

## 4. Authentication & Single-Flight Session Refresh Flow

```mermaid
sequenceDiagram
  participant Browser as React App (Axios)
  participant API as Express API
  participant Auth as authController / Session DB

  Browser->>API: POST /api/auth/login (email, password, Origin)
  API->>Auth: Verify bcrypt hash & create Session (SHA-256 refresh hash)
  Auth-->>Browser: Set HttpOnly ed_access (15m) + ed_refresh (7d) + ed_csrf

  Browser->>API: Protected GET/POST (with X-CSRF-Token & cookies)
  API-->>Browser: 401 Access token expired
  Note over Browser: Single-flight refreshPromise deduplicates concurrent 401 retries
  Browser->>API: POST /api/auth/refresh (ed_refresh + X-CSRF-Token)
  API->>Auth: Atomic findOneAndUpdate rotating tokenHash & storing usedTokenHash
  Auth-->>Browser: New ed_access + rotated ed_refresh
  Browser->>API: Replay original request transparently
```

- **Logout & Compromise Containment:** Logout revokes the active `Session` record in MongoDB (`revokedAt`) and clears all cookies. Reusing an already rotated refresh token triggers automatic session revocation (`refresh_token_reuse_detected`).

---

## 5. Adapter-Based Property Import & Promotion Workflow

1. **Adapter Contract ([baseAdapter.js](../backend/imports/adapters/baseAdapter.js), [adapterRegistry.js](../backend/imports/adapters/adapterRegistry.js)):** Registers `synthetic_test`, `authorized_partner_feed` (disabled unless explicitly configured), and `vital_space` (permanently locked to dry-run mode).
2. **Resilient Partner Client ([authorizedFeedClient.js](../backend/imports/clients/authorizedFeedClient.js)):** Enforces HTTPS + non-internal hosts, rate-limit pacing, `AbortController` timeouts, fail-fast `401`/`403` aborts, bounded `429 Retry-After` and `5xx` retries, and secret redaction.
3. **Module 6 Normalization & Data Quality (`backend/imports/normalization/`):** Standardizes Indian price text (`Lakh`, `Crore`, `/month`), area conversions (`sq yd`, `sq m`, `acre` -> `sq ft`), city/locality aliases, BHK/bath/furnishing extraction, media validation, field provenance, and 0–100 Data Quality scoring.
4. **Deduplication, Locking & Status Lifecycle (`backend/imports/services/`):** Enforces atomic `SyncLock`, prevents partial/failed/suspicious/incremental (`updatedSince`) scans from falsely marking listings missing, records field diffs in `PropertyHistory`, and flags cross-source similarities without auto-merging.
5. **Human-in-the-Loop Publishing Gate ([importController.js](../backend/controllers/importController.js)):** Admins inspect records in `/admin/imports`, approve or reject, and explicitly link or create a live `Property` while enforcing source `fieldPermissions` (`publishDescription`, `publishImageReferences`). Deleting a promoted live `Property` atomically clears `ImportedProperty.linkedPropertyId`.

---

## 6. Frontend Architecture (`frontend/src/`)

- **Routing & Code Splitting ([App.jsx](../frontend/src/App.jsx)):** `HomePage` is bundled eagerly; 16 secondary pages load lazily inside [RouteErrorBoundary.jsx](../frontend/src/components/RouteErrorBoundary.jsx) and `<Suspense>`.
- **Contexts (`frontend/src/context/`):** `AuthContext` (session restoration & auth events), `ShortlistContext` (DB-backed favorites synced on login), `CompareContext` (up to 4 comparison listings), and `ToastContext`.
- **Admin Separation:** Dedicated [AdminDashboardPage.jsx](../frontend/src/pages/AdminDashboardPage.jsx) and [ImportManagementPage.jsx](../frontend/src/pages/admin/ImportManagementPage.jsx) sit behind `AdminRoute` and expose modular domain panels under `components/admin/imports/`.
