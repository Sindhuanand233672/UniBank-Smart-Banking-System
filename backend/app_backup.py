from flask import Flask, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

balance = 5000

transactions = []

# CHECK BALANCE

@app.route("/balance")
def get_balance():

    pin = request.args.get("pin")







    if pin == "1234":

        return jsonify({
            "balance": balance
        })

    return jsonify({
        "message": "Invalid PIN"
    })

# DEPOSIT

@app.route("/deposit", methods=["POST"])
def deposit_money():

    global balance

    amount = float(
        request.args.get("amount")
    )

    balance += amount

    transactions.append({
        "type": "Deposit",
        "amount": amount
    })

    return jsonify({
        "message": "Deposited Successfully"
    })

# WITHDRAW

@app.route("/withdraw", methods=["POST"])
def withdraw_money():

    global balance

    amount = float(
        request.args.get("amount")
    )

    pin = request.args.get("pin")

    if pin != "1234":

        return jsonify({
            "message": "Invalid PIN"
        })

    if amount > balance:

        return jsonify({
            "message": "Insufficient Balance"
        })

    balance -= amount

    transactions.append({
        "type": "Withdraw",
        "amount": amount
    })

    return jsonify({
        "message": "Withdraw Successful"
    })

# TRANSFER

@app.route("/transfer", methods=["POST"])
def transfer_money():

    global balance

    amount = float(
        request.args.get("amount")
    )

    receiver = request.args.get("receiver")

    if amount > balance:

        return jsonify({
            "message": "Insufficient Balance"
        })

    balance -= amount

    transactions.append({
        "type": "Transfer",
        "amount": amount,
        "receiver": receiver
    })

    return jsonify({
        "message": "Transfer Successful"
    })

# TRANSACTIONS

@app.route("/transactions")
def get_transactions():

    return jsonify(transactions)

if __name__ == "__main__":

    app.run(debug=True)