# EstateDesk Load Tests (`k6`)

Reproducible load-testing suite targeting an **isolated test database (`estatedesk_loadtest`)** and local test server port (`5055` / `5056`). Never run these scripts against production or the normal development database.

## Prerequisites

- **Node.js** `v22+`
- **MongoDB** local instance running on `127.0.0.1:27017`
- **k6** CLI (`winget install GrafanaLabs.k6`)

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `BASE_URL` | `http://127.0.0.1:5055` | Target isolated EstateDesk API base URL |
| `ORIGIN` | `http://localhost:5173` | Trusted `Origin` header matching `CLIENT_URL` |
| `LOADTEST_MONGODB_URI` | `mongodb://127.0.0.1:27017/estatedesk_loadtest` | Isolated DB URI (must include `loadtest`) |
| `TEST_USER_EMAIL_PREFIX` | `loadtest.user` | Prefix for seeded test buyer accounts |
| `TEST_USER_EMAIL_DOMAIN` | `estatedesk.test` | Domain for seeded test buyer accounts |
| `TEST_USER_COUNT` | `10` | Pool size of synthetic user accounts |
| `TEST_USER_PASSWORD` | `LoadTestUser#2026!` | Password for synthetic test user accounts |
| `TEST_ADMIN_EMAIL` | `loadtest.admin@estatedesk.test` | Synthetic test admin account |
| `TEST_ADMIN_PASSWORD` | `LoadTestAdmin#2026!` | Password for synthetic test admin account |
| `VUS` | `10` | Virtual users for single-level stage runs |
| `RAMP_UP` / `HOLD` / `RAMP_DOWN` | `3s` / `10s` / `2s` | Stage durations |
| `STAGE_MODE` | *(unset)* | Set `progressive` to run `5->10->25->50->100` VUs in one k6 run |

## Quick Usage

1. Seed isolated dataset (`2,500` properties + `11` synthetic users):
   ```powershell
   node load-tests/seed-loadtest-db.mjs
   ```
2. Run the full automated suite (isolated server, telemetry, progressive `5/10/25/50/100` VUs, cache comparison, rate-limit verification):
   ```powershell
   node load-tests/run-benchmarks.mjs
   ```
3. Or run individual `k6` scripts manually against a running isolated test server:
   ```powershell
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=25 load-tests/properties-list.js
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=25 load-tests/property-details.js
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=25 load-tests/property-search.js
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=25 load-tests/property-stats.js
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=10 load-tests/auth-lifecycle.js
   k6 run -e BASE_URL=http://127.0.0.1:5055 -e VUS=25 load-tests/mixed-traffic.js
   k6 run -e BASE_URL=http://127.0.0.1:5056 load-tests/rate-limit.js
   ```
4. Clean ephemeral test records (or `--drop` to remove `estatedesk_loadtest`):
   ```powershell
   node load-tests/cleanup-loadtest-db.mjs
   ```
