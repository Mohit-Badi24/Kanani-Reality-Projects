# EstateDesk — Development & Architecture Notes

## 1. Architecture Separation

### Backend (`app.js` vs `server.js`)
Express middleware, CORS configuration, route mounting, and error handlers live in `backend/app.js`, while `backend/server.js` handles database connection (`connectDB()`) and HTTP server lifecycle (`app.listen()` + graceful `SIGINT`/`SIGTERM` shutdown). Separating `app.js` from `server.js` allows integration tests to bind an ephemeral port (`app.listen(0)`) cleanly without side effects.

### Layered Request Flow
Each API feature follows a strict **Route → Middleware → Controller → Model** structure:
- **Routes** (`routes/*.js`) define endpoints and compose `authenticate`, `authorizeRoles`, and `validateObjectId` middleware.
- **Middleware** (`middleware/*.js`) enforces authentication, role-based access control, ObjectId validation, and centralized error formatting.
- **Controllers** (`controllers/*.js`) use `asyncHandler` and `validators.js` to validate payloads, interact with Mongoose models, and return consistent JSON shapes.
- **Models** (`models/*.js`) define Mongoose schemas, indexes, validation rules, and password hashing hooks.

---

## 2. Security Decisions

1. **Privilege Escalation Prevention:** Public registration (`POST /api/auth/register`) explicitly sets `role: 'user'` regardless of any `role` field sent in the request body. Admin accounts are provisioned out-of-band (e.g., via `scripts/seed.js` or direct database administration).
2. **Password Protection:** `User.password` uses `select: false` so queries never return password hashes by default, and a `toJSON` transform strips `password` and `__v` from serialized user documents.
3. **Database-Backed Token Verification:** `authenticate` middleware verifies the JWT signature and expiration, then fetches the user record from MongoDB (`User.findById(decoded.id).select('-password')`) so deleted accounts cannot continue using old tokens.
4. **Regex Escaping in Search:** User search queries passed to `GET /api/properties?search=...` are escaped with `escapeRegex()` before building MongoDB `$regex` filters to prevent malformed regex errors or ReDoS patterns.
5. **Strict CORS Origin Checking:** `app.js` validates browser `Origin` headers against `CLIENT_URL` (supporting comma-separated origins) while allowing non-browser API clients such as Postman or `curl`.

---

## 3. Database Design & Indexing

- **User Model:** Enforces unique lowercase `email`, `bcrypt` hashing via pre-save hook (`if (!this.isModified('password')) return`), and `timestamps: true`.
- **Property Model:** Stores all 11 required domain attributes (`title`, `description`, `price`, `propertyType`, `listingType`, `location`, `bedrooms`, `bathrooms`, `areaSqFt`, `imageUrl`, `availabilityStatus`, plus `createdBy` and `createdAt`/`updatedAt` timestamps). Compound and single-field indexes cover `propertyType`, `listingType`, `availabilityStatus`, `price`, and `createdAt` for responsive filtering and sorting.

---

## 4. Frontend Design & Integration Decisions

1. **Centralized Axios Client (`services/api.js`):** Automatically attaches `Authorization: Bearer <token>` headers and intercepts `401` responses on protected endpoints to purge expired credentials and notify `AuthContext` via a custom `estatedesk:auth-expired` event.
2. **URL-Synced Property Filtering (`PropertiesPage.jsx`):** Search keywords, filters, sort order, and pagination sync with URL query parameters so links can be shared, bookmarked, or navigated via browser back/forward buttons without losing state.
3. **Shared Property Form (`PropertyForm.jsx`):** Both `AddPropertyPage` and `EditPropertyPage` reuse one form component with client-side validation, server field-error mapping, and live image preview with fallback handling.
4. **Role-Guarded Routes:** `ProtectedRoute` restricts authenticated pages (`/dashboard`), while `AdminRoute` enforces `role === 'admin'` on `/admin`, `/admin/properties/new`, and `/admin/properties/:id/edit`, redirecting standard users to `/dashboard` with an informative notice banner.
5. **Visual Identity:** Built with Tailwind CSS v4 using a neutral warm stone (`#F8F8F6`), white (`#FFFFFF`), charcoal (`#1C1E21`), and muted gold (`#B8924A`) palette with `Playfair Display` headings and `Inter` body typography.
