# CareerPilot — Smart Placement & Job Application Tracker

**CareerPilot** (source folder: `career-pilot`) is a full-stack placement and job search workspace built for students and freshers. It pairs a **React 19 + Vite 6 + Tailwind CSS v4** interface with an authenticated **Express 4 + MongoDB/Mongoose 8** REST API validated with **Zod**.

---

## 1. Project Overview

- **Project Name:** CareerPilot
- **What It Does:** Centralizes job applications, interview schedules, company research notes, interview prep questions, skills progress, follow-up tasks, and conversion analytics in one personal workspace.
- **Problem It Solves:** Replaces fragmented spreadsheets, bookmarks, and notes during campus placements and job hunts with structured status pipelines, reminders, and analytics.
- **Intended Users:** College students, fresh graduates, and active job seekers managing their own application pipelines.

---

## 2. Features

### Completed / Implemented Features
- **Authentication & Per-User Data Isolation:** Registration, login, logout, `bcryptjs` password hashing, JWT bearer tokens, protected frontend routes, and ownership checks on every collection.
- **Dashboard & Analytics:** Real-time KPI cards, 4 Recharts charts (Applications Over Time, By Status, Monthly Performance, By Job Type), upcoming interviews, pending/overdue tasks, and recent activity feed.
- **Job Application Pipeline (Table + Kanban):** Full CRUD, search, multi-filter (status, employment type, work mode, date range), sorting, pagination, slide-over detail drawer, and drag-and-drop Kanban board (`Wishlist`, `Applied`, `Assessment`, `Interview`, `Shortlisted`, `Offered`, `Rejected`, `Withdrawn`).
- **Interview Management:** Linked interviews (`Technical`, `HR`, `Managerial`, `Online Assessment`), meeting links, prep notes, statuses, feedback, and Upcoming/Past filtering.
- **Company Research Dossiers:** Industry, size, links, notes, recruiter contacts, application counts, and external LinkedIn/Google search links.
- **Interview Prep Workspace:** Categorized Q&A tracker (`Technical`, `HR`, `DSA`, `Project`, `FAQ`, custom) with difficulty tags, answer notes, and completion progress.
- **Skills Tracker:** Proficiency sliders, categories, target dates, resource links, and completion tracking.
- **Tasks & Reminders:** Overdue, Upcoming, and Completed tabs with priorities and optional links to job applications.
- **Reports & CSV Exports:** Conversion metrics (interview & offer rates), date-range filtering, breakdowns, and authenticated CSV downloads.
- **Profile, Theme & Command Palette:** Education/career profile, light/dark/system theme, password updates, and `Ctrl+K` / `Cmd+K` quick navigation.

### Planned / Not Implemented
- External company enrichment APIs (e.g., Clearbit/Crunchbase).
- Server-side JWT revocation blocklist on logout.
- Automated email/push notifications for upcoming interviews and overdue tasks.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.0`, Vite `6.1`, React Router DOM `7.1`, Tailwind CSS `4.0` (`@tailwindcss/vite`), Recharts `2.15`, Axios `1.7`, Lucide React `0.474` |
| **Backend** | Node.js (ES Modules), Express `4.21`, `bcryptjs`, `jsonwebtoken`, `zod` `3.24`, `helmet` `8.0`, `cors`, `morgan`, `dotenv` |
| **Database** | MongoDB with Mongoose `8.9` |
| **Testing & Tooling** | Node.js built-in test runner (`node --test`), Supertest `7.0`, ESLint `9`, `nodemon` |

See [`PLUGIN_USAGE.md`](./PLUGIN_USAGE.md) for the actual AI/MCP tool usage log recorded during development.

---

## 4. Architecture and Folder Structure

```text
Other-Projects/CareerPilot/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment validation & MongoDB connection
│   │   ├── controllers/     # Auth, apps, interviews, companies, prep, skills, tasks, dashboard, reports, profile
│   │   ├── middleware/      # JWT auth, Zod validator, error handler
│   │   ├── models/          # 7 Mongoose models (User, Application, Interview, Company, Skill, Task, PreparationQuestion)
│   │   ├── routes/          # 10 Express routers
│   │   ├── utils/           # AppError, asyncHandler, CSV helper, seed.js
│   │   ├── validators/      # Zod schemas
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/api.test.js    # Integration tests (Node --test + Supertest)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios instance with JWT & 401 handling
│   │   ├── components/      # Layout, CommandPalette, UI kit, Charts
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext
│   │   ├── pages/           # 11 pages (Login, Register, Dashboard, Applications, Interviews, Companies, Prep, Skills, Tasks, Reports, Profile)
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── .gitignore
├── PLUGIN_USAGE.md
└── README.md
```

---

## 5. Installation and Setup

### Prerequisites
- **Node.js** `20+` and **npm** `10+`
- **MongoDB** running locally (`mongodb://127.0.0.1:27017`) or a valid `MONGODB_URI`

