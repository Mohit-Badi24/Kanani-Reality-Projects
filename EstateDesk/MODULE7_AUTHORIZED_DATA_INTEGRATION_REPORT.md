# EstateDesk — Module 7: Authorized Real-World Property Data Integration Report

> **Integration Status:** Architecture & Partner REST API Adapter Implemented (`liveEnabled: false` / Disabled by Default Pending External Credentials & Written Authorization)

---

## 1. Mandatory Authorization Gate Outcome

Before implementing any external connector, an audit of `backend/.env`, `backend/.env.example`, `backend/config/`, `backend/imports/`, and existing source documentation confirmed:

1. **No External Partner Credentials or Feed URLs Exist:** There are no third-party partner API keys, official partner feed endpoints, XML/CSV/JSON feed URLs, or documented rate-limit agreements present in the repository.
2. **No Written Scraping or Republication Permission Exists:** Neither Vital Space (`vitalspace.in`) nor any external property portal has written permission for automated scraping, bulk storage, or public republication.
3. **Compliance Guardrails Maintained:**
   - **Vital Space (`vital_space`)** remains permanently restricted to **dry-run PoC only** (`allowPersistentImport: false`, `PROTECTED_DISALLOWED_PERSISTENT_SOURCES`, disabled scheduling).
   - **No anti-bot evasion or unauthorized scraping** was implemented.
   - **Live partner integration is disabled by default** (`PARTNER_FEED_ENABLED=false`, `PARTNER_FEED_ALLOW_PERSISTENT_IMPORT=false`, `authorization.status: "pending_authorization"`).
   - All Module 7 persistent integration, retry, timeout, incremental sync, and publishing verification tests ran exclusively against **synthetic fixtures and an isolated local HTTP mock partner server** using an isolated MongoDB test database (`estatedesk_module7_partner`).

---

## 2. Architecture & Components Added

Instead of bypassing permissions or duplicating import pipelines, Module 7 adds a documented, reusable **Partner REST/JSON Feed Adapter** integrated cleanly into the existing Module 2–6 synchronization, normalization, data quality, history, and review architecture:

