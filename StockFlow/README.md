# StockFlow — Multi-Tenant SMB Inventory, Procurement & Billing System

**StockFlow** is a full-stack inventory, procurement, and billing platform designed for small and medium-sized businesses (SMBs) operating in India. It combines a comprehensive Express 4 + MongoDB/Mongoose 8 backend (supporting multi-tenant isolation, RBAC, Indian GST calculation, integer-paise arithmetic, and ACID transactions) with a React 19 + Vite 8 + Tailwind CSS v4 frontend.

---

## 1. Project Overview

- **Project Name:** StockFlow
- **What It Does:** Manages product catalogs, categories, stock movements, suppliers, purchase orders, goods receipts, supplier payments, customers, GST invoices, customer payments/refunds, sales returns, and business reports under tenant-isolated business accounts.
- **Problem It Solves:** Eliminates floating-point rounding errors, overselling/over-receiving race conditions, and cross-tenant data leaks in small-business stock and billing workflows.
- **Intended Users:** SMB store owners, managers, inventory staff, and billing operators managing single-store operations with Indian GST compliance needs.

---

## 2. Features

### Implemented Backend Features (`server/src/`)
- **Authentication, RBAC & Tenant Isolation:** JWT access/refresh tokens, cookie-parser support, `Membership`-verified `businessId` scoping, role middleware (`auth.middleware.js`, `role.middleware.js`, `tenant.middleware.js`), CSRF middleware, Helmet, CORS, and Zod request validation.
- **Catalog & Inventory Ledger:** Categories, products, stock movements (`StockMovement`), and atomic conditional stock updates (`inventory.service.js`).
- **Procurement & Vendor Management:** Suppliers, staged `PurchaseOrder` → `GoodsReceipt` inward stock deliveries, and `SupplierPayment` ledger tracking.
- **Billing, GST & Returns:** Contextual Indian GST engine (`gst.service.js`), `Invoice` generation with FY-based sequence counter (`Counter`, `sequence.service.js`), customer `Payment` & refund handling, and `SalesReturn` credit notes.
- **Financial & Transaction Safety:** Fixed-precision integer-paise helpers (`money.js`), MongoDB `withTransaction` retry wrapper (`transaction.js`).
- **Customers & Reporting APIs:** Customer CRUD routes (`/api/customers`) and reporting/analytics endpoints (`/api/reports`).
- **Health & Non-Production RBAC Test Endpoints:** `/api/health` and `/api/test` (mounted only when `NODE_ENV !== 'production'`).

### Implemented Frontend Features (`client/src/`)
- **Authentication Views:** `LoginPage.jsx` and `RegisterPage.jsx` wired to `AuthContext` and `ProtectedRoute`.
- **Dashboard (`DashboardView.jsx`):** KPI summary cards, Recharts weekly sales area chart, and low-stock alert handling (loads from `reportService` with fallback sample data in `dashboardData.js`).
- **Fully Built Operations Pages:** `ProductsPage.jsx`, `InventoryPage.jsx`, `SuppliersPage.jsx`, and `PurchasesPage.jsx`.

### Planned / Incomplete Frontend Features (Placeholders)
The following frontend pages currently render `PlaceholderView` screens awaiting Milestone 4 / Milestone 5 UI implementation:
- `BillingPage.jsx` (POS checkout, GST invoice print, split payments, credit notes)
- `CustomersPage.jsx` (Customer directory, GSTIN profiles, receivables ledger)
- `ReportsPage.jsx` (GSTR-1 summaries, margin/COGS analysis, SKU velocity charts)

*(Post-MVP roadmap documented in `docs/architecture-v2.2.md`: multi-store transfers, batch/expiry tracking, GSP e-invoicing/e-way bill integration, customer loyalty, and bank reconciliation.)*

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.3`, Vite `8.3`, React Router DOM `7.18`, Tailwind CSS `4.3` (`@tailwindcss/vite`), Recharts `3.11`, Axios `1.21`, Lucide React `1.75` |
| **Backend** | Node.js (ES Modules), Express `4.21`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `morgan`, `zod`, `dotenv` |
| **Database** | MongoDB with Mongoose `8.9` (MongoDB replica set recommended for ACID `withTransaction` flows) |
| **Testing & Tooling** | Node.js built-in test runner (`node --test`), Playwright `@playwright/test` `1.65`, ESLint `10` |

---

## 4. Architecture and Folder Structure

StockFlow follows a layered **routes → middleware → controllers → services → models** architecture on the backend, with explicit `{ businessId }` tenant scoping in the service layer, and lazy-loaded feature routes on the React frontend.

```text
StockFlow/
├── client/
│   ├── e2e/                     # Playwright E2E spec (procurementWorkflow.spec.js)
│   ├── public/                  # Static SVG assets
│   ├── src/
│   │   ├── components/          # Layout (Navbar, Sidebar) & PlaceholderView
│   │   ├── context/             # AuthContext
│   │   ├── features/dashboard/  # DashboardView & fallback dashboardData.js
│   │   ├── layouts/             # AppLayout
│   │   ├── pages/               # Login, Register, Dashboard, Products, Inventory, Suppliers, Purchases + 3 placeholders
│   │   ├── routes/              # AppRoutes, ProtectedRoute, RoleGuard
│   │   ├── services/            # Axios API client & domain service modules
│   │   └── utils/               # INR/number formatters
│   ├── .env.example
│   ├── playwright.config.js
│   └── package.json
├── docs/
│   ├── architecture-v2.1.md
│   └── architecture-v2.2.md
└── server/
    ├── src/
    │   ├── config/              # db.js, env.js (Zod validation), permissions.js
    │   ├── constants/           # roles.js
    │   ├── controllers/         # 14 HTTP controllers
    │   ├── middleware/          # auth, csrf, error, role, tenant, validate
    │   ├── models/              # 15 Mongoose models
    │   ├── routes/              # 15 route modules + index.js
    │   ├── scripts/             # seedE2E.js, verifyDbState.js
    │   ├── services/            # 14 business-logic & transaction services
    │   ├── utils/               # ApiError, ApiResponse, money, transaction, token, regex, logger
    │   ├── validators/          # 12 Zod validator modules
    │   ├── app.js
    │   └── server.js
    ├── tests/                   # 11 Node test suites
    ├── .env.example
    └── package.json
