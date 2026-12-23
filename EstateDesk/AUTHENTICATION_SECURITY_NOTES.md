# EstateDesk — Phase 2 Authentication & JWT Security Notes

> **Baseline Note:** `SECURITY_IMPLEMENTATION_NOTES.md` was not present in the workspace prior to Phase 2. This Phase 2 implementation builds directly on the existing Express + Mongoose + React codebase while focusing strictly on authentication, cookie storage, JWT/refresh token lifecycle, session revocation, and CSRF protection.

---

## 1. Previous Authentication Architecture

- **Token Storage:** A single long-lived (`7d`) JWT was returned in the JSON body of `POST /api/auth/login` and `POST /api/auth/register` and persisted in browser `localStorage` (`estatedesk_token`, along with `estatedesk_user`).
- **Transport:** Axios attached `Authorization: Bearer <token>` from `localStorage` on every request.
- **Validation & Revocation:** `authenticate` verified the JWT signature using a single `JWT_SECRET` and looked up the `User` document. There was no `Session` collection, no refresh token, no token rotation, and `POST /api/auth/logout` was a stateless stub returning `200` without invalidating active tokens.
- **Risks Addressed:** Any XSS payload could steal 7-day admin JWTs from `localStorage`, and logged-out or compromised tokens remained valid until expiration.

---

## 2. New Authentication Architecture

Authentication now uses **short-lived JWT access tokens (`15m`)**, **rotating refresh tokens (`7d`)**, **server-side hashed `Session` persistence in MongoDB**, **`HttpOnly` cookies**, and **double-submit CSRF + trusted origin protection**.

```text
Browser (React + Axios, withCredentials: true)
  ├── Stores NO auth tokens in localStorage or sessionStorage
  ├── Reads non-HttpOnly `ed_csrf` cookie (or in-memory fallback) -> sends `X-CSRF-Token`
  └── Sends `ed_access` (`Path=/`) and `ed_refresh` (`Path=/api/auth`) automatically as HttpOnly cookies
        │
        ▼
Express API (`cookie-parser`, `cors({ credentials: true })`)
  ├── `GET  /api/auth/csrf`     -> Issues readable `ed_csrf` cookie
  ├── `POST /api/auth/register` -> verifyTrustedOrigin -> Creates User + Session -> Sets cookies
  ├── `POST /api/auth/login`    -> verifyTrustedOrigin -> Verifies bcrypt -> Creates Session -> Sets cookies
  ├── `POST /api/auth/refresh`  -> verifyCsrf -> Atomic refresh rotation + reuse detection
  ├── `POST /api/auth/logout`   -> verifyCsrfIfSessionCookiePresent -> Revokes Session + clears cookies
  └── `GET  /api/auth/me`       -> authenticate (`ed_access` JWT + active MongoDB Session check)
```

---

## 3. Token Lifecycle

1. **Access Token (`ed_access`):**
   - Signed JWT using `JWT_ACCESS_SECRET`, default expiry `ACCESS_TOKEN_EXPIRES_IN=15m`.
   - Minimal claims only: `{ sub: user._id, role: user.role, sid: session._id, type: 'access' }`.
   - Verified on every protected request in `backend/middleware/authMiddleware.js`, which also checks that `Session` (`decoded.sid`) exists, is unrevoked (`revokedAt === null`), and has not expired (`expiresAt > now`).
2. **Refresh Token (`ed_refresh`):**
   - Signed JWT using separate `JWT_REFRESH_SECRET`, default expiry `REFRESH_TOKEN_EXPIRES_IN=7d`.
   - Minimal claims: `{ sub: user._id, sid: session._id, jti: crypto.randomUUID(), type: 'refresh' }`.
   - Never stored raw in MongoDB and never returned in JSON responses; stored exclusively as a SHA-256 hex digest (`hashToken()`) inside `Session.tokenHash`.