| Component | File | Purpose |
| :--- | :--- | :--- |
| **Environment Configuration** | [env.js](file:///d:/practice/estatedesk/backend/config/env.js), [.env.example](file:///d:/practice/estatedesk/backend/.env.example) | Adds safe `PARTNER_FEED_*` configuration flags (`enabled: false`, `allowPersistentImport: false`, timeouts, rate limits, field storage/publish permissions) without hardcoding secrets. |
| **Resilient HTTP Feed Client** | [authorizedFeedClient.js](file:///d:/practice/estatedesk/backend/imports/clients/authorizedFeedClient.js) | Validates HTTPS & non-internal host requirements (`validatePartnerFeedConfig`), enforces per-client request pacing, `AbortController` timeouts, fail-fast `401`/`403` auth abort, bounded `429 Retry-After` and `5xx` retries, JSON parse validation, and secret/Bearer/query parameter redaction (`sanitizeDiagnosticMessage`). |
| **Authorized Partner Adapter** | [authorizedPartnerAdapter.js](file:///d:/practice/estatedesk/backend/imports/adapters/authorizedPartnerAdapter.js) | Implements `baseAdapter` contract (`authorized_partner_feed`), REST pagination (`validatePartnerApiPageEnvelope`), incremental `updatedSince` queries, optional detail retrieval, explicit status mapping (`available`, `sold`, `rented`, `removed`), storage-time field permission filtering, and clean secret-free `rawSourceData` snapshots. |
| **Adapter Registry** | [adapterRegistry.js](file:///d:/practice/estatedesk/backend/imports/adapters/adapterRegistry.js) | Registers `authorized_partner_feed` alongside `synthetic_test` and `vital_space` and exposes non-secret adapter status (`integrationType`, `isConfigured`, `liveEnabled`, `configurationIssues`, `authorization`) via `/api/imports/sync/status`. |
| **Source Authorization Schema** | [PropertySource.js](file:///d:/practice/estatedesk/backend/models/PropertySource.js) | Adds `integrationType` enum (`synthetic`, `partner_api`, `json_feed`, `xml_feed`, `csv_feed`, `dry_run_poc`) and `authorization` metadata (`status`, `basis`, `documentedRateLimitRpm`, `verifiedAt`, and `fieldPermissions`). |
| **Incremental Sync Support** | [PropertyImportLog.js](file:///d:/practice/estatedesk/backend/models/PropertyImportLog.js), [propertyObservationService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyObservationService.js), [propertySyncService.js](file:///d:/practice/estatedesk/backend/imports/services/propertySyncService.js) | Adds `scanCompleteness.incrementalOnly` so `updatedSince` delta syncs neither fail `empty_suspicious` on zero updates nor wrongly increment `consecutiveMissingScans` / mark unmentioned listings `not_seen`. |
| **Explicit Status Fix** | [propertyStatusService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyStatusService.js) | Fixed `resolveIncomingSourceStatus` so explicit source statuses of `'removed'` (from partner `withdrawn`/`deleted` status) transition directly to `removed` instead of falling back to `previousStatus`. |
| **Controller Permission & Trigger Updates** | [importController.js](file:///d:/practice/estatedesk/backend/controllers/importController.js) | Enforces `fieldPermissions` (`publishDescription`, `publishImageReferences`, `requireSourceAttribution`) during `linkOrPublishImportedProperty`, blocks accidental external image publishing when `publishImageReferences: false` without an authorized `overrides.imageUrl` (`400`), accepts validated `updatedSince` / `pageSize` on registered `partner_api`/`json_feed` triggers, and adds `dataQualityDistribution` (`high`, `medium`, `low`, `averageScore`) to `/api/imports/sync/status`. |
| **Admin Dashboard Enhancements** | [ImportOverview.jsx](file:///d:/practice/estatedesk/frontend/src/components/admin/imports/ImportOverview.jsx), [SourceManagementPanel.jsx](file:///d:/practice/estatedesk/frontend/src/components/admin/imports/SourceManagementPanel.jsx), [SyncManagementPanel.jsx](file:///d:/practice/estatedesk/frontend/src/components/admin/imports/SyncManagementPanel.jsx), [StatusBadge.jsx](file:///d:/practice/estatedesk/frontend/src/components/StatusBadge.jsx) | Displays Portfolio Data Quality Distribution, adapter `Connection State` (`Live Disabled` vs `Configured`), `Authorization Basis`, and `Field Permissions` while keeping `authorized_partner_feed` and `vital_space` locked against unpermitted persistent sync/scheduling and exposing zero secrets. |

---

## 3. Data Mapping, Normalization & Permission Enforcement

Incoming partner JSON records pass through the shared **Module 6** pipeline without duplicating logic:

1. **Envelope & Item Validation:** `validatePartnerApiPageEnvelope` validates root JSON object structure, `data` array presence, `pagination` (`page`, `totalPages`, `hasNextPage`, `total`), and `meta` (`updatedSince`, `incremental`, `confirmedEmpty`).
2. **Storage Permissions Filtering (Pre-Normalization):**
   - `storeDescription: false` strips `description` prior to MongoDB persistence and adds a provenance warning.
   - `storeImageReferences: false` clears `mainImageUrl`, `galleryImageUrls`, and `imageCaptions`.
   - `storeFloorPlans: false` omits `floorPlanImageUrls`.
   - `allowImageDownload: false` preserves URL-reference-only storage (no automated remote binary downloading).
3. **Shared Module 6 Normalization & Deduplication:** `normalizeObservation` passes fields (`pricing.displayText` / `salePriceInr` / `rentAmountInr`, `specifications`, `location`, `media`, `rawStatus`) into `validateAndSanitizeImportRecord`, generating canonical INR amounts, normalized areas (`sq ft`), standardized localities/cities, `dataQuality.score` (0–100), and `sourceRecordKey` deduplication.
4. **Admin Publish Permissions Gate (`POST /api/imports/properties/:id/link`):**
   - Requires `adminReviewStatus === 'approved'`.
   - When `publishDescription: false`, substitutes a neutral attribution summary containing `sourceName` instead of publishing external marketing copy.
   - When `publishImageReferences: false`, refuses (`400`) to publish unless the admin provides an authorized EstateDesk-owned `overrides.imageUrl`, ensuring third-party URLs cannot leak into the public `Property` catalog, and forces `galleryImages: []` and `floorPlanImages: []`.

---

## 4. Verification Results

All tests below executed after final edits against isolated test databases and synthetic/mocked HTTP fixtures (**zero live external feeds were contacted or persisted**):

### A. Module 7 Isolated Integration & Security Suite ([module7AuthorizedAdapter.test.mjs](file:///d:/practice/estatedesk/backend/tests/module7AuthorizedAdapter.test.mjs))
- **Result:** **4 / 4 subtests passed** (`estatedesk_module7_partner`, dropped before and after run):
  - **Test A (Default Safety & Secret Hygiene):** Confirmed `PARTNER_FEED_ENABLED=false`, `allowPersistentImport: false`, `authorization.status === 'pending_authorization'`, HTTP `403` on persistent sync attempts for both `authorized_partner_feed` and `vital_space`, safe dry-run disabled handling, and absence of API keys from `/api/imports/sync/status`.
  - **Test B (Config Security & Redaction):** Verified `http://` rejection when `allowHttpForTests: false`, SSRF internal IP/localhost blocking (`127.0.0.1`), invalid header name rejection, malformed API envelope rejection, and Bearer/query/secret scrubbing via `sanitizeDiagnosticMessage`.
  - **Test C (HTTP Resilience):** Verified `X-API-Key` header delivery, single-attempt fail-fast on `401` (`PARTNER_AUTH_EXPIRED`) and `403` (`PARTNER_FORBIDDEN`) without leaking credentials, bounded `429 Retry-After` recovery and exhaustion, bounded `503` failures (`502 PARTNER_UPSTREAM_5XX`), malformed JSON handling (`PARTNER_INVALID_JSON`), and `AbortController` timeouts (`504 PARTNER_TIMEOUT`).
  - **Test D (End-to-End Sync, Incremental Sync & Publish Permissions):** Verified multi-page REST ingestion (3 properties across 2 pages), Module 6 INR/area/quality normalization, idempotent zero-change re-sync, invalid `updatedSince` rejection (`400`), valid `updatedSince` incremental delta preserving unmentioned listings (`notSeenCount: 0`, `incrementalOnly: true`, `PropertyHistory` price diff), explicit `withdrawn` -> `removed` and missing-scan `not_seen` reconciliation, `storeFloorPlans: false` ingest stripping, publish gate refusal (`400`) without `overrides.imageUrl` + safe attribution-only publish (`200`), and accurate `/api/imports/sync/status` `dataQualityDistribution`.

### B. Full Backend & Frontend Regression Verification
- **Backend Full Test Suite (`cd backend; npm test`):** **58 / 58 tests across 26 suites passed** (0 failures, covering Security Phases 1–4E, Phase 6 INR/Advanced Features, Vital Space PoC, and Modules 2, 3, 4, 5, 6, and 7).
- **Frontend Lint (`cd frontend; npm run lint`):** **0 warnings, 0 errors** across 78 files (`oxlint`).
- **Frontend Unit Tests (`cd frontend; npm test`):** **11 / 11 tests across 9 suites passed**.
- **Frontend Production Build (`cd frontend; npm run build`):** Built cleanly in `1.24s` (zero Vite/Rollup errors).

### C. Live Browser Verification (Isolated DB `estatedesk_module7_browser`)
- Verified `/admin/imports` in headless Chromium (`http://localhost:5173`) at desktop (`1280x800`) and mobile (`390x844`) viewports with zero uncaught console errors and zero `5xx` network errors:
  - **Overview Tab:** Confirmed **Data Quality Score Distribution** (`Portfolio Mean Score: 93 / 100`, High/Medium/Low buckets) rendered accurately.
  - **Sources Tab:** Confirmed all 3 adapters (`Authorized Partner Feed`, `Synthetic Test`, `Vital Space`) rendered cleanly with `Pending Authorization`, `Live Disabled (No Credentials)`, `Authorization Basis`, `Field Permissions`, and zero exposed secrets.
  - **Sync Controls Tab:** Confirmed `Authorized Partner Feed` and `Vital Space` hide persistent sync and scheduling actions while protected.
- Temporary `estatedesk_module7_browser` database was dropped and both temporary dev servers were terminated after verification.

---

## 5. Prerequisites Before Activating a Live External Feed

To enable live synchronization for a specific authorized partner in production or staging:

1. Obtain a **written partner API agreement / feed license** documenting allowed storage (`storeDescription`, `storeImageReferences`, `storeFloorPlans`), public display rights (`publishDescription`, `publishImageReferences`, `requireSourceAttribution`), and permitted polling rate limits.
2. Configure environment variables securely in `backend/.env` (never commit secrets):
   - `PARTNER_FEED_ENABLED=true`
   - `PARTNER_FEED_ALLOW_PERSISTENT_IMPORT=true`
   - `PARTNER_FEED_BASE_URL=https://<documented-partner-api-domain>`
   - `PARTNER_FEED_API_KEY=<partner-issued-credential>`
   - Set documented `PARTNER_FEED_RATE_LIMIT_MS` and `PARTNER_FEED_STORE_*` / `PARTNER_FEED_PUBLISH_*` permission flags matching the contract.
3. Verify schema alignment with any partner payload differences (custom JSON path or XML/CSV feed mapping) inside `authorizedPartnerAdapter.js` or a new dedicated adapter under `backend/imports/adapters/` registered in `adapterRegistry.js`.
4. Trigger an initial manual `dryRun: true` check from `/admin/imports` before executing persistent synchronization.