### Install Dependencies & Configure Environment
```bash
cd Other-Projects/CareerPilot/backend
npm install
cp .env.example .env

cd ../frontend
npm install
cp .env.example .env
```
Update `JWT_SECRET` in `backend/.env` with a strong random secret.

### Optional Seed Script
Seed a sample demo student account (`alex.student@careerpilot.dev` / `DemoPass123!`):
```bash
cd Other-Projects/CareerPilot/backend
npm run seed
```

### Startup Commands
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd Other-Projects/CareerPilot/backend
npm run dev

# Terminal 2 — Frontend Dev Server (http://localhost:5173)
cd Other-Projects/CareerPilot/frontend
npm run dev
```

---

## 6. Environment Variables

### Backend (`backend/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP port | `5000` |
| `NODE_ENV` | Runtime mode | `development` |
| `MONGODB_URI` | Application MongoDB URI | `mongodb://127.0.0.1:27017/career_pilot` |
| `MONGODB_TEST_URI` | Isolated test MongoDB URI | `mongodb://127.0.0.1:27017/career_pilot_test` |
| `JWT_SECRET` | Secret signing JWT tokens | `replace_with_a_long_random_secret_in_production` |
| `JWT_EXPIRES_IN` | JWT lifetime | `7d` |
| `CORS_ORIGIN` | Comma-separated allowed origins | `http://localhost:5173,http://127.0.0.1:5173` |

### Frontend (`frontend/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Backend API base URL | `http://localhost:5000/api` |

---

## 7. Usage

Open `http://localhost:5173`, register a new account (or sign in using the seeded demo credentials), and navigate across the 11 pages or press `Ctrl+K` / `Cmd+K`.

### API Base URL: `http://localhost:5000/api`
All endpoints except `/health`, `/auth/register`, and `/auth/login` require `Authorization: Bearer <token>`:
- **Auth & Profile:** `GET /health`, `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /profile`, `PUT /profile`, `PATCH /profile/password`
- **Dashboard & Reports:** `GET /dashboard`, `GET /reports`, `GET /reports/export/applications`, `GET /reports/export/summary`
- **Resources:** `/applications` (`PATCH /:id/status` for Kanban), `/interviews`, `/companies`, `/prep`, `/skills`, `/tasks`

---

## 8. Testing

### Available Commands
```bash
# Backend lint & integration tests (requires MongoDB)
cd Other-Projects/CareerPilot/backend
npm run lint
npm test

# Frontend lint & build
cd Other-Projects/CareerPilot/frontend
npm run lint
npm run build
```

### Prior Verified Results (From Original Project README)
The original `career-pilot/README.md` documented:
- `tests/api.test.js`: 8/8 integration tests passing against `career_pilot_test`.
- Frontend production build and ESLint passed with 0 errors.

*Note: Tests and builds were not re-executed during repository packaging.*

---

## 9. Screenshots

No screenshots are included in this project directory.

---

## 10. Development Status and Future Improvements

- **Current Status:** Completed (MVP).
- **Known Limitations:** Stateless JWT logout without server-side revocation blocklist; no email/push reminder delivery; no paid third-party company enrichment APIs.
- **Future Improvements:** Token revocation/refresh rotation, scheduled email reminders, resume version tracking, and CI test automation.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No license file has been added pending explicit owner approval.