3. **Frontend Restoration & Transparent Refresh (`frontend/src/context/AuthContext.jsx` & `frontend/src/services/api.js`):**
   - On page refresh, `AuthContext` ensures a CSRF token via `GET /api/auth/csrf` and calls `GET /api/auth/me`.
   - If `ed_access` has expired (`401`), the Axios response interceptor triggers a **single-flight** `POST /api/auth/refresh` (`refreshPromise` shared across concurrent failed requests), then replays all awaiting requests seamlessly.

---

## 4. Cookie Configuration

Configured in `backend/config/env.js` and `backend/utils/cookies.js`:

| Cookie | `HttpOnly` | `Secure` | `SameSite` | `Path` | Purpose / Lifetime |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `ed_access` | `true` | `COOKIE_SECURE` (`true` in prod) | `COOKIE_SAME_SITE` (`lax` default) | `/` | Short-lived access JWT (`15m`) |
| `ed_refresh` | `true` | `COOKIE_SECURE` (`true` in prod) | `COOKIE_SAME_SITE` (`lax` default) | `/api/auth` | Rotating refresh JWT (`7d`), scoped strictly to `/api/auth` |
| `ed_csrf` | `false` | `COOKIE_SECURE` (`true` in prod) | `COOKIE_SAME_SITE` (`lax` default) | `/` | Double-submit CSRF token (`7d`) readable by frontend JS |

---

## 5. Refresh Token Rotation & Reuse Detection

Implemented in `backend/controllers/authController.js` (`refresh`):
- Each `POST /api/auth/refresh` verifies the incoming `ed_refresh` JWT signature, expiry, and `type === 'refresh'`, then computes `incomingHash = sha256(rawRefreshToken)`.
- It generates a brand-new refresh token (`new JTI`) and atomically swaps `tokenHash` via `Session.findOneAndUpdate({ _id, user, tokenHash: incomingHash, revokedAt: null, expiresAt: { $gt: now } }, ...)`, appending `incomingHash` to `usedTokenHashes` (bounded to the last 20 rotated hashes with `$slice: -20`).
- **Reuse Detection:** If `findOneAndUpdate` returns `null`, the handler inspects the `Session` document. If `incomingHash` is found in `usedTokenHashes`, an old rotated refresh token was replayed (indicating potential theft or concurrent race). The handler immediately revokes the entire session (`revokedAt = new Date()`, `revokedReason = 'refresh_token_reuse_detected'`), clears auth cookies, and returns `401`.

---

## 6. Session Revocation Mechanism

- **Logout (`POST /api/auth/logout`):** Decodes `ed_refresh` (or fallback `ed_access`) with `{ ignoreExpiration: true }` so expired cookies still identify their `sid`, sets `revokedAt = new Date()` and `revokedReason = 'logout'` on the `Session` document, and clears `ed_access` and `ed_refresh` cookies using matching `path`/`sameSite`/`secure`/`httpOnly` attributes.
- **Access & Refresh Enforcement:** Both `authenticate` (`authMiddleware.js`) and `refresh` (`authController.js`) verify `session.revokedAt === null` and `session.expiresAt > new Date()`. Revoked sessions cannot refresh tokens and cannot authenticate even with an unexpired access cookie.

---

## 7. CSRF Protection Implementation

