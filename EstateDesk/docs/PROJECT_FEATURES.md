# EstateDesk Feature Guide

An overview of user-facing and administrative capabilities implemented across EstateDesk.

---

## 1. Public & Buyer/Tenant Features

- **Editorial Home Experience (`/`):** Architectural hero banner, unified instant search bar (`search`, `listingType`, `propertyType`), live portfolio stats ribbon in INR, featured listings, and category highlights.
- **Advanced Search & Filtering (`/properties`):**
  - URL-synchronized debounced keyword search (weighted `$text` + prefix token matching), locality filter, `Buy` / `Rent` toggle, property category (`Apartment`, `Villa`, `House`, `Commercial`), INR min/max price range, minimum bedrooms/bathrooms, min/max area (`sq ft`), sorting (`newest`, `oldest`, `price_asc`, `price_desc`, `area_desc`, `relevance`), and server-side pagination.
- **Property Presentation (`/properties/:id`):**
  - Interactive **Photographs** gallery & **Floor Plans** switcher with caption support and automatic broken-image fallback (`/fallback-property.jpg`).
  - Formatted INR valuation (`Intl.NumberFormat('en-IN')`), architectural specs, amenity chips, integrated EMI preview, property reviews & ratings, and enquiry submission form.
- **Persistent Shortlist (`/shortlist`):** Guest users save shortlist selections locally; upon sign-in, guest selections sync atomically into MongoDB (`Favorite`) without duplicates.
- **Side-by-Side Comparison (`/compare`):** Compare up to 4 properties side by side across INR pricing, area, bedrooms, bathrooms, availability, rating, and amenities.
- **Home-Loan EMI Calculator (`/emi-calculator`):** Interactive INR mortgage calculator adjusting property valuation, down payment, interest rate (`% p.a.`), and loan tenure (`years`) with principal-vs-interest breakdown.
- **Reviews & Enquiries (`/enquiries`, `/dashboard`):** Logged-in users submit 1 review per property, track enquiry status (`New`, `Contacted`, `In Progress`, `Closed`), submit property listings (`/properties/new`) into admin moderation, and manage drafts/pending listings.

---

## 2. Administrator & Import Governance Features

- **Admin Portal (`/admin`):**
  - **Property & Approval Ledger:** Search, filter (`Approved`, `Pending Approval`, `Rejected`, `Draft`), approve pending submissions, reject with required reason, edit listings (`/admin/properties/:id/edit`), and delete properties safely (auto-cleaning related favorites, reviews, enquiries, and import links).
  - **Enquiry Management:** Search/filter client enquiries, update progress statuses, and record internal advisory notes.
  - **Review Moderation:** Filter ratings and moderate inappropriate reviews with automatic property average recalculation.
  - **Member Directory:** Paginated search and role-based filtering of registered accounts.
- **Import Stewardship Console (`/admin/imports`):**
  - **Overview:** 10 portfolio ingestion KPIs, **Data Quality Score Distribution** (`>= 80` High, `50–79` Medium, `< 50` Low, Mean Score), status distribution, provider breakdown, execution timeline, and recent INR price movements.
  - **Imported Properties & Review:** Search/filter/sort normalized staged properties, inspect field provenance and cross-source potential matches, approve/reject records, manually confirm sold/rented/removed status, or promote/link approved listings into the live EstateDesk catalog while honoring source field permissions.
  - **Sync Controls, History, Verification, Sources & Errors:** 8 dedicated operational tabs supporting manual dry-run/persistent sync for permitted adapters, DB lock monitoring, interrupted job recovery, field-level change history (`PropertyHistory`), source authorization visibility, and permanent dry-run locks on unapproved/restricted providers (`vital_space`, default disabled `authorized_partner_feed`).
