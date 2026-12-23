# Inventory Management API

A minimal **Express 5 + MongoDB / Mongoose 9** REST API prototype for managing product inventory records (`inventory-management` source folder).

---

## 1. Project Overview

- **Project Name:** Inventory Management API
- **What It Does:** Exposes CRUD REST endpoints under `/api/products` for creating, retrieving, updating, partially updating, and deleting products stored in MongoDB.
- **Problem It Solves:** Serves as a foundational backend API prototype demonstrating modular Express routing, controllers, middleware, and Mongoose models.
- **Intended Users:** Developers learning or prototyping Node.js + Express + MongoDB REST APIs.

---

## 2. Features

### Implemented Features
- **Product CRUD Endpoints (`/api/products`):** List all products, fetch by ID, create, full update (`PUT`), partial update (`PATCH`), and delete (`DELETE`).
- **Mongoose Product Schema (`models/product.js`):** Fields for `name` (required, 3–100 chars), `description`, `price` (required, `min: 0`), `category` (required), `brand`, `quantity` (required, `min: 1`), `instock` (boolean default `true`), `createdAt`, and `updatedAt`.
- **Middleware:** Request logger (`loggerMiddleware.js`), 404 handler (`notFoundMiddleware.js`), and centralized JSON error handler (`errorMiddleware.js`).

### Planned / Not Implemented
- Authentication, authorization, and CORS configuration.
- Dedicated request validation (e.g., Zod/Joi) and explicit error status codes (currently controller `catch` blocks return `500` even for validation/`CastError` issues).
- Search, filtering, sorting, and pagination.
- Automated tests.
- Frontend UI.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js (ES Modules), Express `5.3`, Dotenv `18.0` |
| **Database** | MongoDB, Mongoose `9.13` |
| **Frontend** | None (API only) |

---

## 4. Architecture and Folder Structure

Simple MVC-style Express backend without a separate service layer:

```text
Other-Projects/Inventory-Management-API/
├── config/
│   └── db.js                        # Mongoose connection helper (uses MONGO_URI)
├── controllers/
│   └── productController.js         # CRUD route handlers
├── middleware/
│   ├── errorMiddleware.js           # JSON error responder
│   ├── loggerMiddleware.js          # Logs HTTP method & originalUrl
│   └── notFoundMiddleware.js        # 404 JSON responder
├── models/
│   └── product.js                   # Mongoose Product schema
├── routes/
│   └── productRoutes.js             # /api/products router
├── .env.example                     # Added during repository staging (placeholder only)
├── package.json
├── server.js                        # Express server entry point
└── README.md
```

---

## 5. Installation and Setup

### Prerequisites
- **Node.js** `20+` and **npm**
- **MongoDB** running locally or a reachable MongoDB URI

### Install Dependencies
```bash
cd Other-Projects/Inventory-Management-API
npm install
```

### Environment Configuration
```bash
cp .env.example .env
```
Set `PORT` (defaults to `3000` in code) and `MONGO_URI` in `.env`.

### Database Setup & Seed
No migrations or seed scripts are included. Mongoose connects to `MONGO_URI` on startup.

### Startup Command
```bash
npm start
```

---

## 6. Environment Variables

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `PORT` | Express HTTP port (defaults to `3000`) | `3000` |
| `MONGO_URI` | MongoDB connection string (note: `MONGO_URI`, not `MONGODB_URI`) | `mongodb://127.0.0.1:27017/inventory_management` |

---

## 7. Usage

Base URL: `http://localhost:3000/api/products`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/products` | List all products |
| `GET` | `/api/products/:id` | Get a single product by MongoDB ID |
| `POST` | `/api/products` | Create a new product |
| `PUT` | `/api/products/:id` | Replace product fields (`name`, `description`, `price`, `category`, `brand`, `quantity`) |
| `PATCH` | `/api/products/:id` | Partially update a product |
| `DELETE` | `/api/products/:id` | Delete a product by ID |

---

## 8. Testing

- No automated tests are configured (`npm test` echoes `"Error: no test specified"` and exits `1`).
- Manual testing can be done using `curl`, Postman, or Thunder Client.

*Note: Server startup and endpoints were not executed during repository packaging.*

---

## 9. Screenshots

Not applicable (API-only project; no frontend or screenshots included).

---

## 10. Development Status and Future Improvements

- **Current Status:** Prototype / Incomplete — basic CRUD is present, with known code bugs identified during inspection.
- **Known Bugs & Limitations (Verified in Source):**
  1. **Unreachable Root Route (`server.js`):** `notFoundMiddleware` and `errorMiddleware` are registered at lines 22–24 *before* `app.use("/", ...)` at line 26 and a duplicate 404 handler at line 30 — so `GET /` returns `404` instead of `"Welcome to the Product API"`.
  2. **Schema Timestamp Typo (`models/product.js`):** Uses `timestamp: true` inside `createdAt`/`updatedAt` field configs instead of Mongoose's `{ timestamps: true }` schema option.
  3. **Zero Stock Disallowed (`models/product.js`):** `quantity` sets `min: 1`, preventing out-of-stock (`0`) items even though `instock` boolean exists.
  4. **Error Handling (`controllers/productController.js`):** Every handler catches errors and responds directly with HTTP `500` instead of forwarding to `errorMiddleware` with `400` for validation/`CastError` cases.
  5. **Mass Assignment on `PATCH`:** `partialUpdateProduct` passes raw `req.body` into `findByIdAndUpdate`.
  6. **No Auth / CORS / Tests.**
- **Future Improvements:** Fix middleware ordering, switch to `{ timestamps: true }`, allow `quantity >= 0`, add Zod validation, field allowlisting, proper HTTP error codes, authentication, and `node --test` / Supertest coverage.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No root license file has been added pending explicit owner approval (`package.json` lists default `"license": "ISC"`).
