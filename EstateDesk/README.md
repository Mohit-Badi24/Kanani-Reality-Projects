# EstateDesk — Full-Stack Real Estate & Property Import Management Platform

**EstateDesk** is a full-stack real estate discovery, listing governance, and authorized property import management platform built with **React 19**, **Express 5**, **MongoDB / Mongoose 9**, and **Tailwind CSS v4**. Designed with a warm ivory, charcoal, and champagne-gold editorial interface, it combines consumer property browsing in **Indian Rupees (INR ₹)** with hardened cookie-based JWT authentication, human-in-the-loop listing moderation, and an adapter-driven ingestion and synchronization engine.

---

## 1. Project Overview

- **Project Name:** EstateDesk
- **What It Does:** Provides a consumer property discovery portal (search, filters, shortlist, comparison, EMI calculator, enquiries, reviews), a member/admin management workspace, and an isolated import/synchronization staging console for external property feeds.
- **Problem It Solves:** Prevents unverified or unnormalized external listing data from polluting a live real estate catalog by staging incoming records through normalization, deduplication, quality scoring, licensing gates, and mandatory admin approval.
- **Intended Users:** Home buyers/tenants browsing listings, property owners submitting listings, and platform administrators moderating catalog listings and managing authorized data feeds.

---

## 2. Features

### Completed / Implemented Features
- **Consumer & Property Discovery:**
  - Weighted MongoDB `$text` search with anchored prefix-token fallback, locality filtering, `Buy`/`Rent` type, categories (`Apartment`, `Villa`, `House`, `Commercial`), INR price bounds, bedroom/bathroom/area filters, sorting, and URL-synced server-side pagination.
  - Property presentation views with photo galleries, floor-plan tabs, amenities, `Intl.NumberFormat('en-IN')` pricing, and local fallback image handling (`/images/fallback-property.jpg`).
  - Guest shortlist (`localStorage`) synced automatically to MongoDB (`Favorite`) upon sign-in, plus side-by-side comparison for up to 4 residences.
  - Interactive INR home-loan EMI calculator, verified enquiries with status tracking, and single-review-per-user ratings with server-side average recalculation.
- **Authentication & Security:**
  - `HttpOnly` JWT access (`15m`) and refresh (`7d`) cookies backed by SHA-256 hashed `Session` records with atomic rotation and reuse detection.
  - Double-submit CSRF protection (`X-CSRF-Token` vs `ed_csrf`), `Origin`/`Referer` allowlist validation, Helmet CSP headers, `Cache-Control: no-store` on private/admin routes, and layered `express-rate-limit` rules.
  - Server-enforced RBAC (`user` vs `admin`) and SSRF/internal-IP rejection for external source URLs.
- **Admin Stewardship & Import Engine:**
  - `/admin` portal for listing moderation (`Approved`, `Pending Approval`, `Rejected`, `Draft`), enquiry handling, review moderation, and paginated user browsing.
  - `/admin/imports` eight-tab console for KPI summaries, data quality score distribution (`0–100`), staged property review/promotion, `SyncLock` mutual exclusion, audit history, pending verification queues, source compliance, and error diagnostics.
  - Indian price parser (`Lakh`, `Crore`, `/month`), unit conversion (`sq yd`, `sq m`, `acre` → `sq ft`), field provenance tracking, identity deduplication, and cross-source match flagging.

### Planned / Not Implemented (Gated or Deferred)
- Live external partner feed ingestion (disabled by default via `PARTNER_FEED_ENABLED=false` and `PARTNER_FEED_ALLOW_PERSISTENT=false` until written authorization and API credentials exist).
- Persistent sync for `vital_space` (permanently locked to dry-run mode).
- Production infrastructure provisioning (TLS termination, automated `mongodump` backups, shared Redis store for multi-instance rate limiting/caching).
- Additional portfolio screenshots documented in [`docs/screenshots/README.md`](./docs/screenshots/README.md).

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.3`, Vite `8.4`, React Router DOM `7.18`, Tailwind CSS `4.3` (`@tailwindcss/vite`), Axios `1.22` |
| **Backend** | Node.js (ES Modules), Express `5.3`, Compression, Cookie-Parser, CORS, Dotenv |
| **Database** | MongoDB, Mongoose `9.13` (compound ESR indexes, TTL sessions, `$text` & prefix-token indexes, aggregation `$facet`) |
| **Auth & Security** | `bcrypt` `6.0`, `jsonwebtoken` `9.0`, `helmet` `9.0`, `express-rate-limit` `8.7`, double-submit CSRF |
| **Testing & Tooling** | Node.js built-in test runner (`node --test`), `oxlint` `1.97`, Grafana `k6` load benchmarks |
| **Integrations** | Pluggable `baseAdapter` contract (`synthetic_test`, `authorized_partner_feed` disabled by default, `vital_space` dry-run only) |

---

## 4. Architecture and Folder Structure

EstateDesk isolates public catalog models (`Property`), user state (`User`, `Session`, `Favorite`, `Review`, `Enquiry`), and external ingestion staging (`ImportedProperty`, `PropertySource`, `PropertyImportLog`, `PropertyHistory`, `SyncLock`) so external records cannot enter the live catalog without explicit approval.

```mermaid
flowchart LR
  ReactApp["React 19 + Vite UI"] -->|"Axios (withCredentials) + X-CSRF-Token"| ExpressAPI["Express 5 API"]
  ExpressAPI --> AuthRBAC["JWT Cookie Auth + RBAC"]
  AuthRBAC --> Domain["Core Controllers"]
  AuthRBAC --> ImportSvc["Import & Sync Engine"]
  Domain --> MongoDB[("MongoDB")]
  ImportSvc --> MongoDB
  ImportSvc -.->|"Disabled by Default"| PartnerAPI["Authorized Partner Feed"]