Implemented in `backend/middleware/csrfMiddleware.js` and `frontend/src/services/api.js`:
1. **Trusted Origin Verification (`verifyTrustedOrigin`):** For state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`), if an `Origin` or `Referer` header is present, its origin must match `CLIENT_URL`. Untrusted origins are rejected with `403`.
2. **Double-Submit Cookie Verification (`verifyCsrf`):** Protects `POST /api/auth/refresh` and all admin property mutation routes (`POST /api/properties`, `PUT /api/properties/:id`, `DELETE /api/properties/:id`). Requires both the `ed_csrf` cookie and `X-CSRF-Token` request header to be present and match using constant-time `crypto.timingSafeEqual`.
3. **Conditional Logout CSRF (`verifyCsrfIfSessionCookiePresent`):** If any auth/CSRF cookie is present on `POST /api/auth/logout`, strict CSRF verification is enforced to block cross-site logout attacks; if cookies have already expired/cleared, trusted origin validation still runs and logout succeeds (`200`).

---

## 8. Files Created & Modified

### Created
- `backend/models/Session.js` — MongoDB `Session` schema for hashed refresh tokens, rotation history, revocation metadata, and TTL cleanup.
- `backend/utils/cookies.js` — Cookie option builders, `setAuthCookies`, and `clearAuthCookies`.
- `backend/middleware/csrfMiddleware.js` — Trusted origin check and timing-safe double-submit CSRF middleware.
- `AUTHENTICATION_SECURITY_NOTES.md` — Phase 2 security documentation.

### Modified
- `backend/package.json` & `backend/package-lock.json` — Added `cookie-parser`.
- `backend/.env.example` & `backend/.env` — Added `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ACCESS_TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `CSRF_COOKIE_NAME`.
- `backend/config/env.js` — Added duration parsing (`parseDurationToMs`), dual JWT secrets, and cookie/CSRF configuration.
- `backend/utils/generateToken.js` — Replaced single `generateToken` with `generateAccessToken`, `generateRefreshToken`, `hashToken`, and `generateCsrfToken`.
- `backend/middleware/authMiddleware.js` — Switched from `Authorization: Bearer` to `ed_access` cookie verification + active `Session` check.
- `backend/controllers/authController.js` — Added `getCsrfToken`, cookie-based `register`/`login`, atomic `refresh` rotation + reuse detection, and `logout` session revocation.
- `backend/routes/authRoutes.js` & `backend/routes/propertyRoutes.js` — Added `/csrf`, `/refresh`, and CSRF/origin middleware on state-changing routes.
- `backend/app.js` — Added `cookie-parser`, `app.disable('x-powered-by')`, `X-CSRF-Token` CORS header allowance, and `ApiError(403, ...)` on blocked CORS origins.
- `frontend/.env.example` — Added `VITE_CSRF_COOKIE_NAME` and origin notes.
- `frontend/src/services/api.js` — Removed `localStorage` tokens, enabled `withCredentials: true`, added CSRF header injection, and implemented single-flight `refreshPromise` queue.
- `frontend/src/services/authService.js` — Added `fetchCsrfToken` and `refresh`, synced `csrfToken` memory fallback.
- `frontend/src/context/AuthContext.jsx` — Removed `localStorage` persistence; restored session on load via `/auth/csrf` + `/auth/me`; memoized context value.

---

## 9. Database Changes

- **`User` and `Property` models were NOT modified.**
- **New Collection — `Session` (`backend/models/Session.js`):**
  - `user`: `ObjectId` ref `'User'` (indexed)
  - `tokenHash`: `String` (SHA-256 digest of current active refresh token)
  - `usedTokenHashes`: `[String]` (up to 20 previously rotated hashes for reuse detection)
  - `expiresAt`: `Date` with MongoDB TTL index (`{ expireAfterSeconds: 0 }`) for automatic cleanup
  - `revokedAt`: `Date | null`, `revokedReason`: `String | null`
  - `lastRotatedAt`: `Date`, `userAgent`: `String`, `ipAddress`: `String`
  - `timestamps: true` (`createdAt`, `updatedAt`)

---

## 10. Tests Performed & Actual Results

