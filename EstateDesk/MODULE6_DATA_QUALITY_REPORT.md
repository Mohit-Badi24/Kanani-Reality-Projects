# EstateDesk — Module 6: Advanced Property Extraction Reliability, Data Quality & Normalization Report

**Completion Date:** 2026-12-22  
**Status:** Implemented, benchmarked, and verified across backend & frontend suites (`estatedesk_module6_dq` isolated DB; Vital Space remains strictly dry-run only).

---

## 1. Existing Problems Discovered During Audit

1. **Fragmented Text Normalization in `importPayloadValidator.js`**: General batch/sync imports required pre-parsed numeric INR prices (`pricing.numericPriceInr`) rather than parsing string inputs like `"₹85 Lakh"`, `"1.25 Crore"`, `"Rs. 75,00,000"`, `"Rent: ₹25,000/month"`, or `"Negotiable"`. Area conversions only lived inside `vitalSpace.normalizer.js` and covered only `sq ft`, `sq yd`, and `sq m` (missing `Acres`, `Hectares`, and area-category conflict detection).
2. **Naive `completenessScore` & Missing Diagnostic Separation**: `completenessScore` used a uniform 8-field presence count without explicit category weights, failed to separate **missing optional fields** from **invalid** or **conflicting** measurements (`carpetArea > builtUpArea`), and tracked zero field-level extraction provenance or confidence levels.
3. **Weak Location & Specification Standardization**: Missing `country`, `state`, `subLocality`, `postalCode`, `latitude`/`longitude`, `plotArea`, `floorNumber`, `totalFloors`, `facing`, `ageOfProperty`, `propertyCategory`, and `transactionType`. Unknown `propertyType` defaulted silently to `'Apartment'`.
4. **Media Verification Clarity & Deduplication**: Media references lacked `videoUrls`, structured `mediaMetadata`, duplicate-URL reporting, and explicit `verificationStatus: 'unverified_reference'` labels in the Admin UI.
5. **Cross-Source Duplicate Guard**: `detectCrossSourceMatches` matched only on `city + locality + bhk + >=2 title tokens` without verifying price or area tolerance bands.

---

## 2. Architecture Improvements

Created a modular, dependency-free normalization and quality engine inside `backend/imports/normalization/`, invoked centrally by `importPayloadValidator.js` for **all** batch and adapter-based ingestion pipelines:

- `backend/imports/normalization/priceNormalizer.js`
- `backend/imports/normalization/areaNormalizer.js`
- `backend/imports/normalization/locationNormalizer.js`
- `backend/imports/normalization/specificationNormalizer.js`
- `backend/imports/normalization/mediaValidator.js`
- `backend/imports/normalization/dataQualityService.js`

