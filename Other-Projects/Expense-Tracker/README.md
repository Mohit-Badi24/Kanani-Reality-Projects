# Expense Tracker — Personal Income & Expense Ledger

A lightweight **Personal Expense Tracker** web application built with **Python Flask**, **SQLite**, and vanilla **HTML5 / CSS3 / JavaScript** with zero heavy frontend frameworks.

---

## 1. Project Overview

- **Project Name:** Expense Tracker (source folder: `expense_tracker`)
- **What It Does:** Tracks personal income and expense transactions, calculates total income, expenses, and net balance, and supports filtering by transaction type.
- **Problem It Solves:** Provides a fast, self-contained local ledger for tracking daily spending without external cloud accounts or complex tooling.
- **Intended Users:** Individuals looking for a simple local personal finance tracker or a clean Flask + SQLite CRUD starter.

---

## 2. Features

### Implemented Features
- **Add Income & Expense Transactions:** Stores `title`, positive `amount` (rounded to 2 decimals), `type` (`income`/`expense`), `category`, and ISO `date` (`YYYY-MM-DD`).
- **Live Summary API & Dashboard:** Computes `total_income`, `total_expense`, and `balance` directly via SQL aggregation.
- **Filterable Transaction History:** Lists transactions ordered by `date DESC, id DESC`, optionally filtered by `?type=income` or `?type=expense`.
- **Delete Transactions:** Removes entries by integer ID with `404` handling for missing records.
- **Server-Side Input Validation:** Validates required JSON body, non-empty title/category, positive numeric amount, allowed transaction type, and `YYYY-MM-DD` date format.
- **Automatic SQLite Initialization:** Creates the `transactions` table on startup via `init_db()`.

### Planned / Not Implemented
- Editing existing transactions (`PUT`/`PATCH`).
- Multi-user authentication and accounts.
- Monthly/category breakdown charts and CSV export.
- Automated unit/API tests.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.10+, Flask `>=3.0.0` |
| **Frontend** | HTML5 (`templates/index.html`), CSS3 (`static/css/style.css`), Vanilla JavaScript (`static/js/app.js`, native `fetch`) |
| **Database** | SQLite 3 (Python built-in `sqlite3`, stored in `expenses.db` at runtime) |

---

## 4. Architecture and Folder Structure

Single-process Flask app serving both the dashboard HTML template and JSON REST API endpoints backed by a local SQLite file.

```text
Other-Projects/Expense-Tracker/
├── static/
│   ├── css/style.css        # Responsive dashboard stylesheet
│   └── js/app.js            # Fetch-based UI logic & rendering
├── templates/
│   └── index.html           # Main dashboard HTML template
├── app.py                   # Flask app & REST API routes
├── database.py              # SQLite connection helper & schema init
├── requirements.txt         # Flask>=3.0.0
└── README.md
```

*(`expenses.db` and `__pycache__/` from the local workspace were intentionally excluded from Git; `expenses.db` is recreated automatically when running `app.py`.)*

---

## 5. Installation and Setup

### Prerequisites
- **Python** `3.10+` and `pip`

### Install Dependencies
```bash
cd Other-Projects/Expense-Tracker
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

### Environment Configuration
No environment variables or `.env` file are required.

### Database Setup
`database.py` runs `init_db()` automatically when `app.py` starts. To initialize manually without starting the server:
```bash
python database.py
```

### Startup Command
```bash
python app.py
```
The server starts at `http://127.0.0.1:5000` with `debug=True`.

---

## 6. Environment Variables

None required. The SQLite path (`expenses.db` relative to `database.py`), host (`127.0.0.1`), and port (`5000`) are configured directly in source.

---

## 7. Usage

Open `http://127.0.0.1:5000` in your browser to add, filter, review, and delete transactions.

### API Endpoints
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Serves the main dashboard (`index.html`) |
| `GET` | `/api/summary` | Returns `{ total_income, total_expense, balance }` |
| `GET` | `/api/transactions` | Lists transactions (optional `?type=income` or `?type=expense`) |
| `POST` | `/api/transactions` | Validates and adds a new transaction (`201`) |
| `DELETE` | `/api/transactions/<id>` | Deletes a transaction by ID (`200` / `404`) |

---

## 8. Testing

- No automated test suite is included in this project.
- Manual testing can be performed through the browser UI or HTTP requests against `/api/summary` and `/api/transactions`.

*Note: Runtime verification was not executed during repository packaging.*

---

## 9. Screenshots

No screenshots are included in this project directory.

---

## 10. Development Status and Future Improvements

- **Current Status:** Completed (Lightweight MVP).
- **Known Limitations:**
  - `app.py` runs Flask's built-in dev server with `debug=True` (not intended for direct public deployment).
  - No edit/update endpoint, authentication, CSRF protection, or pagination.
  - Local `expenses.db` file was excluded from Git to avoid committing personal sample records.
- **Future Improvements:** Add `PUT`/`PATCH` editing, CSV export, category charts, `pytest` API tests, and configurable host/debug settings via environment variables.

---

## 11. Author and License

- **GitHub Account:** [`Mohit-Badi24`](https://github.com/Mohit-Badi24) (`BADI MOHIT`)
- **License:** No license file has been added pending explicit owner approval.
