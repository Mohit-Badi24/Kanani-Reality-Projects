# Vital Space Extraction Proof-of-Concept Report (Ahmedabad, Max 25 Properties)

- **Generated At**: 2026-12-21T12:36:43.716Z
- **Source Website**: https://vitalspace.in
- **Target Listing Directory**: https://vitalspace.in/property/ahmedabad
- **Extraction Cap**: 25 unique records (Request delay: 700ms)
- **Database Writes**: None (isolated PoC output only)

## 1. Access, Policy & Legal Feasibility Findings

- **robots.txt (https://vitalspace.in/robots.txt)**: HTTP 200, `Allow: /` present. Paths explicitly disallowed: `/api/`, `/private/`, `/dashboard/`. This PoC strictly only fetches public HTML listing/detail routes and blocks disallowed paths in code.
- **Terms & Conditions (Clause 13.1 — Intellectual Property Rights)**: *"All content, including but not limited to text, design, layout, graphics, logos, software, and other materials on the platform, are the exclusive property of Vitalspace.in (Vitalspace Management Pvt. Ltd.)... Unauthorized use, reproduction, or distribution of such content is strictly prohibited."* Images are therefore **referenced by URL only** (never downloaded or copied), personal owner names/contacts are omitted, and no records are published into EstateDesk production collections without explicit authorization.
- **Rendering & Anti-Bot Posture**: Server-rendered Next.js App Router HTML (`ApartmentComplex` + `WebPage` Schema.org JSON-LD paired with deterministic server-rendered HTML overview blocks). No CAPTCHA, login gate, or bot-challenge block observed on public routes.

## 2. Listing Page & Detail Fetch Summary

| Metric | Count |
|---|---:|
| Listing pages requested | 5 |
| Listing pages succeeded | 5 |
| Listing pages failed | 0 |
| Unique listing cards discovered | 25 |
| Duplicate cards skipped in discovery | 0 |
| Detail pages attempted | 25 |
| Detail pages parsed successfully | 23 |
| Detail pages failed | 2 |
| Final unique normalized records | 23 |
| Post-normalization duplicates detected | 0 |
| Records mappable to current EstateDesk schema | 23 / 23 |

### Listing Page Request Log

| Page | URL | Status | Cards Found | Error |
|---:|---|---|---:|---|
| 1 | https://vitalspace.in/property/ahmedabad | HTTP 200 | 6 | — |
| 2 | https://vitalspace.in/property/ahmedabad-page-2 | HTTP 200 | 6 | — |
| 3 | https://vitalspace.in/property/ahmedabad-page-3 | HTTP 200 | 6 | — |
| 4 | https://vitalspace.in/property/ahmedabad-page-4 | HTTP 200 | 6 | — |
| 5 | https://vitalspace.in/property/ahmedabad-page-5 | HTTP 200 | 6 | — |

## 3. Field Completeness Report

| Field | Populated | Total | Completeness |
|---|---:|---:|---:|
| `title` | 23 | 23 | 100% |
| `description` | 23 | 23 | 100% |
| `listingType` | 23 | 23 | 100% |
| `propertyType` | 23 | 23 | 100% |
| `city` | 23 | 23 | 100% |
| `locality` | 23 | 23 | 100% |
| `projectOrSocietyName` | 23 | 23 | 100% |
| `address` | 23 | 23 | 100% |
| `pincode` | 23 | 23 | 100% |
| `bhk` | 23 | 23 | 100% |
| `bathrooms` | 23 | 23 | 100% |
| `balconies` | 23 | 23 | 100% |
| `areaValue` | 23 | 23 | 100% |
| `furnishingStatus` | 23 | 23 | 100% |
| `possessionOrAvailability` | 23 | 23 | 100% |
| `amenities` | 23 | 23 | 100% |
| `originalDisplayPrice` | 23 | 23 | 100% |
| `numericPriceInr` | 23 | 23 | 100% |
| `maintenanceCharges` | 23 | 23 | 100% |
| `mainImageUrl` | 23 | 23 | 100% |
| `galleryImageUrls` | 23 | 23 | 100% |
| `floorPlanImageUrls` | 0 | 23 | 0% |

## 4. Duplicate Detection Report

- **Discovery-level duplicate URLs/IDs skipped**: 0
- **Post-parse duplicate records removed**: 0

## 5. Records with Missing, Partial, or Suspicious Fields

| Source ID | Title | Completeness | Validation Status | Warnings / Anomalies |
|---|---|---:|---|---|
| `4bzp0av51y` | B Ethics | 95% | partial_or_flagged | Placeholder maintenance charge detected (₹1/ Monthly) |

## 6. Sample Extracted Records (Sanitized)

### Milan Apartment (`mjw5gbojfo`)
- **Source URL**: https://vitalspace.in/property/2-bhk-flat-for-sale-in-milan-apartment-ramdev-nagar-ahmedabad-pid-mjw5gbojfo
- **Price**: ₹70.00 Lac -> `₹7000000` (Maintenance: ₹15,000/ Yearly)
- **Location**: Ramdev Nagar, Ahmedabad (380015)
- **Specs**: 2 BHK, 2 Baths, 1 Balconies, 133 Sq-yrd (1197 sq ft normalized), Fully Furnished
- **Media URLs**: 9 gallery URL(s), 0 floor plan URL(s)
- **Validation**: valid (95% completeness)

### Sai simran residency (`egyth5s0tp`)
- **Source URL**: https://vitalspace.in/property/3-bhk-flat-for-sale-in-sai-simran-residency-chandkheda-ahmedabad-pid-egyth5s0tp
- **Price**: ₹1.11 Cr -> `₹11100000` (Maintenance: ₹2,000/ Monthly)
- **Location**: Chandkheda, Ahmedabad (382424)
- **Specs**: 3 BHK, 3 Baths, 1 Balconies, 1988 Sq-ft (1988 sq ft normalized), Fully Furnished
- **Media URLs**: 10 gallery URL(s), 0 floor plan URL(s)
- **Validation**: valid (95% completeness)

### Westside Heights (`u1da9x5slc`)
- **Source URL**: https://vitalspace.in/property/3-bhk-flat-for-sale-in-westside-heights-science-city-ahmedabad-pid-u1da9x5slc
- **Price**: ₹1.00 Cr -> `₹10000000` (Maintenance: ₹1,800/ Monthly)
- **Location**: Science City, Ahmedabad (380061)
- **Specs**: 3 BHK, 3 Baths, 1 Balconies, 1764 Sq-ft (1764 sq ft normalized), Semi Furnished
- **Media URLs**: 6 gallery URL(s), 0 floor plan URL(s)
- **Validation**: valid (95% completeness)

## 7. Source URLs for Manual Verification

1. [Milan Apartment](https://vitalspace.in/property/2-bhk-flat-for-sale-in-milan-apartment-ramdev-nagar-ahmedabad-pid-mjw5gbojfo) — ₹70.00 Lac (95%)
2. [Sai simran residency](https://vitalspace.in/property/3-bhk-flat-for-sale-in-sai-simran-residency-chandkheda-ahmedabad-pid-egyth5s0tp) — ₹1.11 Cr (95%)
3. [Westside Heights](https://vitalspace.in/property/3-bhk-flat-for-sale-in-westside-heights-science-city-ahmedabad-pid-u1da9x5slc) — ₹1.00 Cr (95%)
4. [Sankalp Grace 3](https://vitalspace.in/property/4-bhk-penthouse-for-sale-in-sankalp-grace-3-thaltej-ahmedabad-pid-bfnq3k7apg) — ₹6.00 Cr (95%)
5. [Avadh Enclave](https://vitalspace.in/property/2-bhk-flat-for-sale-in-avadh-enclave-thaltej-ahmedabad-pid-gszjyn99tu) — ₹75.00 Lac (95%)
6. [Kaveri Soham Vistara](https://vitalspace.in/property/3-bhk-flat-for-sale-in-kaveri-soham-vistara-shilaj-ahmedabad-pid-xeedlokes7) — ₹1.01 Cr (95%)
7. [Tatsat Life](https://vitalspace.in/property/3-bhk-flat-for-sale-in-tatsat-life-vaishnodevi-ahmedabad-pid-ti7tkzjyjr) — ₹80.00 Lac (95%)
8. [Ananta Elite](https://vitalspace.in/property/3-bhk-flat-for-sale-in-ananta-elite-ambawadi-ahmedabad-pid-nf7q5badlz) — ₹1.65 Cr (95%)
9. [AARADHYA HOMES](https://vitalspace.in/property/2-bhk-flat-for-sale-in-aaradhya-homes-chandkheda-ahmedabad-pid-xqkriwt8uz) — ₹56.00 Lac (95%)
10. [Orchid Blues](https://vitalspace.in/property/2-bhk-flat-for-sale-in-orchid-blues-shela-ahmedabad-pid-jfune7dnke) — ₹55.00 Lac (95%)
11. [Kavisha Panorama](https://vitalspace.in/property/2-bhk-flat-for-sale-in-kavisha-panorama-south-bopal-ahmedabad-pid-pixzjuqbia) — ₹61.00 Lac (95%)
12. [B Ethics](https://vitalspace.in/property/2-bhk-flat-for-sale-in-b-ethics-south-bopal-ahmedabad-pid-4bzp0av51y) — ₹75.42 Lac (95%)
13. [Niwa](https://vitalspace.in/property/4-bhk-flat-for-sale-in-niwa-shela-ahmedabad-pid-ltsnnjhdp1) — ₹1.39 Cr (95%)
14. [Manor Ananda](https://vitalspace.in/property/4-bhk-flat-for-sale-in-manor-ananda-iscon-ambli-ahmedabad-pid-nkrlsgnyyg) — ₹3.33 Cr (95%)
15. [Shyam Saanvi](https://vitalspace.in/property/3-bhk-flat-for-sale-in-shyam-saanvi-chandkheda-ahmedabad-pid-dl9odzjg3b) — ₹1.15 Cr (95%)
16. [Garden Residency 3](https://vitalspace.in/property/3-bhk-flat-for-sale-in-garden-residency-3-south-bopal-ahmedabad-pid-ckma0i2c7s) — ₹83.00 Lac (95%)
17. [Orchid Sky](https://vitalspace.in/property/3-bhk-flat-for-sale-in-orchid-sky-shela-ahmedabad-pid-ldp9qg9wll) — ₹88.00 Lac (95%)
18. [Silver Spring](https://vitalspace.in/property/3-bhk-flat-for-sale-in-silver-spring-bopal-ahmedabad-pid-poptvuprvc) — ₹2.00 Cr (95%)
19. [Stavan Avisha](https://vitalspace.in/property/3-bhk-flat-for-sale-in-stavan-avisha-jodhpur-ahmedabad-pid-squrjj691y) — ₹1.90 Cr (95%)
20. [Sheetal Westpark](https://vitalspace.in/property/3-bhk-flat-for-sale-in-sheetal-westpark-vastrapur-ahmedabad-pid-rjwz3ckwrs) — ₹1.35 Cr (95%)
21. [Swastik Elegance](https://vitalspace.in/property/2-bhk-flat-for-sale-in-swastik-elegance-tragad-ahmedabad-pid-3qatruy2gv) — ₹44.00 Lac (95%)
22. [Harvi Helenium](https://vitalspace.in/property/3-bhk-flat-for-sale-in-harvi-helenium-south-bopal-ahmedabad-pid-pzx2wq5eo6) — ₹79.00 Lac (95%)
23. [Aditya Prime](https://vitalspace.in/property/3-bhk-flat-for-sale-in-aditya-prime-tragad-ahmedabad-pid-1kgpnja7ef) — ₹80.00 Lac (95%)