```

---

## 5. Installation and Setup

### Prerequisites
- **Node.js** `20+` and **npm**
- **MongoDB** (`6.0+` replica set `rs0` recommended for ACID transaction routes/tests)

### Install Dependencies
```bash
cd StockFlow/server
npm install

cd ../client
npm install
```

### Environment Configuration
```bash
cp StockFlow/server/.env.example StockFlow/server/.env
cp StockFlow/client/.env.example StockFlow/client/.env
```
Fill in strong secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`) and your MongoDB URI in `server/.env`. Note that `server/src/config/env.js` validates secret strength (`>= 32` chars and forbids dev defaults) when `NODE_ENV=production`.

### Optional E2E Seed Script
`server/src/scripts/seedE2E.js` exists for seeding E2E test data against a local database.

### Startup Commands
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd StockFlow/server
npm run dev

# Terminal 2 — Frontend Dev Server (http://localhost:5173)
cd StockFlow/client
npm run dev
```

---

## 6. Environment Variables

### Server (`server/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `PORT` | Express HTTP port | `5000` |
| `NODE_ENV` | Runtime mode (`development` / `production` / `test`) | `development` |
| `MONGODB_URI` | MongoDB URI (replica set recommended) | `mongodb://localhost:27017/stockflow?replicaSet=rs0` |
| `MONGODB_DB_NAME` | Target database name | `stockflow` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `JWT_ACCESS_SECRET` | Access token secret (`>=16` chars dev, `>=32` prod) | `replace_with_a_strong_random_access_secret` |
| `JWT_ACCESS_EXPIRES_IN` | Access token expiry | `15m` |
| `JWT_REFRESH_SECRET` | Refresh token secret (`>=16` chars dev, `>=32` prod) | `replace_with_a_different_strong_random_refresh_secret` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token expiry | `7d` |
| `COOKIE_SECRET` | Cookie signing secret (required in production) | `replace_with_a_strong_random_cookie_secret` |

### Client (`client/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000/api` |

*Note: Dev-placeholder secret strings in the original `server/.env.example` were replaced with generic placeholders during repository staging.*

---

## 7. Usage

### Frontend Routes
- Public: `/login`, `/register`
- Protected: `/` (Dashboard), `/products`, `/inventory`, `/purchases`, `/suppliers`, `/billing` *(placeholder)*, `/customers` *(placeholder)*, `/reports` *(placeholder)*

### Backend API Route Groups (`/api`)
`/health`, `/auth`, `/categories`, `/products`, `/inventory`, `/suppliers`, `/purchases`, `/goods-receipts`, `/supplier-payments`, `/invoices`, `/payments`, `/returns`, `/customers`, `/reports`, and `/test` (non-production only).

---

## 8. Testing

### Available Test Commands
```bash
# Backend unit & integration suites
cd StockFlow/server
npm test

# Frontend lint & build
cd StockFlow/client
npm run lint
npm run build

# Playwright E2E (requires running app + seeded DB)
cd StockFlow/client
npx playwright test
```

Backend test suites under `server/tests/`:
- `authAndRbac.test.js`, `batch1Remediation.test.js`, `batch2Remediation.test.js`, `billingPaymentReturn.test.js`, `concurrencyAndIsolation.test.js`, `customerAndReports.test.js`, `httpIntegration.test.js`, `phase1Remediation.test.js`, `phases234.test.js`, `replicaSetIntegration.test.js`, `securityHardening.test.js`.

*Note: Test suites were not executed during repository packaging, so no pass/fail counts are claimed here.*

---

## 9. Screenshots

No verified application screenshots are currently included in this repository. (`client/src/assets/hero.png`, `react.svg`, and `vite.svg` are default Vite starter template assets, not StockFlow UI captures.)

---

## 10. Development Status and Future Improvements

- **Current Status:** In Progress — Backend API, models, services, and test suites are built across 14 domain modules; Frontend covers auth, dashboard, products, inventory, suppliers, and purchases, while Billing, Customers, and Reports remain placeholders.
- **Known Limitations:**
  - `BillingPage`, `CustomersPage`, and `ReportsPage` are not yet implemented in React.
  - `DashboardView.jsx` includes static fallback sample data (`dashboardData.js`) when live metrics are unavailable.
  - Requires a local MongoDB replica set (`rs0`) for full transactional tests/workflows.
  - Packaging exclusions: `.mongo-rs-data/`, nested `.git/` (previously pointing to standalone `Mohit-Badi24/StockFlow`), `playwright-report/`, and `test-results/` were intentionally excluded.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No license file has been added pending explicit owner approval.