1. **14-Scenario Phase 2 Backend Security & Auth Integration Suite (`verify_phase2_auth.mjs`):**
   - Executed against Express + live MongoDB (`127.0.0.1/estatedesk`). All assertions passed (`exit code 0`):
     - `[1]` Registration sets `ed_access`, `ed_refresh`, `ed_csrf` cookies and omits raw tokens from JSON (`201`).
     - `[2,4]` Login issues `HttpOnly`, `SameSite=Lax` cookies (`ed_refresh` scoped to `Path=/api/auth`) and stores SHA-256 hash in `Session` (`200`).
     - `[3]` Invalid credentials rejected (`401`).
     - `[5,6]` Protected `/api/auth/me` restores user from cookie (`200`).
     - `[7]` Standard user blocked (`403`) on `/api/users` and `POST /api/properties`.
     - `[8]` Expired access token rejected (`401`), `/api/auth/refresh` rotates refresh token and issues new access cookie (`200`).
     - `[9]` Reusing old rotated refresh token triggers reuse detection (`401`, `revokedReason: 'refresh_token_reuse_detected'`) and invalidates the active rotated token too (`401`).
     - `[10,11]` Logout revokes `Session` (`revokedReason: 'logout'`), clears cookies, rejects reused refresh token (`401`), and succeeds (`200`) when cookies are already expired/missing.
     - `[12]` CSRF protection rejects missing `X-CSRF-Token`, mismatched `X-CSRF-Token`, and untrusted `Origin` (`403`).
     - `[13]` Concurrent `/api/auth/refresh` atomic guard allows 1 winner (`200`) and rejects duplicate (`401`); concurrent authenticated `GET`s succeed (`200`).
     - `[14]` Admin property `POST` and `DELETE` succeed end-to-end with `HttpOnly` cookies + CSRF token.
2. **Frontend Axios Single-Flight Refresh Test (`verify_frontend_axios_refresh.mjs`):**
   - Tested `frontend/src/services/api.js` directly against Express + MongoDB with an expired `ed_access` cookie while firing 3 simultaneous authenticated requests (`GET /auth/me`, `GET /users`, `POST /properties`).
   - Verified `refreshCallCount === 1` and all 3 requests automatically replayed and succeeded (`200`/`201`).
3. **Frontend Storage Audit, Lint & Production Build:**
   - `Select-String` across `frontend/src` confirmed zero references to `localStorage`, `sessionStorage`, `TOKEN_STORAGE_KEY`, or `USER_STORAGE_KEY`.
   - `npm run lint` (`oxlint`): `0 errors`, `1 warning` (`react(only-export-components)` in `AuthContext.jsx` for exporting `useAuth`).
   - `npm run build` (`vite build`): succeeded in `367ms` (`dist/assets/index-D1RTE2ol.js 391.62 kB`).
4. **Live Backend + Vite Proxy Smoke Test:**
   - Started `backend/server.js` and `vite` simultaneously and probed `/api/health`, `/`, and `/api/auth/csrf` via Vite proxy: `{ health: 'connected', frontendStatus: 200, csrfOk: true }`.

---

## 11. Remaining Limitations & Security Considerations

1. **Non-Auth Phase 1 Hardening Scope:** Per instructions, Phase 2 focused exclusively on authentication and JWT lifecycle security. Global `helmet` headers, `express-rate-limit` on `/api/auth/login` & `/api/auth/register`, and `errorHandler` status mapping for malformed JSON (`400`) remain out of scope until approved.
2. **Cross-Origin Production Deployment:** When deploying frontend and backend on different eTLD+1 domains (e.g., `app.example.com` and `api.otherdomain.com`), `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` are required; if `document.cookie` cannot read cross-domain `ed_csrf`, `api.js` falls back to the in-memory `csrfToken` returned by `/auth/csrf`, `/auth/login`, `/auth/register`, and `/auth/refresh` (which clears on full page reload until `AuthContext` calls `/auth/csrf` again). Deploying frontend and backend under the same site (or behind a reverse proxy) is recommended.
3. **Login/Register Without Prior `/csrf` Call:** `POST /api/auth/login` and `POST /api/auth/register` enforce `verifyTrustedOrigin` rather than requiring `X-CSRF-Token` so direct API clients work without a pre-flight `/csrf` call. Browser-based Login-CSRF could be further hardened by requiring `X-CSRF-Token` on `/login` and `/register` as well.
4. **Multi-Tab Concurrent Refresh Race:** Because `Session` rotation enforces strict single-use refresh tokens, if two separate browser tabs with the same expired `ed_access` trigger `/api/auth/refresh` at the exact same millisecond, the second tab's token may trigger reuse detection and revoke the shared session (requiring re-login). Using `BroadcastChannel` across tabs can coordinate multi-tab refreshes if needed later.
