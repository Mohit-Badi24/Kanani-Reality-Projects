"""
app.py - Main Flask Application for Personal Expense Tracker.
Provides RESTful API endpoints for transactions and summary data,
as well as serving the frontend web page.
"""

from datetime import datetime
from flask import Flask, jsonify, render_template, request
from database import get_db_connection, init_db

app = Flask(__name__)

# Ensure tables are created when the app starts
init_db()


@app.route("/")
def index():
    """Serve the single-page application dashboard."""
    return render_template("index.html")


@app.route("/api/summary", methods=["GET"])
def get_summary():
    """
    Calculate and return total income, total expenses, and current balance.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
        SELECT
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expense
        FROM transactions;
    """
    cursor.execute(query)
    row = cursor.fetchone()
    conn.close()

    total_income = round(row["total_income"], 2)
    total_expense = round(row["total_expense"], 2)
    balance = round(total_income - total_expense, 2)

    return jsonify({
        "total_income": total_income,
        "total_expense": total_expense,
        "balance": balance
    }), 200


@app.route("/api/transactions", methods=["GET"])
def get_transactions():
    """
    Retrieve all transactions, ordered chronologically by date descending.
    Optionally filter by type ('income' or 'expense').
    """
    filter_type = request.args.get("type", "").strip().lower()

    conn = get_db_connection()
    cursor = conn.cursor()

    if filter_type in ("income", "expense"):
        cursor.execute(
            """
            SELECT id, title, amount, type, category, date, created_at
            FROM transactions
            WHERE type = ?
            ORDER BY date DESC, id DESC
            """,
            (filter_type,)
        )
    else:
        cursor.execute(
            """
            SELECT id, title, amount, type, category, date, created_at
            FROM transactions
            ORDER BY date DESC, id DESC
            """
        )

    rows = cursor.fetchall()
    conn.close()

    transactions = [dict(row) for row in rows]
    return jsonify(transactions), 200


@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    """
    Validate and store a new income or expense transaction.
    Expected JSON payload:
    {
        "title": "Grocery Shopping",
        "amount": 45.50,
        "type": "expense",       # "income" or "expense"
        "category": "Food & Dining",
        "date": "2026-11-17"
    }
    """
    data = request.get_json()
    if not data:
        return jsonify({"error": "Invalid request. JSON body is required."}), 400

    title = data.get("title", "").strip()
    raw_amount = data.get("amount")
    trans_type = data.get("type", "").strip().lower()
    category = data.get("category", "").strip()
    date_str = data.get("date", "").strip()

    # Field validations
    if not title:
        return jsonify({"error": "Title/description is required."}), 400

    try:
        amount = float(raw_amount)
        if amount <= 0:
            return jsonify({"error": "Amount must be greater than zero."}), 400
        amount = round(amount, 2)
    except (TypeError, ValueError):
        return jsonify({"error": "Amount must be a valid positive number."}), 400

    if trans_type not in ("income", "expense"):
        return jsonify({"error": "Type must be either 'income' or 'expense'."}), 400

    if not category:
        return jsonify({"error": "Category is required."}), 400

    if not date_str:
        return jsonify({"error": "Date is required."}), 400

    try:
        # Validate ISO date format YYYY-MM-DD
        datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError:
        return jsonify({"error": "Invalid date format. Expected YYYY-MM-DD."}), 400

    # Insert into database
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        INSERT INTO transactions (title, amount, type, category, date)
        VALUES (?, ?, ?, ?, ?)
        """,
        (title, amount, trans_type, category, date_str)
    )
    new_id = cursor.lastrowid
    conn.commit()

    # Fetch newly inserted transaction
    cursor.execute("SELECT * FROM transactions WHERE id = ?", (new_id,))
    new_transaction = dict(cursor.fetchone())
    conn.close()

    return jsonify({
        "success": True,
        "message": "Transaction added successfully.",
        "transaction": new_transaction
    }), 201


@app.route("/api/transactions/<int:transaction_id>", methods=["DELETE"])
def delete_transaction(transaction_id):
    """
    Delete a transaction by its unique ID.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM transactions WHERE id = ?", (transaction_id,))
    existing = cursor.fetchone()

    if not existing:
        conn.close()
        return jsonify({"error": "Transaction not found."}), 404

    cursor.execute("DELETE FROM transactions WHERE id = ?", (transaction_id,))
    conn.commit()
    conn.close()

    return jsonify({
        "success": True,
        "message": f"Transaction #{transaction_id} deleted successfully."
    }), 200


if __name__ == "__main__":
    # Run development server
    app.run(host="127.0.0.1", port=5000, debug=True)
