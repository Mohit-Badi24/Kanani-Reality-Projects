# EstateDesk — Phase 6: Advanced Real Estate Features & INR Currency Report

## 1. Executive Summary

Phase 6 has been implemented end-to-end across MongoDB/Mongoose, Express APIs, and the React/Tailwind frontend while preserving the Phase 5 editorial visual identity, Phase 2 HttpOnly/CSRF/refresh-rotation authentication, Phase 3 search & indexing architecture, and Phase 4A/4E backend optimizations.

All 9 requested Phase 6 capabilities are live and verified:
1. Indian Rupee (`₹ INR`, `en-IN` grouping) monetary standardization across the entire platform.
2. Advanced validated search & filtering (`search`, `location`, `propertyType`, `listingType`, `minPrice`, `maxPrice`, `minBedrooms`, `minBathrooms`, `minArea`, `maxArea`, `sort`).
3. Multi-image property galleries, floor-plan diagrams, captions, and full-screen keyboard-accessible lightbox.
4. Account-backed persistent user favorites/shortlist (`/api/favorites` + `/shortlist`) with automatic reconciliation of guest browser selections on login.
5. Property enquiries and contact management (`/api/enquiries`, `/enquiries`, and Admin Enquiry triage modal).
6. Admin listing approval & moderation workflow (`Draft`, `Pending Approval`, `Approved`, `Rejected` + required rejection reason + strict public visibility enforcement).
7. Side-by-side property comparison (`/compare`, up to 4 properties).
8. Indian home-loan EMI calculator (`/emi-calculator`, including zero-interest edge handling and Principal vs Interest breakdown).
9. Verified reviews and ratings (`/api/properties/:id/reviews`, `/api/reviews`, duplicate protection, real-time averageRating recalculation, and admin moderation).

No Google Maps integration, web scraping, deployment changes, or unrelated features were introduced.

---

## 2. Database & Backend Changes