```

```text
EstateDesk/
├── backend/
│   ├── config/          # Environment & MongoDB connection
│   ├── controllers/     # Auth, Property, Enquiry, Favorite, Review, User, Import handlers
│   ├── imports/         # Adapters, clients, normalization, services, validators
│   ├── load-tests/      # Grafana k6 scripts & benchmark summaries
│   ├── middleware/      # Auth, CSRF, RBAC, rate-limit, cache-control, error, validation
│   ├── models/          # 11 Mongoose schemas
│   ├── routes/          # Express route modules
│   ├── scrapers/        # Extraction PoC utilities (output dataset excluded from repo)
│   ├── scripts/         # Seed & search-token migration scripts
│   ├── tests/           # 13 backend integration/unit test files
│   ├── utils/           # Helpers (ApiError, etc.)
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   └── package.json
├── frontend/
│   ├── public/          # Brand mark & fallback property image
│   ├── src/
│   │   ├── assets/      # Generated architectural imagery & brand mark
│   │   ├── components/  # Layout, shared UI kit, forms
│   │   ├── context/     # Auth, Toast, Shortlist providers
│   │   ├── pages/       # 16 pages (public, user, admin, import console)
│   │   ├── services/    # Axios API clients
│   │   └── utils/       # Formatters & helpers
│   ├── tests/           # Frontend unit tests
│   ├── .env.example
│   └── package.json
├── docs/                # ARCHITECTURE.md, SECURITY.md, TESTING.md, PROJECT_FEATURES.md, screenshots/
└── README.md
```

Additional deep-dive docs: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md), [`docs/PROJECT_FEATURES.md`](./docs/PROJECT_FEATURES.md), [`docs/SECURITY.md`](./docs/SECURITY.md), [`docs/TESTING.md`](./docs/TESTING.md).

---

## 5. Installation and Setup

### Prerequisites
- **Node.js** `20+` and **npm**
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`)
- *(Optional)* **k6** CLI for `backend/load-tests/`

### Install Dependencies
```bash
cd EstateDesk/backend
npm install

cd ../frontend
npm install
```

### Environment Configuration
```bash
cp EstateDesk/backend/.env.example EstateDesk/backend/.env
cp EstateDesk/frontend/.env.example EstateDesk/frontend/.env
```
Populate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `MONGODB_URI` in `backend/.env`.

### Database Setup & Seed
```bash
cd EstateDesk/backend
npm run seed
```
Optionally migrate search tokens for existing documents:
```bash
npm run migrate:search-tokens
```

### Startup Commands
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd EstateDesk/backend
npm run dev

