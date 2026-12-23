# EstateDesk Testing, Benchmarking & QA Strategy

This guide documents EstateDesk's automated tests, database explain profiling, `k6` load benchmarks, browser E2E testing, and how to run verification suites safely against isolated databases.

---

## 1. Test Suites Inventory

### Backend (`cd backend; npm test`) — `64 tests across 28 suites`
Runs sequentially (`node --test --test-concurrency=1 tests/*.test.mjs`) against isolated MongoDB test databases:

| Suite File | Coverage |
| :--- | :--- |
| [finalQaIntegration.test.mjs](../backend/tests/finalQaIntegration.test.mjs) | Auth lifecycle, escalation blocks, JWT expiry/tamper, refresh reuse, moderation gating, invalid queries/ObjectIds, shortlist/enquiry/review isolation, RBAC, SSRF, `429` rate limits (`estatedesk_final_qa_api`). |
| [module8Hardening.test.mjs](../backend/tests/module8Hardening.test.mjs) | `explain("executionStats")` zero-`COLLSCAN`/zero-`SORT` verification, atomic `ImportedProperty` unlinking on `Property` deletion, RBAC/CSRF/Origin checks (`estatedesk_module8_hardening`). |
| [module7AuthorizedAdapter.test.mjs](../backend/tests/module7AuthorizedAdapter.test.mjs) | Partner REST adapter & mock server: default disabled state, SSRF/HTTPS rules, secret redaction, `401`/`403` fail-fast, bounded `429`/`503` retries, timeouts, `updatedSince` incremental deltas, field publish permissions (`estatedesk_module7_partner`). |
| [module6DataQuality.test.mjs](../backend/tests/module6DataQuality.test.mjs) | Indian currency (`Lakh`/`Crore`/rent), unit conversion (`sq yd`/`sq m`/`acre`), locality aliases, media validation, provenance, and 0–100 Data Quality scoring. |
| [module5E2E.test.mjs](../backend/tests/module5E2E.test.mjs) | End-to-end ingestion, deduplication, status lifecycle, lock contention, recovery, and promotion workflow. |
| [module4ImportApi.test.mjs](../backend/tests/module4ImportApi.test.mjs) | Admin import overview aggregation, filtering, sorting, populated history, and status confirmation. |
| [module3Sync.test.mjs](../backend/tests/module3Sync.test.mjs) | Automated sync engine, noise-resistant diffing, missing-scan thresholds, DB lock lease/recovery, and scheduler safety. |
| [module2Import.test.mjs](../backend/tests/module2Import.test.mjs) | Unique identity keys, batch idempotency, concurrent import deduplication, and Vital Space dry-run lock. |
| [vitalSpaceScraper.test.mjs](../backend/tests/vitalSpaceScraper.test.mjs) | `robots.txt` enforcement, fixture HTML parsing, PII scrubbing, range extraction, and `maxRecords` capping. |
| [phase6.test.mjs](../backend/tests/phase6.test.mjs) | Advanced search filters, galleries/floor plans, approval workflow, favorites sync, enquiries, and reviews aggregation. |
| [phase4eAuth.test.mjs](../backend/tests/phase4eAuth.test.mjs) | Registration optimization, duplicate email conflict atomicity, login validation, and cookie/session checks. |
| [phase4a.test.mjs](../backend/tests/phase4a.test.mjs) | Bounded LRU/TTL cache hit/miss/eviction/invalidation, Helmet headers, and `Cache-Control: no-store`. |
| [phase3Fixes.test.mjs](../backend/tests/phase3Fixes.test.mjs) | Prefix token search (`Aust` -> `Austin`), Mongoose buffering/503 error mapping, and index optimizations. |

### Frontend (`cd frontend`)
- **Lint (`npm run lint`):** `oxlint` across `79` files (`0` warnings, `0` errors).
- **Unit Tests (`npm test`):** `11 tests across 9 suites` covering `importService`, URL search param clamping/round-tripping, `AbortSignal` cancellation, image error fallback guard, INR currency formatting, and EMI calculations.
- **Build (`npm run build`):** Vite production bundle (`161` modules transformed, code-split lazy routes).

---

## 2. Database Profiling & Local Load Testing (`backend/load-tests/`)

- **Index & Explain Verification ([module8_db_explain.mjs](../backend/load-tests/module8_db_explain.mjs)):** Verified on `2,600` synthetic `Property` documents and `1,000` `ImportedProperty` documents—all 14 audited query patterns completed with `0` `COLLSCAN` and `0` in-memory `SORT`.
- **Controlled `k6` Benchmarks ([module8_load_verify.mjs](../backend/load-tests/module8_load_verify.mjs)):** Verified local single-machine loopback throughput on `2,500` seeded properties (with rate-limiting raised exclusively for local throughput probing):
  - Public Listing & Search (`25 VUs`, `8s`): `9,167` reqs, `1,143.22 RPS`, `33.05 ms` p95, `0%` errors
  - Property Details (`25 VUs`, `6s`): `10,896` reqs, `1,811.70 RPS`, `18.44 ms` p95, `0%` errors
  - Login (`bcrypt` cost 10, `10 VUs`, `6s`): `346` reqs, `55.93 RPS`, `206.18 ms` p95, `0%` errors
  - Admin & Import APIs (`10 VUs`, `6s`): `1,446` reqs, `239.97 RPS`, `55.44 ms` p95, `0%` errors
  - Concurrent Contention: `10` identical batch requests -> `1` stored record; `6` parallel sync triggers -> `1 × 200` + `5 × 409 Conflict`.

> These numbers reflect controlled local loopback test runs on Windows and are **not** guarantees of production capacity under external network latency, TLS termination, or production traffic patterns.

---

## 3. Live Browser & Responsive Verification

- **Interactive E2E Matrix:** Executed guest registration, persistent login/refresh/logout, search/filter/sort/pagination/empty states, gallery/floor-plan tabs, shortlist persistence, 2-property comparison, enquiry submission, EMI recalculation, reviews, user property submission (`Pending Approval`), admin approval/edit/enquiry/review/user management, 404 fallback, and all 8 `/admin/imports` tabs.
- **Responsive Viewport Matrix:** Verified `12` primary routes across Desktop (`1440×900`), Tablet (`847×900`), and Mobile (`390×844`) (`36/36` checks) with `0px` horizontal overflow, `0` broken visible images, `0` console errors, and `0` HTTP `>= 500` responses.

---

## 4. Local Backup & Recovery Procedure

For local snapshots prior to schema changes (requires MongoDB Database Tools installed locally):

```bash
mongodump --uri="mongodb://127.0.0.1:27017/estatedesk" --gzip --archive=./backups/estatedesk_snapshot.archive.gz
mongorestore --gzip --archive=./backups/estatedesk_snapshot.archive.gz --nsFrom="estatedesk.*" --nsTo="estatedesk_verify.*"
```
