# Screenshots & Capture Guide

This directory stores verified desktop (`1440x900`) screenshots of the EstateDesk platform captured against isolated local demonstration databases.

## Available Captures

| Screen | File | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Homepage** | [01-homepage.png](./01-homepage.png) | Included | Luxury architectural hero, INR portfolio metrics ribbon, unified search bar. |
| **Import Management Dashboard** | [08-import-management.png](./08-import-management.png) | Included | Import Stewardship overview, lifecycle KPIs, Data Quality Score Distribution. |
| **Source Registry & Compliance** | [09-import-sources.png](./09-import-sources.png) | Included | Source adapters, authorization gate (`PARTNER_FEED_ENABLED=false`), field permissions. |

## Remaining Screens Capture Plan

The screens below were verified during end-to-end browser QA (`36/36` responsive checks passing) and can be captured directly via Antigravity browser tooling into this folder when preparing additional portfolio assets:

| Target File | Route | Viewport & Preconditions |
| :--- | :--- | :--- |
| `02-property-listing.png` | `/properties` | `1440x900` — Seeded INR listings with active filter bar and sort dropdown visible. |
| `03-property-detail.png` | `/properties/:id` | `1440x900` — Listing with multi-image gallery, floor-plan tab, INR price, and EMI summary. |
| `04-comparison.png` | `/compare` | `1440x900` — Two or more INR residences loaded side by side in the comparison grid. |
| `05-shortlist.png` | `/shortlist` | `1440x900` — Saved favorites persisted to an authenticated user account. |
| `06-emi-calculator.png` | `/emi-calculator` | `1440x900` — INR home-loan breakdown showing principal, interest, and monthly EMI. |
| `07-admin-dashboard.png` | `/admin` | `1440x900` — Signed in as administrator showing KPI cards, approval status filter, and ledger table. |

### Capture Steps (Isolated Database)
1. Start MongoDB locally and seed a temporary demonstration dataset against an isolated `MONGODB_URI` (for example `mongodb://127.0.0.1:27017/estatedesk_screenshots`).
2. Start the backend (`cd backend && npm start`) and frontend (`cd frontend && npm run dev`).
3. Use Antigravity browser automation at `1440x900`, confirm `naturalWidth > 0` on all visible images, capture each route, and drop the temporary database afterward.
