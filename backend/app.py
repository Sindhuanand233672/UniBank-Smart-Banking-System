from flask import Flask, request, jsonify
from flask_cors import CORS
import sqlite3
from datetime import datetime

app = Flask(__name__)
CORS(app)

DATABASE = "bank.db"

TRANSACTION_PIN = "7777"
def get_valid_amount():
    amount = request.args.get("amount")

    if amount is None or amount.strip() == "":
        return None

    try:
        amount = float(amount)
    except ValueError:
        return None

    if amount <= 0:
        return None

    return amount


# ================= DATABASE =================

def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def initialize_database():
    conn = get_db_connection()

    # User table
    conn.execute("""
        CREATE TABLE IF NOT EXISTS user (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            balance REAL NOT NULL
        )
    """)

    # Transactions table
    conn.execute("""
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            amount REAL NOT NULL,
            receiver TEXT,
            date_time TEXT
        )
    """)

    # Add date_time column to existing database if it doesn't exist
    columns = conn.execute(
        "PRAGMA table_info(transactions)"
    ).fetchall()

    column_names = [column["name"] for column in columns]

    if "date_time" not in column_names:
        conn.execute(
            "ALTER TABLE transactions ADD COLUMN date_time TEXT"
        )

    # Create default user only if one doesn't exist
    user = conn.execute(
        "SELECT * FROM user WHERE id = 1"
    ).fetchone()

    if user is None:
        conn.execute(
            "INSERT INTO user (id, name, balance) VALUES (?, ?, ?)",
            (1, "Sindhu", 5000)
        )

    conn.commit()
    conn.close()


# Create database/tables when backend starts
initialize_database()


# ================= CHECK BALANCE =================

@app.route("/balance")
def get_balance():

    pin = request.args.get("pin")

    if pin != TRANSACTION_PIN:
        return jsonify({
            "message": "Invalid PIN"
        }), 401

    conn = get_db_connection()

    user = conn.execute(
        "SELECT balance FROM user WHERE id = 1"
    ).fetchone()

    conn.close()

    return jsonify({
        "balance": user["balance"]
    })


# ================= DEPOSIT =================

@app.route("/deposit", methods=["POST"])
def deposit_money():

    amount = get_valid_amount()

    if amount is None:
        return jsonify({
            "message": "Invalid amount. Enter a value greater than ₹0."
        }), 400

    conn = get_db_connection()

    # Update balance
    conn.execute(
        "UPDATE user SET balance = balance + ? WHERE id = 1",
        (amount,)
    )

    # Save transaction with date and time
    date_time = datetime.now().strftime("%d-%m-%Y %I:%M %p")

    conn.execute(
        """
        INSERT INTO transactions
        (type, amount, receiver, date_time)
        VALUES (?, ?, ?, ?)
        """,
        ("Deposit", amount, None, date_time)
    )

    conn.commit()
    conn.close()

    return jsonify({
        "message": "Deposited Successfully"
    })


# ================= WITHDRAW =================

@app.route("/withdraw", methods=["POST"])
def withdraw_money():

    amount = get_valid_amount()

    if amount is None:
        return jsonify({
            "message": "Invalid amount. Enter a value greater than ₹0."
        }), 400

    pin = request.args.get("pin")

    if pin != TRANSACTION_PIN:
        return jsonify({
            "message": "Invalid PIN"
        }), 401

    conn = get_db_connection()

    user = conn.execute(
        "SELECT balance FROM user WHERE id = 1"
    ).fetchone()

    balance = user["balance"]

    if amount > balance:
        conn.close()

        return jsonify({
            "message": "Insufficient Balance"
        }), 400

    # Update balance
    conn.execute(
        "UPDATE user SET balance = balance - ? WHERE id = 1",
        (amount,)
    )

    # Save transaction with date and time
    date_time = datetime.now().strftime("%d-%m-%Y %I:%M %p")

    conn.execute(
        """
        INSERT INTO transactions
        (type, amount, receiver, date_time)
        VALUES (?, ?, ?, ?)
        """,
        ("Withdraw", amount, None, date_time)
    )

    conn.commit()
    conn.close()

    return jsonify({
        "message": "Withdraw Successful"
    })


# ================= TRANSFER =================

@app.route("/transfer", methods=["POST"])
def transfer_money():

    amount = get_valid_amount()

    if amount is None:
        return jsonify({
            "message": "Invalid amount. Enter a value greater than ₹0."
        }), 400

    receiver = request.args.get("receiver")

    if not receiver or receiver.strip() == "":
        return jsonify({
            "message": "Receiver account number is required."
        }), 400

    conn = get_db_connection()

    conn = get_db_connection()

    user = conn.execute(
        "SELECT balance FROM user WHERE id = 1"
    ).fetchone()

    balance = user["balance"]

    if amount > balance:
        conn.close()

        return jsonify({
            "message": "Insufficient Balance"
        }), 400

    # Update balance
    conn.execute(
        "UPDATE user SET balance = balance - ? WHERE id = 1",
        (amount,)
    )

    # Save transaction with date and time
    date_time = datetime.now().strftime("%d-%m-%Y %I:%M %p")

    conn.execute(
        """
        INSERT INTO transactions
        (type, amount, receiver, date_time)
        VALUES (?, ?, ?, ?)
        """,
        ("Transfer", amount, receiver, date_time)
    )

    conn.commit()
    conn.close()

    return jsonify({
        "message": "Transfer Successful"
    })

# ================= PAYMENTS =================

@app.route("/payment", methods=["POST"])
def make_payment():

    payment_type = request.args.get("type")

    amount = get_valid_amount()

    if amount is None:
        return jsonify({
            "message": "Invalid amount. Enter a value greater than ₹0."
        }), 400

    receiver = request.args.get("receiver")

    if not receiver or receiver.strip() == "":
        return jsonify({
            "message": "Receiver/UPI ID is required."
        }), 400

    if not payment_type:
        return jsonify({
            "message": "Payment type is required"
        }), 400

    if not payment_type:
        return jsonify({
            "message": "Payment type is required"
        }), 400

    if amount <= 0:
        return jsonify({
            "message": "Invalid amount"
        }), 400

    conn = get_db_connection()

    user = conn.execute(
        "SELECT balance FROM user WHERE id = 1"
    ).fetchone()

    balance = user["balance"]

    if amount > balance:
        conn.close()

        return jsonify({
            "message": "Insufficient Balance"
        }), 400

    # Update balance
    conn.execute(
        "UPDATE user SET balance = balance - ? WHERE id = 1",
        (amount,)
    )

    # Save payment with date and time
    date_time = datetime.now().strftime("%d-%m-%Y %I:%M %p")

    conn.execute(
        """
        INSERT INTO transactions
        (type, amount, receiver, date_time)
        VALUES (?, ?, ?, ?)
        """,
        (payment_type, amount, receiver, date_time)
    )

    conn.commit()
    conn.close()

    return jsonify({
        "message": f"{payment_type} successful"
    })

# ================= TRANSACTIONS =================

@app.route("/transactions")
def get_transactions():

    conn = get_db_connection()

    transactions = conn.execute(
        """
        SELECT id, type, amount, receiver, date_time
FROM transactions
ORDER BY id DESC
        """
    ).fetchall()

    conn.close()

    return jsonify([
        dict(transaction)
        for transaction in transactions
    ])


# ================= RUN SERVER =================

if __name__ == "__main__":
    app.run(debug=True)