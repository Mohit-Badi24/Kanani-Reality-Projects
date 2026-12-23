# EstateDesk Security Controls & Architecture

This document summarizes the security mechanisms implemented and verified across EstateDesk's authentication, API authorization, database access, HTTP layer, and external data import pipeline.

---

## 1. Authentication & Session Security

- **Password Storage:** Passwords are hashed using `bcrypt` with cost factor `10` via Mongoose pre-save hooks in [User.js](../backend/models/User.js). Plaintext passwords are never logged or returned (`select: false` and `toJSON` transforms strip `password`).
- **HttpOnly Token Architecture:**
  - Short-lived access JWTs (`ed_access`, default `15m`) carry minimal claims (`sub`, `sid`, `role`, `type: 'access'`) in an `HttpOnly`, `SameSite` cookie (`Secure` enabled in production via `COOKIE_SECURE`).
  - Long-lived refresh JWTs (`ed_refresh`, default `7d`) are scoped to `/api/auth` in an `HttpOnly` cookie and validated against SHA-256 hashes stored in [Session.js](../backend/models/Session.js).
- **Database-Backed Session Verification:** `authenticate` middleware verifies both JWT signature/expiration and active `Session` revocation/expiration state in MongoDB.
- **Refresh Token Rotation & Reuse Detection:** `POST /api/auth/refresh` performs an atomic `Session.findOneAndUpdate` rotating `tokenHash` and appending the prior hash to `usedTokenHashes` (bounded to the last `20`). Replaying a previously rotated token revokes the entire session immediately (`refresh_token_reuse_detected`).
- **Privilege Escalation Prevention:** Public `POST /api/auth/register` strictly assigns `role: 'user'` regardless of any `role` field supplied by the client.

---

## 2. CSRF & Cross-Origin Protections

- **Double-Submit CSRF Middleware ([csrfMiddleware.js](../backend/middleware/csrfMiddleware.js)):** State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify both trusted `Origin`/`Referer` headers against `CLIENT_URL` and a constant-time (`crypto.timingSafeEqual`) match between the `ed_csrf` cookie and the `X-CSRF-Token` request header.
- **CORS Allowlist ([app.js](../backend/app.js)):** Credentialed requests (`credentials: true`) are restricted strictly to configured `CLIENT_URL` origins; unlisted browser origins are rejected with `403`.

---

## 3. Role-Based Access Control (RBAC) & Object Authorization

- **Role Middleware ([roleMiddleware.js](../backend/middleware/roleMiddleware.js)):** Enforces `authorizeRoles('admin')` across `/api/users/*`, `/api/imports/*`, `PATCH /api/properties/:id/approval`, `GET /api/enquiries`, `PATCH /api/enquiries/:id/status`, and `GET /api/reviews`.
- **Object-Level Ownership Checks:**
  - Non-admin users can edit or delete only `Property` documents where `createdBy === req.user._id`, and non-admin edits reset `approvalStatus` to `Pending Approval`.
  - Unapproved (`Pending Approval`, `Rejected`, `Draft`) properties remain invisible to guests and unrelated users (`404`).
  - `GET /api/enquiries/:id` restricts access to the enquiry owner (`enquiry.user === req.user._id`) or admins, stripping `adminNotes` for non-admins.
  - Review edits and deletions verify `review.user === req.user._id` unless performed by an admin.

---

## 4. HTTP Headers, Rate Limiting & Injection Defenses

- **Helmet & Cache Policies:** [app.js](../backend/app.js) disables `x-powered-by` and configures Helmet CSP (`defaultSrc: 'self'`, `baseUri: 'none'`, `formAction: 'none'`, `frameAncestors: 'none'`, `objectSrc: 'none'`), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and conditional HTTPS-only HSTS. Private routes (`/api/auth`, `/api/users`, `/api/favorites`, `/api/enquiries`, `/api/reviews`, `/api/imports`) carry `Cache-Control: no-store`.
- **Layered Rate Limiting ([rateLimitMiddleware.js](../backend/middleware/rateLimitMiddleware.js)):**
  - Global `apiLimiter`: `120` requests per `60s` window (`/api/health` excluded).
  - Strict `authLimiter`: `20` requests per `15m` window on login/registration.
  - Dedicated `enquiryLimiter` (`12` per `15m`) and `reviewLimiter` (`20` per `15m`).
- **Input & Query Hardening:** All route `:id` params pass `validateObjectId`, regex inputs are escaped with `escapeRegex`, numeric filters/pagination parameters are clamped/validated, and database/server errors never expose stack traces outside `development` (`errorMiddleware.js`).

---

## 5. Import & External Feed Security Controls

- **Authorization-First Gate ([env.js](../backend/config/env.js), [authorizedPartnerAdapter.js](../backend/imports/adapters/authorizedPartnerAdapter.js)):**
  - Live external partner retrieval defaults strictly to disabled (`PARTNER_FEED_ENABLED=false`, `PARTNER_FEED_ALLOW_PERSISTENT=false`, `authorization.status: 'pending_authorization'`).
  - `vital_space` remains permanently locked to dry-run mode (`allowPersistentImport: false` and `PROTECTED_DISALLOWED_PERSISTENT_SOURCES`), rejecting persistent sync and scheduled syncing with `403`.
- **SSRF & HTTPS Enforcement ([normalizeSourceUrl.js](../backend/imports/utils/normalizeSourceUrl.js), [authorizedFeedClient.js](../backend/imports/clients/authorizedFeedClient.js)):** Blocks `http://` on live partner endpoints, `localhost`, loopback (`127.0.0.0/8`), private RFC1918 subnets, link-local metadata IPs (`169.254.169.254`), embedded URL credentials, and non-HTTP schemes.
- **Credential Redaction & Field Licensing:** `sanitizeDiagnosticMessage` scrubs Bearer tokens, query keys, and configured API keys from errors/logs; `rawSourceData` excludes auth metadata; storage and publishing respect explicit `fieldPermissions` (`storeDescription`, `publishDescription`, `storeImageReferences`, `publishImageReferences`, `storeFloorPlans`).
