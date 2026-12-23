# ContactHub — Contact Management Web Application

**ContactHub** (source folder: `contact-manager`) is a full-stack CRUD address book application built with **React 19**, **Vite 8**, **Tailwind CSS v4**, **Express 5**, and **MongoDB / Mongoose 9**. It allows users to add, browse, search, edit, categorize, favorite, and delete contacts through a clean responsive interface.

---

## 1. Project Overview

- **Project Name:** ContactHub (Contact Manager)
- **What It Does:** Stores and manages personal/work contacts in MongoDB with instant UI feedback, category tagging, favorites tracking, and client-side search.
- **Problem It Solves:** Provides a lightweight, searchable digital address book replacing scattered notes or spreadsheets.
- **Intended Users:** Individual users or learners looking for a simple, clean contact management web app (and a straightforward MERN CRUD reference).

---

## 2. Features

### Implemented Features
- **Full Contact CRUD:** Create (`POST`), list (`GET`), edit/update (`PATCH`), and delete (`DELETE`) contacts with confirmation dialog.
- **Contact Fields:** Full name (required), email address, phone number (required), street address, category (`family`, `friends`, `work`, `other` — required enum), and favorite boolean toggle.
- **Live Client-Side Search:** Filters displayed contacts by name as you type.
- **Summary KPI Cards:** Real-time counts for **Total Contacts** and **Favorites**.
- **Modal Create / Edit Form (`AddContact.jsx`):** Reused modal component with inline loading states and server error display.
- **Centralized Error Middleware:** Maps Mongoose `CastError` and `ValidationError` exceptions to HTTP `400` JSON responses.

### Planned / Not Implemented
- User authentication and per-user contact ownership.
- Server-side search, pagination, and category/favorites filter controls.
- Configurable frontend API URL via `.env` (`VITE_API_URL`) instead of the current hardcoded URL.
- Automated backend and frontend tests.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.3`, Vite `8.4`, Tailwind CSS `4.3` (`@tailwindcss/vite`), Axios `1.22`, Lucide React `1.90` |
| **Backend** | Node.js (ES Modules), Express `5.3`, CORS `2.8`, Dotenv `18.0` |
| **Database** | MongoDB, Mongoose `9.13` (timestamps enabled) |
| **Tooling** | ESLint `10` (frontend), `node --watch` (backend dev mode) |

---

## 4. Architecture and Folder Structure

Simple two-tier MERN architecture: a React SPA calls the Express REST API over Axios, which persists documents in MongoDB via Mongoose.

```text
ContactHub/
├── backend/
│   ├── src/
│   │   ├── config/db.js                 # Mongoose connection helper
│   │   ├── controllers/contactController.js
│   │   ├── middleware/errorMiddleware.js # CastError & ValidationError handling
│   │   ├── models/Contact.js            # Contact schema (timestamps: true)
│   │   └── routes/contactRoutes.js      # /api/contacts CRUD routes
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── server.js                        # Express entry point
├── frontend/
│   ├── public/                          # Default SVG favicon/icons
│   ├── src/
│   │   ├── assets/                      # Default Vite starter assets
│   │   ├── AddContact.jsx               # Modal create/edit contact form
│   │   ├── api.js                       # Axios instance (http://localhost:3000/api)
│   │   ├── App.css
│   │   ├── App.jsx                      # Main ContactHub UI, KPIs, search & list
│   │   ├── index.css
│   │   └── main.jsx
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## 5. Installation and Setup

### Prerequisites
- **Node.js** `20+` and **npm**
- **MongoDB** running locally or a reachable MongoDB URI

### Install Dependencies
```bash
cd ContactHub/backend
npm install

cd ../frontend
npm install
```

### Environment Configuration
```bash
cp ContactHub/backend/.env.example ContactHub/backend/.env
```
Set `PORT=3000` and your `MONGODB_URI` inside `backend/.env`. (Keeping `PORT=3000` is required unless you also update `frontend/src/api.js`.)

### Database Setup & Seed
No migrations or seed scripts are required. Mongoose connects to `MONGODB_URI` on startup and creates the `contacts` collection automatically when the first document is saved.

### Startup Commands
```bash
# Terminal 1 — Backend API (http://localhost:3000)
cd ContactHub/backend
npm run dev

# Terminal 2 — Frontend Dev Server (http://localhost:5173)
cd ContactHub/frontend
npm run dev
```

---

## 6. Environment Variables

### Backend (`backend/.env.example`)
| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `PORT` | Express server port | `3000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/contacthub` |

*(No frontend `.env.example` exists because `frontend/src/api.js` currently hardcodes `baseURL: "http://localhost:3000/api"`.)*

---

## 7. Usage

Open `http://localhost:5173` in your browser to add, search, edit, favorite, or delete contacts.

### API Endpoints (`/api/contacts`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/contacts` | Retrieve all contacts |
| `POST` | `/api/contacts` | Create a new contact |
| `PATCH` | `/api/contacts/:id` | Update fields of an existing contact |
| `DELETE` | `/api/contacts/:id` | Delete a contact by ID |

---

## 8. Testing

- **Backend:** No automated tests are configured (`backend/package.json` `test` script echoes `"Error: no test specified"` and exits `1`).
- **Frontend:** ESLint and build checks are available:
  ```bash
  cd ContactHub/frontend
  npm run lint
  npm run build
  ```

*Note: Tests and builds were not executed during repository packaging.*

---

## 9. Screenshots

No verified application screenshots are currently included. (`frontend/src/assets/hero.png`, `react.svg`, and `vite.svg` are Vite starter template files.)

---

## 10. Development Status and Future Improvements

- **Current Status:** Completed (Basic CRUD MVP).
- **Known Limitations:**
  - Hardcoded backend base URL (`http://localhost:3000/api`) in `frontend/src/api.js`.
  - No authentication, authorization, or per-user scoping; open `cors()` middleware.
  - Client-side search filters by `name` only (not phone, email, or category).
  - No dedicated category/favorite filter chips or pagination.
  - `contactController.js` passes `req.body` directly into `$set` on `PATCH` without field allowlisting.
- **Future Improvements:** Environment-based API URL, JWT authentication, input validation (Zod/Joi), field allowlisting, server-side search/filter/pagination, and automated integration tests.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No root license file has been added pending explicit owner approval (`backend/package.json` lists default `"license": "ISC"`).
