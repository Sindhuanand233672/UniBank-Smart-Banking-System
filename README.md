# UniBank

A full-stack digital banking demo built with **React** and **Flask**. No real money is moved.

**Live demo:** _add your link here_

**Demo login:** `demo@unibank.com` / `Demo@123`

_The first load may take about a minute, because the free server wakes up._

## Features

- Sign in with JWT tokens (30-minute expiry), account lockout after 5 wrong passwords
- Deposit, withdraw and transfer money between UniBank accounts
- Every change is saved in a ledger with the balance after it
- Idempotency keys stop a double-click from paying twice
- Beneficiaries and bill payments (electricity, water, mobile, internet)
- **Spending categories**: transactions are tagged automatically, shown as a donut chart
- **Monthly budgets** with an alert at 80%
- **Savings goals**: move money in and out, with a progress bar
- **Statement download** as CSV for any date range
- 23 automated tests, including one for simultaneous withdrawals

## Tech stack

React, Recharts, Flask, SQLite, PyJWT, Werkzeug, unittest

## Run it on your computer

**Backend**
```
cd backend
python -m venv .venv
.venv\Scripts\activate        # Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
set SECRET_KEY=your-long-random-text   # Mac/Linux: export SECRET_KEY=...
python app.py
```

**Frontend**
```
cd frontend
npm install
npm start
```

**Tests**
```
cd backend
python -m unittest discover -s tests -v
```

## Settings (environment variables)

| Name | Where | Purpose |
|---|---|---|
| `SECRET_KEY` | backend | Signs login tokens. Use a long random value. |
| `FRONTEND_ORIGINS` | backend | Allowed website address for CORS |
| `DATABASE_PATH` | backend | Where the SQLite file is saved |
| `REACT_APP_API_URL` | frontend | Address of the backend |

## API

All routes start with `/api`. Routes marked 🔒 need `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Sign in, get a token |
| POST | `/auth/change-password` 🔒 | Change password, old tokens stop working |
| GET | `/dashboard` 🔒 | Balance, 30-day totals, recent activity |
| GET | `/transactions` 🔒 | Transaction list (`limit`, `offset`) |
| POST | `/transactions/deposit` 🔒 | Add money |
| POST | `/transactions/withdraw` 🔒 | Take out money |
| POST | `/transactions/transfer` 🔒 | Send money to an account |
| GET/POST/DELETE | `/beneficiaries` 🔒 | Saved contacts |
| GET/POST | `/payments` 🔒 | Bill payments |
| GET | `/analytics/spending` 🔒 | Spending by category |
| GET/PUT/DELETE | `/budgets` 🔒 | Monthly budgets |
| GET/POST/DELETE | `/goals` 🔒 | Savings goals |
| POST | `/goals/<id>/add` and `/withdraw` 🔒 | Move money in or out of a goal |
| GET | `/statement?from=&to=` 🔒 | Download a CSV statement |

## Design decisions

- **Money is stored as whole paise**, not decimals, so there are no rounding errors.
- **Transfers use one database transaction** (`BEGIN IMMEDIATE`): the sender is debited and the receiver credited together, or neither happens.
- **Idempotency keys** make retries safe.
- **The balance can never go below zero**, enforced by the database as well as the code.
- **Passwords are hashed**, and changing one invalidates old tokens.

## Known limits

- Logout only clears the token on the user's device (it expires on its own).
- Lockout is per account, not per IP address.
- SQLite is used for the demo. A production version would use PostgreSQL.
