# Projects Overview

A technical inventory comparing all projects discovered in `C:\Users\91832\Desktop\projects` and included in **Kanani-Reality-Projects**.

---

## Included Projects Matrix

| # | Repository Folder | Original Folder | Stack | Auth / Security | Database | Tests | Status |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | [`EstateDesk/`](./EstateDesk/README.md) | `estatedesk` | React 19, Vite 8, Tailwind v4, Express 5, Mongoose 9 | `HttpOnly` JWT + refresh rotation, double-submit CSRF, RBAC, Helmet, rate limits, SSRF checks | MongoDB | `node --test` (backend + frontend), `k6` scripts | Functional / Portfolio-Ready (Local Demo) |
| 2 | [`StockFlow/`](./StockFlow/README.md) | `StockFlow` | React 19, Vite 8, Tailwind v4, Recharts 3, Express 4, Mongoose 8, Zod | JWT + cookie-parser, RBAC, `businessId` tenant isolation, Helmet | MongoDB (replica set recommended for ACID) | `node --test` (11 files), Playwright E2E | In Progress (Backend Complete / Partial Frontend) |
| 3 | [`ContactHub/`](./ContactHub/README.md) | `contact-manager` | React 19, Vite 8, Tailwind v4, Axios, Express 5, Mongoose 9 | None (open CRUD demo) | MongoDB | None | Completed (Basic CRUD MVP) |
| 4 | [`Other-Projects/CareerPilot/`](./Other-Projects/CareerPilot/README.md) | `career-pilot` | React 19, Vite 6, Tailwind v4, Recharts 2, Express 4, Mongoose 8, Zod | JWT bearer auth, `bcryptjs`, Helmet, per-user ownership checks | MongoDB | `node --test` + Supertest | Completed (MVP) |
| 5 | [`Other-Projects/Expense-Tracker/`](./Other-Projects/Expense-Tracker/README.md) | `expense_tracker` | Python 3, Flask 3, HTML5/CSS3/Vanilla JS | None (single-user local app) | SQLite (auto-created) | None | Completed (Lightweight MVP) |
| 6 | [`Other-Projects/Inventory-Management-API/`](./Other-Projects/Inventory-Management-API/README.md) | `inventory-management` | Node.js, Express 5, Mongoose 9 | None (basic REST prototype) | MongoDB | None | Prototype / Needs Fixes |

---

## Project-by-Project Highlights

### 1. EstateDesk
- **Domain:** Real estate discovery & property import management (INR ₹).
- **Notable Engineering:** Weighted `$text` + prefix-token search, guest shortlist sync, side-by-side comparison (up to 4 properties), EMI calculator, admin moderation portal, adapter-driven ingestion/normalization engine (`0–100` data quality scoring, `SyncLock`, dry-run gates).
- **Documentation & Assets:** Includes `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/PROJECT_FEATURES.md`, phase/module engineering reports, and 3 verified `1440×900` screenshots in `docs/screenshots/`.
- **Special Note:** `backend/scrapers/output/vitalspace_ahmedabad_poc.json` was **excluded** from this repository because it is scraped third-party property data.

### 2. StockFlow
- **Domain:** Multi-tenant SMB inventory, procurement & Indian GST billing.
- **Notable Engineering:** 15 Mongoose models (`Business`, `User`, `Membership`, `Product`, `Category`, `StockMovement`, `Customer`, `Supplier`, `PurchaseOrder`, `GoodsReceipt`, `SupplierPayment`, `Invoice`, `Payment`, `SalesReturn`, `Counter`), 14 services including `gst.service.js`, `billing.service.js`, `procurement.service.js`, integer-paise money utilities (`money.js`), and `withTransaction` retry helper.
- **Actual Frontend Progress:** Login, Register, Dashboard (with live `reportService` calls + fallback demo metrics), Products, Inventory, Suppliers, and Purchases pages are built. **Billing, Customers, and Reports pages are currently `PlaceholderView` screens.**
- **Special Note:** Original `.git` (linked to standalone `Mohit-Badi24/StockFlow`), `.mongo-rs-data/`, Playwright reports, and `.env` files were **excluded**. Dev secret strings inside staged `server/.env.example` were replaced with safe placeholders.

### 3. ContactHub
- **Domain:** Personal contact address book.
- **Notable Engineering:** Full CRUD over `/api/contacts`, category enum (`family`, `friends`, `work`, `other`), favorite flag, live client-side search, KPI counters, modal create/edit form, and Mongoose error handler (`CastError`, `ValidationError`).

### 4. CareerPilot
- **Domain:** Placement & job application workspace for students and freshers.
- **Notable Engineering:** 11 React pages, Table + Kanban pipeline, interview scheduling, company research dossiers, prep Q&A tracker, skills progress sliders, task reminders, Recharts analytics, CSV export, dark/light/system theme, and `Ctrl+K` command palette.
- **AI/Tool Transparency:** Includes `PLUGIN_USAGE.md` documenting exact MCP/tooling usage.

### 5. Expense Tracker
- **Domain:** Personal income/expense ledger.
- **Notable Engineering:** Zero-framework frontend with native `fetch`, Flask REST API with field/date validation, SQLite auto-initialization, dynamic categories, and type filtering.

### 6. Inventory Management API
- **Domain:** Basic product inventory backend API.
- **Notable Engineering:** Minimal Express 5 + Mongoose 9 CRUD endpoints (`GET`, `POST`, `PUT`, `PATCH`, `DELETE` on `/api/products`). Currently has documented beginner issues (middleware order blocking `/`, `timestamp: true` typo in schema, `quantity` `min: 1`).

---

## Previously Mentioned Projects Not Found

The following projects referenced in the task prompt were **not found** in `C:\Users\91832\Desktop\projects` or across Desktop, Documents, and Downloads (depth 2):

- **Kanani Realty Website** — Not present locally; omitted rather than creating a placeholder folder.
- **FixIt** — Not present locally; omitted rather than creating a placeholder folder.

If these folders exist on another drive or path, they can be inspected and added later in a follow-up commit.

---

## Consolidation Summary

- **Source Directory:** `C:\Users\91832\Desktop\projects` (preserved completely untouched; no files moved, renamed, edited, or deleted).
- **Root Repository:** `Kanani-Reality-Projects` (Private, owned by [`Mohit-Badi24`](https://github.com/Mohit-Badi24)).
- **Files Excluded:** Dependencies (`node_modules/`), builds (`dist/`), caches (`__pycache__/`), `.env` files, local databases (`expenses.db`, `.mongo-rs-data/`), nested `.git/` (`StockFlow`), generated Playwright reports, and unverified third-party scraped PoC data (`vitalspace_ahmedabad_poc.json`).
