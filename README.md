# Kanani Reality Projects

![Visibility](https://img.shields.io/badge/visibility-private-blue)
![Projects](https://img.shields.io/badge/projects-6%20included-green)
![Primary%20Stack](https://img.shields.io/badge/stack-MERN%20%7C%20Flask%20%7C%20Tailwind%20CSS-informational)

A curated, private monorepo consolidating software development projects from my local `Desktop/projects` workspace. Each project retains its original source structure, configuration, and setup instructions, paired with standardized technical documentation, clean `.gitignore` rules, and secret-free `.env.example` templates.

> **Scope Note:** This repository reflects only the valid project folders present on disk at the time of creation. Two previously discussed projects (**Kanani Realty Website** and **FixIt**) were not present in `Desktop/projects` (or Desktop/Documents/Downloads) and are therefore not included here.

---

## Table of Contents

- [Project Directory](#project-directory)
- [Technology Stack Overview](#technology-stack-overview)
- [Key Development Areas](#key-development-areas)
- [Repository Structure](#repository-structure)
- [How to Navigate and Run Individual Projects](#how-to-navigate-and-run-individual-projects)
- [Development Status Summary](#development-status-summary)
- [Security & Exclusions](#security--exclusions)
- [Author & Licensing](#author--licensing)

---

## Project Directory

| Project | Path & Documentation | Category | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| **EstateDesk** | [`EstateDesk/README.md`](./EstateDesk/README.md) | Full-Stack Real Estate Platform | Real estate discovery, INR pricing, listing moderation, and adapter-driven property import/sync management with hardened cookie JWT auth. | Functional / Portfolio-Ready (Local Demo) |
| **StockFlow** | [`StockFlow/README.md`](./StockFlow/README.md) | Full-Stack Inventory & Billing (SMB) | Multi-tenant inventory, procurement, GST engine, and billing platform using MongoDB transactions and integer-paise arithmetic. | In Progress (Backend Complete / Partial Frontend) |
| **ContactHub** | [`ContactHub/README.md`](./ContactHub/README.md) | Full-Stack CRUD Web App | Contact management address book with category classification, favorites, live search, and summary KPIs. | Completed (Basic CRUD MVP) |
| **CareerPilot** | [`Other-Projects/CareerPilot/README.md`](./Other-Projects/CareerPilot/README.md) | Full-Stack Placement Tracker | Job application pipeline (Table + Kanban), interview scheduling, company dossiers, prep tracking, skills, tasks, and CSV analytics export. | Completed (MVP) |
| **Expense Tracker** | [`Other-Projects/Expense-Tracker/README.md`](./Other-Projects/Expense-Tracker/README.md) | Lightweight Flask Web App | Personal income and expense tracker backed by SQLite with dynamic categories, filtering, and live summary metrics. | Completed (Lightweight MVP) |
| **Inventory Management API** | [`Other-Projects/Inventory-Management-API/README.md`](./Other-Projects/Inventory-Management-API/README.md) | Backend REST API | Minimal Express 5 + Mongoose 9 product inventory CRUD API with logging and error middleware. | Prototype / Needs Fixes |

For side-by-side comparisons, architecture notes, and missing-project tracking, see [`PROJECTS_OVERVIEW.md`](./PROJECTS_OVERVIEW.md).

---

## Technology Stack Overview

| Layer | Technologies Used Across Projects |
| :--- | :--- |
| **Frontend** | React 19, Vite (6 & 8), React Router DOM 7, Tailwind CSS v4 (`@tailwindcss/vite`), Recharts (2 & 3), Axios, Lucide React, HTML5 / CSS3 / Vanilla JavaScript |
| **Backend** | Node.js (ES Modules), Express (4 & 5), Python 3, Flask 3 |
| **Databases** | MongoDB (Mongoose 8 & 9, replica-set transactions in StockFlow, compound/text indexes in EstateDesk), SQLite (`sqlite3`) |
| **Authentication & Security** | JWT (bearer & `HttpOnly` access/refresh cookies), refresh-token rotation & reuse detection, `bcrypt` / `bcryptjs`, double-submit CSRF tokens, RBAC & tenant isolation, Helmet, CORS, `express-rate-limit`, Zod request validation |
| **Testing & Tooling** | Node.js built-in test runner (`node --test`), Supertest, Playwright E2E, Grafana `k6` load-test scripts, ESLint, `oxlint`, `nodemon` |

---

## Key Development Areas

- **Frontend Engineering:** Modular React 19 SPAs with Vite, Tailwind CSS v4 design tokens, responsive layouts, drag-and-drop Kanban boards, data visualizations with Recharts, dark/light themes, and client-side state/context management.
- **Backend & REST APIs:** Structured controller–service–model architectures in Express 4/5 and Flask 3, centralized error handling, schema validation with Zod, pagination/sorting/filtering, CSV exports, and health endpoints.
- **Databases & Data Integrity:** MongoDB schema design, compound and `$text` search indexes, server-side aggregation pipelines, atomic conditional updates, MongoDB replica-set ACID transactions (`withTransaction`), integer-paise financial math, and SQLite relational tables.
- **Authentication & Security:** Password hashing, JWT access/refresh lifecycles, cookie-based sessions with CSRF protection, per-user and multi-tenant data isolation (`businessId` scoping), SSRF URL validation, and rate limiting.
- **Testing & Performance:** Automated backend integration suites (`node --test`, Supertest), frontend unit tests, Playwright E2E tests, and local `k6` load-benchmarking harnesses.
- **AI-Assisted Development:** Documented transparently where applicable (for example, [`Other-Projects/CareerPilot/PLUGIN_USAGE.md`](./Other-Projects/CareerPilot/PLUGIN_USAGE.md) logs actual tool/MCP usage during development).

---

## Repository Structure

```text
Kanani-Reality-Projects/
├── .gitignore
├── README.md
├── PROJECTS_OVERVIEW.md
│
├── EstateDesk/                          # Full-stack real estate & import management platform
│   ├── backend/                         # Express 5 + Mongoose 9 API, import engine, tests, k6 scripts
│   ├── frontend/                        # React 19 + Vite 8 + Tailwind CSS v4 SPA
│   ├── docs/                            # Architecture, security, testing docs & verified screenshots
│   └── README.md
│
├── StockFlow/                           # Multi-tenant SMB inventory, procurement & billing system
│   ├── server/                          # Express 4 + Mongoose 8 API, 15 models, GST & transaction services
│   ├── client/                          # React 19 + Vite 8 + Tailwind CSS v4 UI (+ Playwright config)
│   ├── docs/                            # Technical architecture specs (v2.1, v2.2)
│   └── README.md
│
├── ContactHub/                          # Full-stack contact manager (source folder: contact-manager)
│   ├── backend/                         # Express 5 + Mongoose 9 CRUD API
│   ├── frontend/                        # React 19 + Vite 8 + Tailwind CSS v4 UI
│   └── README.md
│
└── Other-Projects/
    ├── CareerPilot/                     # Placement & job application tracker (source: career-pilot)
    │   ├── backend/                     # Express 4 + Mongoose 8 + Zod API & integration tests
    │   ├── frontend/                    # React 19 + Vite 6 + Recharts SPA (11 pages)
    │   ├── PLUGIN_USAGE.md
    │   └── README.md
    │
    ├── Expense-Tracker/                 # Personal expense tracker (source: expense_tracker)
    │   ├── static/                      # CSS & vanilla JS client
    │   ├── templates/                   # Flask HTML dashboard template
    │   ├── app.py
    │   ├── database.py
    │   ├── requirements.txt
    │   └── README.md
    │
    └── Inventory-Management-API/        # Minimal product CRUD API (source: inventory-management)
        ├── config/
        ├── controllers/
        ├── middleware/
        ├── models/
        ├── routes/
        ├── .env.example
        ├── server.js
        └── README.md
```

---

## How to Navigate and Run Individual Projects

Each project is self-contained with its own dependency manifest (`package.json` or `requirements.txt`) and environment template (`.env.example`). There is no root `package.json`.

1. Pick a project from the [Project Directory](#project-directory).
2. Read that project's `README.md` for prerequisites, exact commands, and environment variables.
3. Install dependencies inside the project's own backend/frontend folders (or Python virtual environment for Expense Tracker).
4. Copy `.env.example` to `.env` locally and populate your own development values — **never commit `.env` files**.

---

## Development Status Summary

| Project | Backend | Frontend | Automated Tests Present | Known Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **EstateDesk** | Implemented | Implemented | Yes (`backend/tests/`, `frontend/tests/`, `load-tests/`) | External partner feeds disabled by default; Vital Space PoC dataset excluded; dry-run adapter needs local PoC JSON if invoked. |
| **StockFlow** | Implemented (15 models, 14 services) | Partial (Billing, Customers, Reports are placeholders) | Yes (`server/tests/`, `client/e2e/`) | Milestone 4/5 UI screens not built yet; requires MongoDB replica set for transaction flows. |
| **ContactHub** | Implemented (CRUD) | Implemented (CRUD) | No | No auth/validation middleware; API base URL hardcoded to `http://localhost:3000/api`. |
| **CareerPilot** | Implemented | Implemented (11 pages) | Yes (`backend/tests/api.test.js`) | Stateless JWT logout (no server blocklist); no email/push notifications or paid enrichment APIs. |
| **Expense Tracker** | Implemented (Flask) | Implemented (HTML/CSS/JS) | No | No authentication, editing UI, or migrations; single local SQLite file created at runtime. |
| **Inventory Management API** | Basic CRUD | None (API only) | No | Route registration order bug makes `/` unreachable; `timestamp: true` schema typo; `quantity` `min: 1`; no auth. |

---

## Security & Exclusions

To keep this repository safe and compliant, the following items were intentionally **excluded** from Git:

- **Dependencies & build artifacts:** `node_modules/`, `dist/`, `build/`, `__pycache__/`.
- **Secrets & environment files:** All `.env` files (`.env.example` templates are preserved with placeholders).
- **Local database files & runtime state:** `StockFlow/.mongo-rs-data/`, `expense_tracker/expenses.db`.
- **Nested Git metadata:** `StockFlow/.git/` (which referenced an external standalone remote).
- **Generated test artifacts:** `StockFlow/client/playwright-report/`, `StockFlow/client/test-results/`.
- **Third-party scraped dataset:** `EstateDesk/backend/scrapers/output/vitalspace_ahmedabad_poc.json` (excluded pending explicit redistribution authorization).

---

## Author & Licensing

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **Repository Visibility:** Private
- **License:** No repository-level open-source license has been added. All rights remain reserved by the author unless explicitly licensed later. (Individual `package.json` metadata may contain default generator strings such as `"ISC"`.)

---

*This repository is actively organized as a private engineering workspace and portfolio reference. Documentation strictly reflects verified files and configurations found in each project.*