# Terminal 2 — Frontend Dev Server (http://localhost:5173)
cd EstateDesk/frontend
npm run dev
```

---

## 6. Environment Variables

### Backend (`backend/.env.example`)
| Variable | Purpose | Example / Default |
| :--- | :--- | :--- |
| `PORT` | Express HTTP port | `5000` |
| `NODE_ENV` | Runtime mode | `development` |
| `MONGODB_URI` | MongoDB connection URI | `mongodb://127.0.0.1:27017/estatedesk` |
| `CLIENT_URL` | Allowed CORS & CSRF origin allowlist | `http://localhost:5173` |
| `TRUST_PROXY` | Proxy hops (`false` locally, `1` behind proxy) | `false` |
| `JWT_ACCESS_SECRET` | Secret signing 15m access JWTs | `replace_with_a_strong_random_access_secret` |
| `JWT_REFRESH_SECRET` | Distinct secret signing 7d refresh JWTs | `replace_with_a_different_strong_random_refresh_secret` |
| `ACCESS_TOKEN_EXPIRES_IN` / `REFRESH_TOKEN_EXPIRES_IN` | Cookie token lifetimes | `15m` / `7d` |
| `COOKIE_SECURE` / `COOKIE_SAME_SITE` / `CSRF_COOKIE_NAME` | Cookie & CSRF settings | `false` / `lax` / `ed_csrf` |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | General API limiter | `60000` / `120` |
| `AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX` | Auth route limiter | `900000` / `20` |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Optional initial admin seed values | *(change locally before seeding)* |
| `SEED_USER_NAME` / `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | Optional demo buyer seed values | *(change locally before seeding)* |
| `SYNC_SCHEDULER_ENABLED` / `SYNC_SCHEDULER_TICK_MS` | Opt-in sync scheduler | `false` / `60000` |
| `PARTNER_FEED_ENABLED` / `PARTNER_FEED_ALLOW_PERSISTENT` | External partner feed gate | `false` / `false` |
| `PARTNER_FEED_BASE_URL` / `PARTNER_FEED_API_KEY` | Partner endpoint & key (when authorized) | *(empty)* |
| `PARTNER_FEED_AUTH_HEADER` / `PARTNER_FEED_RATE_LIMIT_MS` / `PARTNER_FEED_TIMEOUT_MS` / `PARTNER_FEED_MAX_RETRIES` | Partner client tuning | `X-API-Key` / `500` / `8000` / `2` |
| `PARTNER_FEED_STORE_*` / `PARTNER_FEED_PUBLISH_*` | Field-level licensing flags | `true` |

### Frontend (`frontend/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000/api` |
| `VITE_CSRF_COOKIE_NAME` | Must match backend `CSRF_COOKIE_NAME` | `ed_csrf` |

---

## 7. Usage

### Frontend Routes
- Public: `/`, `/properties`, `/properties/:id`, `/compare`, `/emi-calculator`, `/login`, `/register`
- Authenticated Member: `/dashboard`, `/shortlist`, `/enquiries`, `/submit-property`
- Admin: `/admin`, `/admin/imports`, `/properties/add`, `/properties/:id/edit`

### Main API Route Groups (`/api`)
- `/health` — Public health check
- `/auth` — `GET /csrf`, `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`
- `/properties` — Listing search, stats, CRUD, approval workflow
- `/reviews` — Property ratings and moderation
- `/favorites` — Shortlist sync and management
- `/enquiries` — Client enquiries and admin status workflow
- `/users` — Admin paginated member list
- `/imports` — Source registry, logs, sync runs/locks, staged property review, and promotion

---

## 8. Testing

### Available Commands
```bash
# Backend test suite
cd EstateDesk/backend
npm test

# Frontend lint, tests, and build
cd EstateDesk/frontend
npm run lint
npm test
npm run build
```

### Prior Verified Results (Not Re-Run During Repository Packaging)
According to the existing project documentation ([`ESTATEDESK_FINAL_TESTING_REPORT.md`](./ESTATEDESK_FINAL_TESTING_REPORT.md) and [`ESTATEDESK_GITHUB_PORTFOLIO_PREPARATION_REPORT.md`](./ESTATEDESK_GITHUB_PORTFOLIO_PREPARATION_REPORT.md)):
- Backend: 64/64 tests passed across 28 suites against isolated local MongoDB.
- Frontend: `oxlint` passed with 0 warnings/errors across 79 files; 11/11 unit tests passed; Vite build succeeded.
- Responsive browser audit: 36/36 viewport-route checks passed.

*Note: Tests were not re-executed as part of creating this monorepo.*

---

## 9. Screenshots

Verified `1440×900` desktop screenshots included in [`docs/screenshots/`](./docs/screenshots/README.md):

| Homepage & Search Hero | Import Management Overview |
| :---: | :---: |
| ![EstateDesk Homepage](./docs/screenshots/01-homepage.png) | ![EstateDesk Import Management Overview](./docs/screenshots/08-import-management.png) |

| Source Registry & Authorization Controls |
| :---: |
| ![EstateDesk Source Configuration](./docs/screenshots/09-import-sources.png) |

---

## 10. Development Status and Future Improvements

- **Current Status:** Functional / Portfolio-Ready (Local Demo).
- **Known Limitations & Packaging Exclusions:**
  - `backend/scrapers/output/vitalspace_ahmedabad_poc.json` was **excluded** from this repository because it is scraped third-party property PoC data whose redistribution rights are unverified. Consequently, running the `vital_space` dry-run adapter (`backend/imports/adapters/adapterRegistry.js`) requires supplying a local PoC JSON file via `options.jsonPath` or restoring that file locally.
  - External partner feeds remain disabled by default.
  - Production deployment still requires TLS termination, persistent MongoDB backups, and shared rate-limit/cache infrastructure (e.g., Redis) if scaled horizontally.
- **Future Improvements:** Authorized partner API onboarding, remaining portfolio screenshots (`02`–`07`), automated CI workflow, and production deployment manifests.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No root `LICENSE` file has been added pending explicit owner approval (`backend/package.json` contains the default `"license": "ISC"` field).
