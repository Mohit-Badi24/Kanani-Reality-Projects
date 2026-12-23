# EstateDesk — Phase 4D: Authentication & Concurrency Bottleneck Investigation

**Date:** December 18, 2026  
**Scope:** Read-only root-cause investigation of the latency spikes and throughput plateaus observed during Phase 4C (`auth-50vu`, `auth-100vu`, and `mixed-100vu`), evaluation of `bcrypt`/`libuv`, system resource accounting, and comparative trade-off analysis of remediation options.  
**Strict Restrictions Observed:** Zero application source files were modified; authentication architecture and `bcrypt` work factor (`10`) were left untouched; `UV_THREADPOOL_SIZE` was not altered in the application; only the isolated `estatedesk_loadtest` database (`2,500` synthetic properties, `11` synthetic test accounts) was queried/tested; Phase 5 was not started.

---

## 1. Environment & Hardware Specifications

### Host Hardware
- **CPU:** `Intel(R) Core(TM) i5-10210U CPU @ 1.60GHz` (`8` logical processors: `4` physical cores with Hyper-Threading/SMT; mobile 15W TDP class processor subject to turbo-boost decay under sustained multi-core load)
- **Physical RAM:** `7.84 GB` total (`0.52 GB` free baseline prior to Phase 4C benchmark execution)
- **OS:** Windows (`win32`, release `10.0.26300`, `x64`)