Refactored [vitalSpace.normalizer.js](file:///d:/practice/estatedesk/backend/scrapers/sources/vitalSpace/vitalSpace.normalizer.js) to delegate directly to `parseIndianCurrencyToken`, `normalizePropertyPricing`, and `normalizePropertyAreas`, removing duplicated currency and unit conversion code while preserving PoC scraper compatibility.

Extended [ImportedProperty.js](file:///d:/practice/estatedesk/backend/models/ImportedProperty.js), [propertyImportService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyImportService.js), [propertySyncService.js](file:///d:/practice/estatedesk/backend/imports/services/propertySyncService.js), and [propertyHistoryService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyHistoryService.js) cleanly without altering existing routes, auth, CSRF, or Vital Space dry-run protections.

---

## 3. Normalization Features & Verification Results

### Indian Price & Currency Normalization (`priceNormalizer.js`)
- Supported & verified formats: `"₹85 Lakh"` (`8,500,000`), `"₹1.25 Crore"` (`12,500,000`), `"Rs. 75,00,000"` (`7,500,000`), `"85 Lac Negotiable"` (`8,500,000`, `negotiable: true`), `"1.2 Cr"` (`12,000,000`), `"Price on Request"` / `"Call for Price"` (`priceOnRequest: true`, `numericPriceInr: null`), and `"Rent: ₹25,000/month"` (`transactionKind: 'rent'`, `rentAmountInr: 25,000`) plus security deposit extraction and calculated `pricePerSqFt` (for sale listings with valid normalized area).
- Strictly rejects negative/zero values, malformed mixed-unit expressions, and avoids inferring `0` when missing (`numericPriceInr: null`, `confidence: 'unknown'`).
- *Defect Caught & Fixed During Testing:* Suffix regex `/\/\s*(?:mo|month...)/` partially matched `/month` as `/mo`, leaving `"nth"`. Fixed by ordering longer alternatives (`month|mo|year|yr`) with trailing `\b`.

### Area & Measurement Normalization (`areaNormalizer.js`)
- Verified accurate conversion factors and integer rounding:
  - `sq ft`: native (`1x`)
  - `sq yd`: `9x` (`200 sq yd` -> `1,800 sq ft`)
  - `sq m`: `10.7639104x` (`100 sq m` -> `1,076 sq ft`)
  - `acre`: `43,560x` (`0.5 acre` -> `21,780 sq ft`)
  - `hectare`: `107,639.104x` (`1 hectare` -> `107,639 sq ft`)
- Retains distinct `carpetArea`, `builtUpArea`, `superBuiltUpArea`, and `plotArea` without conflating categories, records `conversionNote` provenance, and flags conflicts (`carpetArea > builtUpArea`, `builtUpArea > superBuiltUpArea`, `min > max`).

### Location Standardization (`locationNormalizer.js`)
- Trims/collapses whitespace, preserves original raw inputs, normalizes states (`GJ` -> `Gujarat`) and cities (`Amdavad` -> `Ahmedabad`), and applies **city-scoped** locality aliases (`SBR` -> `Sindhu Bhavan Road`, `S.G. Highway` -> `SG Highway`, `Science City Road` -> `Science City` under `Ahmedabad`).
- Enforces strict city scoping (`SBR` in Pune stays `SBR` — never merged across distinct cities), validates 6-digit Indian PIN codes and lat/lng bounds without inventing missing addresses or calling external geocoders.

### Property Specifications & Media Validation
- `specificationNormalizer.js`: Extracts explicit `"2 BHK"`, `"Two Bedroom"`, `"3 Bed"` tokens while ignoring unrelated numerals (`"Plot in Sector 4 Ready 2026"` -> `bhk: null`), classifies Residential/Commercial/Land categories preserving unknown `propertyType` rather than guessing, and flags `floorNumber > totalFloors` conflicts.
- `mediaValidator.js`: Strips tracking params (`utm_*`, `fbclid`, etc.), rejects unsafe schemes (`javascript:`, `data:`) and private SSRF hosts (`127.0.0.1`), deduplicates gallery URLs, validates floor-plan & video URLs, and tags external URLs explicitly as `verificationStatus: 'unverified_reference'`.

---

## 4. Deterministic Data Quality Scoring & Field Provenance

### Explicit 100-Point Scoring Formula (`dataQualityService.js`)
- **Title & Description (`15` pts)**: Title completeness (`10`) + Description (`5`)
- **Location (`15` pts)**: City (`5`) + Locality (`6`) + Address or Postal Code (`4`)
- **Pricing INR (`20` pts)**: Valid unambiguous numeric INR (`20`, or `16` with minor warnings; range `15`; Price on Request `12`; invalid/missing `0`)
- **Specifications (`20` pts)**: Classified Type (`5`) + BHK fit (`5`, waived gracefully for Land/Commercial categories so optional fields don't fail cleanly) + Area (`6`) + Rich specs (`bathrooms`, `furnishing`, `possession`, `amenities` up to `4`)
- **Media References (`10` pts)**: Valid main image URL (`6`) + Gallery/Floor-Plan breadth (`4`)
- **Provenance & Validity (`20` pts)**: Valid Source URL (`6`) + Source Listing ID (`4`) + Validity health (`10` minus explicit deductions for `invalidFields` & `conflictingFields`)

- Separates `missingFields`, `invalidFields`, and `conflictingFields`, outputs deterministic `score`, routes records cleanly (`ready_for_admin_review`, `incomplete_review`, `needs_verification`), and never auto-approves or auto-publishes.
- Stores concise `fieldProvenance` records (`title`, `pricing.numericPriceInr`, `location`, `specifications.area`, `specifications.bhk_and_type`, `media`) capturing `originalValue`, `normalizedValue`, `sourceSlug`, `extractionMethod`, `extractedAt`, deterministic `confidence` (`high | medium | low | unknown`), and `validationStatus`.

---

## 5. Duplicate Detection & Adapter Architecture Verification

- Verified in [module6DataQuality.test.mjs](file:///d:/practice/estatedesk/backend/tests/module6DataQuality.test.mjs) that a non-standard custom partner adapter (`Partner Atlas Feed`) seamlessly maps foreign field names (`externalId`, `headline`, `askText`, `cityRaw`, `bedLabel`, `areaVal`, `areaUnitRaw`) into the shared normalized contract via `syncSource()`.
- Updated `detectCrossSourceMatches` in [propertyDeduplicationService.js](file:///d:/practice/estatedesk/backend/imports/services/propertyDeduplicationService.js) to check normalized city + locality + BHK + title/project tokens + price/area tolerance (`<=25%`). Confirmed true cross-source matches generate warnings (`partner_atlas_feed:id:atl-501`) while unrelated same-price/same-city listings produce `0` false-positive flags, and cross-source records are **never** merged automatically.

---

## 6. Admin Import Dashboard Changes

Extended [ImportedPropertyDetails.jsx](file:///d:/practice/estatedesk/frontend/src/components/admin/imports/ImportedPropertyDetails.jsx) and [StatusBadge.jsx](file:///d:/practice/estatedesk/frontend/src/components/StatusBadge.jsx) within the existing EstateDesk luxury palette:
- Displays `Data Quality: XX/100`, routing readiness badge, and explicit `Unverified Media Ref` badge.
- Displays the 6-pillar **Data Quality Breakdown**, separated **Missing Fields** vs. **Invalid / Conflicting Fields** diagnostics, **Field-Level Provenance & Confidence (Original vs. Normalized)** list, and **Normalization Details** (INR price text conversion, area unit conversion, and location aliases applied).

---

## 7. Verification & Performance Measurements

- **Backend Automated Tests (`npm test`)**: **54 / 54 tests passed across 25 suites, 0 failures.**
  - New suite: `tests/module6DataQuality.test.mjs` (7/7 passed against isolated DB `estatedesk_module6_dq`).
  - Existing suites: Module 2, Module 3, Module 4, Module 5 (`estatedesk_module5_e2e`), Vital Space PoC, Phase 3, 4A, 4E, and 6 — all passed.
- **Normalization & Quality Scoring Benchmark (`tests/module6DataQuality.test.mjs`)**:
  - **1,000 synthetic payloads** normalized, scored, and annotated with field provenance in **104.72 ms** (`heap delta: -1.92 MB` post-GC).
- **Frontend Verification (`cd d:\practice\estatedesk\frontend`)**:
  - `npm run lint` (`oxlint`): **0 warnings, 0 errors** across 78 files.
  - `npm test`: **11 / 11 tests passed** across 9 suites.
  - `npm run build` (`vite build`): **Built cleanly in 1.29s** (`ImportManagementPage` chunk `101.37 kB` / gzip `20.50 kB`).

---

## 8. Source Restrictions & Known Limitations

1. **Existing Source Restrictions Intact**: Vital Space remains permanently blocked from persistent importing (`allowPersistentImport: false`, dry-run only) and background scheduling (`403`). No new live external scrapers or arbitrary scraper URL inputs exist.
2. **Future Media Reachability**: Media validation intentionally verifies syntax, SSRF safety, scheme allowlists, and duplicate removal without issuing remote HTTP `HEAD`/`GET` image probes (`verificationStatus: 'unverified_reference'`). Optional future opt-in asynchronous media probing could upgrade verified statuses when source terms permit.
3. **Unstructured Locality Extraction**: City/state/locality aliases currently rely on deterministic scoped dictionaries (`locationNormalizer.js`), prioritizing safety against false locality merges over broad fuzzy string clustering.