### Models Created & Updated
- [Property.js](file:///d:/practice/estatedesk/backend/models/Property.js): Added `galleryImages` (max 10 `{ url, caption }`), `floorPlanImages` (max 5 `{ url, caption }`), `amenities` (max 20 strings), `approvalStatus` (`Draft | Pending Approval | Approved | Rejected`), `rejectionReason`, `reviewedBy`, `reviewedAt`, `averageRating`, and `reviewCount`. Updated ESR compound indexes for `{ approvalStatus, availabilityStatus, listingType, propertyType, createdAt }`, `{ approvalStatus, availabilityStatus, listingType, propertyType, price }`, `{ bedrooms, bathrooms, areaSqFt }`, and `{ createdBy, createdAt }`.
- [Favorite.js](file:///d:/practice/estatedesk/backend/models/Favorite.js): Account-scoped persistent favorites with unique `{ user, property }` index and sorted `{ user, createdAt }` lookup index.
- [Enquiry.js](file:///d:/practice/estatedesk/backend/models/Enquiry.js): Property enquiry submissions (`property`, nullable `user`, `name`, `email`, `phone`, `message`, `status`: `New | Contacted | In Progress | Closed`, `adminNotes`, `updatedBy`) with indexed status/user/property queries.
- [Review.js](file:///d:/practice/estatedesk/backend/models/Review.js): User property reviews (`property`, `user`, integer `rating` 1..5, `comment`) with unique `{ property, user }` constraint preventing duplicate reviews per user/property.

### APIs, Validation, Caching & Rate Limits
- [propertyController.js](file:///d:/practice/estatedesk/backend/controllers/propertyController.js) & [propertyRoutes.js](file:///d:/practice/estatedesk/backend/routes/propertyRoutes.js):
  - Public `GET /api/properties` enforces `approvalStatus: 'Approved'` and `availabilityStatus: 'Available'`, validates `minPrice <= maxPrice`, `minArea <= maxArea`, upper bounds, `location`, `minBathrooms`, and preserves Phase 3 partial-word search (`searchTokens`) + `$text` relevance.
  - Admin management scope (`?scope=admin`) requires `admin` role, supports filtering across all approval/availability statuses, bypasses public `propertyCache`, and sets `Cache-Control: no-store`.
  - Authenticated member submissions (`POST /api/properties`) enter `Pending Approval` or `Draft`; non-admins attempting to send `Approved`/`Rejected` receive `403 Forbidden`. Owner edits to an existing listing reset non-draft status to `Pending Approval`.
  - `GET /api/properties/mine` returns the authenticated user's own listings across all approval states (including `rejectionReason`).
  - `PATCH /api/properties/:id/approval` enables admin Approve/Reject (requiring a >= 5-character reason for rejection) and calls `invalidatePropertyCaches`.
- [favoriteController.js](file:///d:/practice/estatedesk/backend/controllers/favoriteController.js) & [favoriteRoutes.js](file:///d:/practice/estatedesk/backend/routes/favoriteRoutes.js): `GET /api/favorites`, `POST /api/favorites/:propertyId` (idempotent atomic upsert), `DELETE /api/favorites/:propertyId`, and `POST /api/favorites/sync` for reconciling pre-login guest selections.
- [enquiryController.js](file:///d:/practice/estatedesk/backend/controllers/enquiryController.js) & [enquiryRoutes.js](file:///d:/practice/estatedesk/backend/routes/enquiryRoutes.js): Rate-limited `POST /api/enquiries`, user-isolated `GET /api/enquiries/mine` (without exposing `adminNotes`), admin `GET /api/enquiries` with search/status filters, `GET /api/enquiries/:id`, and `PATCH /api/enquiries/:id/status`.
- [reviewController.js](file:///d:/practice/estatedesk/backend/controllers/reviewController.js) & [reviewRoutes.js](file:///d:/practice/estatedesk/backend/routes/reviewRoutes.js): `GET /api/properties/:id/reviews`, `POST /api/properties/:id/reviews`, `PUT /api/reviews/:id` (author-only), `DELETE /api/reviews/:id` (author or admin), and admin moderation `GET /api/reviews`, recalculating `Property.averageRating` / `reviewCount` and invalidating caches.
- [rateLimitMiddleware.js](file:///d:/practice/estatedesk/backend/middleware/rateLimitMiddleware.js), [authMiddleware.js](file:///d:/practice/estatedesk/backend/middleware/authMiddleware.js), and [validators.js](file:///d:/practice/estatedesk/backend/utils/validators.js): Added `enquiryLimiter`, `reviewLimiter`, `authenticateOptional`, media URL/count validation, amenity validation, and enquiry/review payload validators.
- [migratePhase6.js](file:///d:/practice/estatedesk/backend/scripts/migratePhase6.js) & [seed.js](file:///d:/practice/estatedesk/backend/scripts/seed.js): Safely backfilled `approvalStatus: 'Approved'` and sample gallery/amenities without altering numeric property prices, and synchronized all MongoDB indexes.

---

## 3. Frontend & INR Standardization Changes

- **INR Formatting & Utilities**:
  - [formatters.js](file:///d:/practice/estatedesk/frontend/src/utils/formatters.js): Switched currency formatting globally to `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })` (`formatINR` / `formatPrice`), plus `en-IN` area and date formatting.
  - [emiCalculator.js](file:///d:/practice/estatedesk/frontend/src/utils/emiCalculator.js): Implemented reducing-balance EMI calculation handling `%` and `₹` down payments, exact `0%` interest division (`P / n`), validation bounds, and principal/interest percentages.
  - [filterParams.js](file:///d:/practice/estatedesk/frontend/src/utils/filterParams.js): Synchronized `location`, `minBathrooms`, `minArea`, and `maxArea` with URL query params alongside existing filters.
- **Services & Contexts**:
  - Added [favoriteService.js](file:///d:/practice/estatedesk/frontend/src/services/favoriteService.js), [enquiryService.js](file:///d:/practice/estatedesk/frontend/src/services/enquiryService.js), [reviewService.js](file:///d:/practice/estatedesk/frontend/src/services/reviewService.js), and expanded [propertyService.js](file:///d:/practice/estatedesk/frontend/src/services/propertyService.js).
  - Upgraded [ShortlistContext.jsx](file:///d:/practice/estatedesk/frontend/src/context/ShortlistContext.jsx) for account-backed favorites + login reconciliation, and added [CompareContext.jsx](file:///d:/practice/estatedesk/frontend/src/context/CompareContext.jsx) (max 4 properties).
- **Components & Pages**:
  - Updated [App.jsx](file:///d:/practice/estatedesk/frontend/src/App.jsx) (placing `ShortlistProvider` inside `AuthProvider`, wrapping `CompareProvider`, and adding lazy routes for `/shortlist`, `/compare`, `/emi-calculator`, `/enquiries`, `/properties/new`, and `/properties/:id/edit`).
  - Updated [Navbar.jsx](file:///d:/practice/estatedesk/frontend/src/components/Navbar.jsx), [Footer.jsx](file:///d:/practice/estatedesk/frontend/src/components/Footer.jsx), [StatusBadge.jsx](file:///d:/practice/estatedesk/frontend/src/components/StatusBadge.jsx), [PropertyCard.jsx](file:///d:/practice/estatedesk/frontend/src/components/PropertyCard.jsx), and [PropertyForm.jsx](file:///d:/practice/estatedesk/frontend/src/components/PropertyForm.jsx).
  - Created [PropertyEnquiryForm.jsx](file:///d:/practice/estatedesk/frontend/src/components/PropertyEnquiryForm.jsx) and [PropertyReviewsSection.jsx](file:///d:/practice/estatedesk/frontend/src/components/PropertyReviewsSection.jsx).
  - Updated [PropertiesPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/PropertiesPage.jsx), [PropertyDetailsPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/PropertyDetailsPage.jsx), [UserDashboardPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/UserDashboardPage.jsx), [EditPropertyPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/EditPropertyPage.jsx), and [AdminDashboardPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/AdminDashboardPage.jsx).
  - Created [ShortlistPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/ShortlistPage.jsx), [ComparePage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/ComparePage.jsx), [EmiCalculatorPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/EmiCalculatorPage.jsx), [EnquiriesPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/EnquiriesPage.jsx), and [SubmitPropertyPage.jsx](file:///d:/practice/estatedesk/frontend/src/pages/SubmitPropertyPage.jsx).

---

## 4. Verification Results

### Automated Checks (Post-Final Edit)
- **Backend Migration (`node scripts/migratePhase6.js`)**: `8` approvalStatus backfills, `8` media/amenity enrichments, all collection indexes synchronized.
- **Backend Test Suite (`cd backend && npm test`)**: **26/26 tests passed** across 19 sub-suites (`phase3Fixes.test.mjs`, `phase4a.test.mjs`, `phase4eAuth.test.mjs`, `phase6.test.mjs`), **0 failures**.
  - Note on [phase3Fixes.test.mjs](file:///d:/practice/estatedesk/backend/tests/phase3Fixes.test.mjs): Updated `Sanct` -> `Courty` (Available listing) and public `countDocuments` query filter to `{ approvalStatus: 'Approved', availabilityStatus: 'Available' }` to align with Phase 6 Requirement 7 public visibility enforcement.
- **Frontend Unit Tests (`cd frontend && npm test`)**: **10/10 tests passed** (`phase4b.test.mjs`, `phase6Frontend.test.mjs`), **0 failures**.
- **Frontend Linter (`cd frontend && npm run lint`)**: **`oxlint` passed with 0 warnings and 0 errors** across 65 files.
- **Frontend Production Build (`cd frontend && npm run build`)**: Built cleanly via Vite (`dist/` emitted in `1.10s`).

### Live Full-Stack Browser Verification
Verified against live `http://localhost:5173` and `http://localhost:5000` prior to the final `Navbar.jsx` `lg`-breakpoint responsive tweak:
- **0 JavaScript console errors** and **0 unexpected failed network requests** across `/`, `/properties`, `/compare`, `/emi-calculator`, `/login`, `/shortlist`, `/properties/:id`, `/enquiries`, `/dashboard`, `/properties/new`, and `/admin`.
- Verified live INR rendering (`₹`), multi-image Lightbox controls, Compare side-by-side table, `0%` & `8.5%` EMI computation, guest-to-account shortlist sync across page reload, enquiry creation & admin status triage (`New -> Contacted`), review creation/average calculation/admin removal, and zero horizontal overflow on desktop (`1440x900`) and mobile (`390x844`).
- Addressed the verifier's tablet-width (`~847px`) navigation wrapping observation by raising the expanded nav bar breakpoint in `Navbar.jsx` from `md` to `lg` with `whitespace-nowrap`.

---

## 5. Limitations & Notes

- **URL-Based Media Storage**: Gallery and floor-plan images use validated external `http://`/`https://` URLs matching the existing architecture rather than cloud object storage uploads.
- **Advisory Enquiries**: Enquiries are persisted in MongoDB and managed in-app; no outbound email or SMS integration is configured.
- **EMI Figures**: Calculator values are indicative reducing-balance estimates, not formal bank loan quotes.