### Software & Configuration Inspected
- **Runtime & Frameworks:** Node.js `v22.20.0`, Express `5.3.0`, Mongoose `9.13.6`, MongoDB `9.0.8`
- **Password Hashing:** `bcrypt` `6.0.0` (native N-API addon `bcrypt_lib` executing async hashing/verification on Node's `libuv` worker thread pool)
- **`libuv` Thread Pool:** `process.env.UV_THREADPOOL_SIZE` is unset in `.env` / `backend/config/env.js` -> Node.js default of **`4` worker threads**
- **MongoDB Pool (`backend/config/db.js`):** `maxPoolSize: 20`, `minPoolSize: 2`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 45000`, `waitQueueTimeoutMS: 5000`
- **Auth Rate Limiter (`backend/middleware/rateLimitMiddleware.js`):** `20` requests / `15m` per IP on `/api/auth/register` and `/api/auth/login` (bypassed via env override `AUTH_RATE_LIMIT_MAX=1000000` in Phase 4C/4D capacity probes only)

---

## 2. Confirmed Measurements

### A. Clarification of Reported CPU Percentages
In `backend/load-tests/telemetry-preload.mjs`:
```js
const totalCpuUs = cpuDelta.user + cpuDelta.system;
const cpuPercent = elapsedUs > 0 ? +((totalCpuUs / elapsedUs) * 100).toFixed(2) : 0;
```
- **What `100%` means:** `process.cpuUsage()` sums CPU time across **all OS threads belonging to the Node.js process** (main V8/event-loop thread + `libuv` worker threads + GC threads). Therefore, `100%` equals **1 full logical core** (`12.5%` of this 8-logical-core host), and **`800%` equals 100% of the entire 8-thread host CPU**.
- **What Phase 4C's `465.75%–512.72%` peak meant:** Roughly **`4.65–5.13` logical cores** (`~58%–64%` of total host CPU capacity) — matching 1 active event-loop thread + 4 `libuv` worker threads running `bcrypt` concurrently.
- **Confirmed independently via Windows `Get-Process` (`CPU` seconds delta):**
  - `diag-auth-50vu` (`9.95s` wall time): Node consumed `41.91 CPU-sec` -> **`421.2%` single-core equivalent** (`52.7%` of total 8-logical-core host CPU), peak WorkingSet `137.07 MB`.
  - `diag-mixed-100vu` (`11.65s` wall time): Node consumed `46.61 CPU-sec` -> **`400.0%` single-core equivalent** (`50.0%` of total 8-logical-core host CPU), peak WorkingSet `181.07 MB`.

### B. Authentication Code & Hashing Audit
Inspection of `backend/models/User.js`, `backend/controllers/authController.js`, `backend/middleware/authMiddleware.js`, and `backend/utils/generateToken.js`:
- **Work Factor:** `bcrypt.genSalt(10)` (`User.js` line 53 — cost factor `10`, `2^10 = 1,024` Blowfish iterations).
- **Hashing Operations per Endpoint:**
  - `POST /api/auth/register`: `1` `bcrypt.genSalt(10)` + `1` `bcrypt.hash` (`User` `pre('save')` hook) + `1` synchronous SHA-256 `hashToken(refreshToken)` + `3` DB operations (`User.exists`, `User.create`, `Session.create`). Note: `User.exists({ email })` before `User.create` is an extra pre-check round-trip beyond the unique `email` index, though registration is infrequent and rate-limited.
  - `POST /api/auth/login`: `1` `bcrypt.compare` (`user.comparePassword`) + `1` SHA-256 `hashToken(refreshToken)` + `2` DB operations (`User.findOne({ email }).select('+password')` without `.lean()`, and `Session.create`).
  - `GET /api/auth/me`: **`0` bcrypt ops**; `1` `jwt.verify` + `2` parallel `.lean()` `_id` lookups (`Session.findById` + `User.findById`).
  - `POST /api/auth/refresh`: **`0` bcrypt ops**; `1` `jwt.verify` + `2` SHA-256 hashes + `Session.findOneAndUpdate` + `User.findById` (missing `.lean()`, line 192).
  - `POST /api/auth/logout`: **`0` bcrypt ops**; `1` `jwt.verify` + `1` `Session.updateOne`.

### C. Isolated `bcrypt.compare` & `UV_THREADPOOL_SIZE` Microbenchmark (`estatedesk_loadtest` independent)
Measured directly in Node.js `v22.20.0` on this host (`bcrypt@6.0.0`, cost `10`):

| Pool Size (`UV_THREADPOOL_SIZE`) | Sequential Avg / Min / Max (10 runs) | 4 Concurrent | 8 Concurrent | 25 Concurrent | 50 Concurrent |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`4` (Node default)** | `295.42 ms` (`242.28` / `371.13 ms`) | `257.85 ms` (**`15.51 ops/s`**) | `576.77 ms` (**`13.87 ops/s`**) | `1,996.08 ms` (**`12.52 ops/s`**) | `4,470.43 ms` (**`11.18 ops/s`**) |
| **`8` (Diagnostic test only)** | — | `1,107.26 ms` (`3.61 ops/s`) | `819.50 ms` (`9.76 ops/s`) | `2,433.22 ms` (`10.27 ops/s`) | `5,162.59 ms` (`9.69 ops/s`) |

**Key Measurement:** Increasing `UV_THREADPOOL_SIZE` from `4` to `8` on a **4-physical-core / 8-SMT-thread** CPU **decreased** sustained `bcrypt.compare` throughput (`11.18 ops/s` -> `9.69 ops/s` at 50 concurrency). Blowfish key expansion relies on tightly coupled integer/L1-cache operations that gain little from SMT/Hyper-Threading and trigger core contention and power/thermal throttling when oversubscribed past physical cores.

### D. Per-Endpoint Latency Isolation (`diag-auth-50vu` & `diag-mixed-100vu`)
Measured against `estatedesk_loadtest` (`PORT=5057`, zero polling overhead during execution):

**1. `diag-auth-50vu` (`50 VUs`, `2,295` total requests, `244.49 RPS`):**

| Step | `bcrypt` Used? | DB Queries | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| :--- | :---: | :---: | ---: | ---: | ---: | ---: | ---: |
| `GET /api/auth/csrf` | No | 0 | 5.36 | 2.27 | **19.83** | 35.14 | 66.37 |
| **`POST /api/auth/login`** | **Yes (1x compare)** | **2** | **568.76** | **631.77** | **779.88** | **813.11** | **821.98** |
| `GET /api/auth/me` | No | 2 (`.lean()`) | 9.78 | 7.44 | **27.29** | 40.90 | 50.96 |
| `POST /api/auth/refresh` | No | 2 | 14.41 | 10.92 | **37.57** | 64.28 | 96.70 |
| `POST /api/auth/logout` | No | 1 | 9.02 | 6.25 | **26.43** | 40.83 | 77.59 |

**2. `diag-mixed-100vu` (`100 VUs`, `5,676` total requests, `502.61 RPS`):**

| Endpoint Bucket | Weight | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: |
| `GET /api/properties/stats` (warm) | 35% | 2.86 | 1.87 | **8.99** | 13.91 | 37.60 |
| `GET /api/properties?limit=6` (warm) | 35% | 3.38 | 2.24 | **9.38** | 18.22 | 37.60 |
| `GET /api/properties` search/filters | 30% | 2.94 | 1.73 | **9.13** | 21.84 | 36.60 |
| `GET /api/properties/:id` (warm) | 20% | 3.39 | 1.98 | **10.66** | 22.16 | 37.60 |
| `GET /api/auth/me` | 15% | 6.76 | 5.21 | **14.64** | 25.07 | 60.12 |
| `POST /api/auth/logout` | 15% | 6.42 | 5.02 | **14.64** | 26.05 | 40.04 |
| **`POST /api/auth/login` (`bcrypt`)** | **15%** | **157.31** | **149.69** | **254.29** | **273.77** | **302.76** |

### E. Phase 4C Comparative Summary (`25/50/100` VU Auth, Mixed, Public Read, Cache)
- **Public Reads (`properties-list`, `property-details`, `property-search`, `property-stats` at `100 VUs`):** `394.65–408.21 RPS`, `p50: 1.94–5.51 ms`, `p95: 5.15–33.57 ms`, `p99: 10.97–44.37 ms`, `0%` errors, Node CPU peak `96.79%–127.53%` (`~12–16%` of host CPU), event-loop max delay `27.36–44.76 ms`.
- **Cache Cold vs. Warm (`10 VUs`):** Cold (`286.80 RPS`, `p50: 30.32 ms`, `p95: 56.25 ms`, `159` Mongo queries) vs. Warm (`801.72 RPS`, `p50: 10.11 ms`, `p95: 23.43 ms`, `0` warm-loop Mongo queries).
- **Phase 4C `auth-lifecycle` (`25 -> 50 -> 100 VUs`):** `139.31 RPS` (`p95: 610.22 ms`) -> `125.39 RPS` (`p95: 1,660.12 ms`) -> `127.92 RPS` (`p95: 3,533.77 ms`), while `p50` (dominated by the 4 non-bcrypt requests per cycle) remained `7.07–8.86 ms` and event-loop lag remained `<= 43.68 ms`.
- **Phase 4C `mixed-traffic` (`50 -> 100 VUs`):** `241.11 RPS` (`p95: 205.76 ms`, CPU `500.15%`) -> `233.51 RPS` (`p95: 2,009.31 ms`, CPU `512.72%`, RSS `175.73 MB`, event-loop max `36.80 ms`).

### F. MongoDB, Connection Pool & `k6` Resource Visibility
- **MongoDB (`db.adminCommand({ serverStatus: 1 })`):**
  - `mem.resident`: `71 MB` (`virtual: 4,604 MB`)
  - `connections`: `7` baseline (`12–24` observed peak across all Phase 4C suites, **`0` rejected**, **`0` queuedForEstablishment**), matching Mongoose `maxPoolSize: 20` cleanly with **zero** `MongoWaitQueueTimeoutError` or `503` responses.
- **Unmeasurable / Sandbox-Restricted Telemetry (Not Estimated):**
  - **MongoDB OS CPU%:** `Get-Process mongod` is inaccessible from the sandboxed session because `mongod` runs as an elevated Windows service; OS-level `mongod` CPU% was therefore not measured.
  - **`k6` Process CPU%:** `k6.exe` exits immediately upon completing a run, and mid-run PowerShell polling (`task-786`) visibly distorted CPU/memory scheduling (`ep_csrf_ms` jumped from `2.27 ms` to `877 ms` when polling spawned `powershell.exe` every `1.5s`). Standalone `k6.exe` CPU% was therefore not isolated without distortion.

---

## 3. Root-Cause Analysis

1. **Primary Bottleneck — CPU-Bound `bcrypt.compare` (Cost 10) Serialized on `libuv`'s 4-Thread Pool:**
   - Every `POST /api/auth/login` executes `bcrypt.compare` on `libuv`'s 4-thread pool. Because `login` is the **only** request in `auth-lifecycle` (`779.88 ms` p95 at 50 VUs) and `mixed-traffic` (`254.29 ms` p95 even when cool) that enters the `bcrypt` pool, all latency above `~40 ms` originates directly at `bcrypt.compare` queuing.
   - Because `libuv` executes `bcrypt` off the V8 main thread, **Node's event loop remained healthy (`elMaxMs: 25.84–43.68 ms`) and all non-bcrypt routes (`/stats`, `/properties`, `/search`, `/:id`, `/csrf`, `/me`, `/refresh`, `/logout`) stayed under `15–38 ms` p95**, even at `502.61 RPS` (`100 VUs`).
2. **Secondary Amplifier — Laptop Thermal / Turbo Throttling Under Sequential Load Suites:**
   - When `auth-50vu`, `auth-100vu`, and `mixed-100vu` ran back-to-back in Phase 4C after 20 prior endpoint tests, sustained multi-core load reduced `i5-10210U` clock speeds, extending single `bcrypt.compare` times from `~72–80 ms` (observed in isolated fresh runs like `diag-mixed-100vu` min `72.14 ms`) to `~250–295 ms` (observed in `task-770`). At `250 ms/op` across `4` threads, hard single-process ceiling drops to `~16 logins/s` (`~80` 5-step auth RPS), matching Phase 4C's `125–139 RPS` plateau and `1.66s–3.53s` queuing delays.
3. **Why Aggregate `mixed-100vu` Failed `p95 < 500 ms`:**
   - Although `85%` of `mixed-traffic` iterations (and `~81%` of individual HTTP requests) served in `< 15 ms p95`, the `~6–7%` of requests hitting `/api/auth/login` queued behind `libuv` under `bcrypt` saturation, pulling the **aggregate** `p95` across the top `5%` tail to `2,009.31 ms` (while `p50` stayed `7.35 ms`).
4. **Why Database & Event Loop Are NOT the Bottleneck:**
   - In `diag-auth-50vu`, `GET /api/auth/me` (2 MongoDB queries) and `POST /api/auth/refresh` (2 MongoDB queries including `findOneAndUpdate`) achieved `p95: 27.29 ms` and `37.57 ms`. MongoDB `connections.queuedForEstablishment` stayed `0`, and `explain()` confirmed `IXSCAN` (`0–5 ms`).

---

## 4. Evidence vs. Assumptions

| Claim | Classification | Basis |
| :--- | :--- | :--- |
| `/api/auth/login` (`bcrypt`) is the sole `>100 ms` latency source in auth & mixed tests | **Confirmed Measurement** | `diag-auth-50vu` (`login p95: 779.88 ms` vs `me/refresh/logout <= 37.57 ms`) and `diag-mixed-100vu` (`login p95: 254.29 ms` vs all read routes `<= 10.66 ms`). |
| Node's main event loop is not blocked during auth saturation | **Confirmed Measurement** | `elMaxMs <= 43.68 ms` (`p95 <= 32.95 ms`) and cached `/stats` `p95 = 8.99 ms` during `100 VU` mixed load (`502.61 RPS`). |
| `UV_THREADPOOL_SIZE=8` degrades sustained `bcrypt` throughput on this 4-physical-core host | **Confirmed Measurement** | `task-770`: `9.69 ops/s` (`pool=8`) vs `11.18 ops/s` (`pool=4`) at 50-way concurrency. |
| MongoDB connection pool (`maxPoolSize: 20`) was not saturated | **Confirmed Measurement** | `serverStatus().connections.queuedForEstablishment === 0`, `rejected === 0`, peak `12–24` connections, `0` HTTP `503`s. |
| Thermal/power throttling explained the difference between `diag-mixed-100vu` (`login p95: 254 ms`) and Phase 4C `mixed-100vu` (`p95: 2,009 ms`) | **Bounded Inference (Partially Measured)** | `task-770` measured `242–371 ms` per `bcrypt.compare` after warm-up vs `72.14 ms` min in `diag-mixed-100vu`; CPU package temperature/frequency counters were not directly polled. |
| Production 8+ physical-core servers would scale linearly up to physical core count | **Hypothesis (Unverified)** | Requires testing on target production VM hardware without co-located `k6`/`mongod`. |

---

## 5. Bottleneck Classification

- **Critical / Primary (Auth Endpoints Only):** CPU-bound `bcrypt.compare` (cost 10) saturation on `libuv`'s 4-thread pool (`~13–55` logins/sec depending on CPU frequency/physical cores), capping `auth-lifecycle` throughput and pushing `mixed-traffic` tail `p95` past `500 ms` at `100 VUs` when throttled.
- **Low / Minor (Unrelated to Primary Failure):**
  - `properties-list` JSON/gzip CPU (`127.53%` of 1 core at `394.65 RPS`, `p95: 33.57 ms`) — passes targets cleanly today.
  - Extra `User.exists()` in `register` and omitted `.lean()` on `authController.js` `refresh` line 192 — negligible (`< 2 ms`) compared to `bcrypt`.
  - Co-located laptop `0.52 GB` baseline free RAM + thermal throttling — test-environment limitation, not a production app bug.
- **Non-Bottlenecks (Verified Healthy):** Node.js event loop, `MemoryCache`, MongoDB `maxPoolSize: 20`, indexed queries (`IXSCAN`/`TEXT_MATCH`), `/api/auth/csrf`, `/api/auth/me`, `/api/auth/refresh`, `/api/auth/logout`, and all public property GET endpoints.

---

## 6. Evaluation of Candidate Solutions (No Implementation Performed)

| Option | Expected Benefit | Security Implications | Complexity | Operational Cost | Necessary at Current Stage? |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **1. Adjusting `UV_THREADPOOL_SIZE`** | **None / Negative on 4-core SMT CPUs** (`-13%` measured at 50 concurrency). Only helps up to *physical* core count on >=8-physical-core servers, and reduces `fs`/`dns` isolation if oversized. | Neutral (preserves bcrypt cost 10). | Very Low (1 env var) | \$0 | **No** — empirically harmful on 4-core hardware; only set `<= physical cores` on larger hosts. |
| **2. Auth Flow / `bcrypt` Frequency Hygiene** | Ensure login/register never perform redundant bcrypt work (already 1 op each), `.lean()` on `refresh` `User.findById` (`authController.js:192`), rely on duplicate-key error instead of `User.exists` on `register`, and keep short-lived JWT + refresh rotation so clients rarely call `/login`. | **Preserves full security** (never weakens bcrypt cost `10` or timing behavior; duplicate-email status `409` unchanged). | Low | \$0 | **Optional low-hanging polish** — minor DB round-trip gain (`1–3 ms`), does **not** raise `/login` `bcrypt` throughput ceiling. |
| **3. Dedicated Worker Threads / Process Isolation for Auth** | Moving `bcrypt` to a bounded `worker_threads` pool (size `= physical cores - 1`) prevents auth bursts from stealing `libuv` I/O threads (`fs`, `dns`), or deploying `/api/auth/*` on its own service instance prevents auth CPU spikes from competing with public listing compression/CPU. | Neutral to Positive (isolates brute-force/login CPU blast radius from public browsing). | Medium (worker pool) to High (split service) | \$0 (workers) / +1 container (split service) | **Not yet** — `authLimiter` (`20/15m` per IP) already bounds abuse and public routes stayed `< 11 ms p95` even at 100 VU mixed load. |
| **4. Horizontal Scaling + Shared Rate Limiting & Sessions** | Linearly scales `bcrypt` capacity across `N` Node instances (`N * 4` physical cores); shared Redis store keeps `express-rate-limit` consistent across replicas (note: MongoDB `Session` is already shared!). | **Critical if scaling horizontally:** without shared rate-limit storage, `N` replicas multiply `authLimiter` brute-force allowance by `N`. | Medium-High (Redis + load balancer + cache invalidation pub/sub) | Redis + multi-instance hosting | **Defer until >1 Node replica is required** (per Phase 4 audit). |
| **5. Infrastructure Upgrades (Dedicated Multi-Core Server + Separate DB/Load-Gen)** | Moving off a 15W 4-core laptop to dedicated sustained-clock compute (e.g., 8+ physical cores, separated from MongoDB) eliminates thermal throttling and doubles/quadruples raw `bcrypt` capacity without code changes. | Neutral. | Low (deployment topology) | Cloud compute/DB tier | **Yes for realistic staging capacity tests; optional for initial low-traffic launch.** |

---

## 7. Recommended Optimization Order & Risks / Trade-Offs

1. **Keep Current Architecture + Enforce `authLimiter` (`20/15m`):** At EstateDesk's current single-instance stage, `authLimiter` protects `bcrypt` CPU against single-IP login floods while public browsing scales to `400+ RPS` at `< 35 ms p95`.
2. **Low-Risk Hygiene (If Desired Later):** Add `.lean()` to `User.findById` in `refresh` (`authController.js:192`), keep `UV_THREADPOOL_SIZE` unset (or strictly `<= physical CPU cores` on dedicated hosts), and consider splitting `apiLimiter` off `/api/auth/*` so general browsing bursts do not block login quotas (observed in Phase 4C).
3. **Separate Client, API, and DB Hosts Before Further High-VU Benchmarking:** Eliminates single-laptop thermal throttling and `7.84 GB` RAM contention.
4. **Horizontal Scaling + Redis Rate-Limit Store (Only When Traffic Justifies):** Scale API instances horizontally when sustained concurrent *login* traffic exceeds ~15–25 logins/sec on a single node.

**Key Risks & Trade-Offs:**
- **Never lower `bcrypt` work factor below `10`** to game benchmark numbers — doing so linearly weakens offline password cracking resistance.
- **Never uncap `UV_THREADPOOL_SIZE` blindly:** Oversubscribing past physical cores increases context switching, degrades `bcrypt` throughput (`11.18 -> 9.69 ops/s` measured), and can starve `libuv` file/DNS operations.
- **Do not cache password hashes or bypass `bcrypt` on `/login`:** Authentication correctness and timing safety take precedence over synthetic login RPS.

---

## 8. Proposed Validation Plan for Future Benchmarking

1. **Separate Host Topology:** Run `k6` from an external load generator, MongoDB on its own host/container, and Node.js on dedicated sustained-clock compute while recording CPU frequency / throttling state.
2. **Use Per-Endpoint `k6` Thresholds (Not Blended `p95` Alone):** Track `http_req_duration{endpoint:auth_login}` (`bcrypt` bound, e.g., `p95 < 500 ms` at target login arrival rate) separately from `http_req_duration{endpoint:properties_list}` / `stats` / `me` / `refresh` (`p95 < 100 ms`).
3. **Arrival-Rate Realistic Login Modeling:** Instead of looping tight `login -> logout` in 100 VUs (which simulates `100` concurrent users logging in simultaneously every ~0.5s — equivalent to thousands of active browser users!), model realistic **login arrival rates** (`constant-arrival-rate`, e.g., `5–20` logins/sec) alongside concurrent logged-in browsing (`GET /me` + `POST /refresh` + property reads).
4. **Verify Before/After Any Future Change:** Re-run `backend/tests/*.test.mjs` (`16/16`), `diag-auth`, `diag-mixed`, and `rate-limit.js` in `estatedesk_loadtest` with identical hardware conditions before promoting any tuning parameter.
