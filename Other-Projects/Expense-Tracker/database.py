"""
database.py - Database setup and connection helper for SQLite.
Handles connection pooling and initial table creation.
"""

import os
import sqlite3

# Define database file path relative to this file
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.path.join(BASE_DIR, "expenses.db")


def get_db_connection():
    """
    Creates and returns a connection to the SQLite database.
    Configures row_factory to sqlite3.Row so columns can be accessed by name.
    """
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """
    Initializes the database schema if the tables do not already exist.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    # Create the transactions table
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount > 0),
            type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
            category TEXT NOT NULL,
            date TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        """
    )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()
    print("Database initialized successfully.")
