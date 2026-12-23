"""UniBank API (demo banking backend).

Highlights
- JWT access tokens with expiry (no in-memory token dict)
- Money stored as integer paise; CHECK constraint prevents negative balances
- Every balance change writes a ledger row with balance_after
- Transfers between UniBank accounts debit the sender AND credit the receiver
  inside one database transaction
- Idempotency-Key header makes retries / double-clicks safe
- Login lockout after repeated failures; password change revokes old tokens
"""
import csv
import io
import logging
import os
import re
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from functools import wraps

import jwt
from flask import Flask, Response, g, jsonify, request
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)

# ---------------- CONFIG ----------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.getenv('DATABASE_PATH', os.path.join(BASE_DIR, 'unibank.db'))

SECRET_KEY = os.getenv('SECRET_KEY')
if not SECRET_KEY:
    SECRET_KEY = 'dev-only-secret-change-me-in-production-0123456789'
    logging.warning('SECRET_KEY is not set. Using an insecure development key.')

TOKEN_TTL_MINUTES = int(os.getenv('TOKEN_TTL_MINUTES', '30'))
MAX_FAILED_LOGINS = 5
LOCK_MINUTES = 15
MAX_AMOUNT = Decimal('10000000')  # Rs 1 crore per transaction

FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        'FRONTEND_ORIGINS',
        'http://localhost:3000,http://127.0.0.1:3000'
    ).split(',')
    if origin.strip()
]
CORS(
    app,
    resources={r'/api/*': {'origins': FRONTEND_ORIGINS}},
    allow_headers=['Content-Type', 'Authorization', 'Idempotency-Key']
)

PAYMENT_CATEGORIES = {
    'Electricity': 'Electricity bill',
    'Water': 'Water bill',
    'Mobile Recharge': 'Mobile recharge',
    'Internet': 'Internet bill'
}

BUDGET_CATEGORIES = [
    'Food', 'Shopping', 'Housing', 'Bills', 'Travel',
    'Entertainment', 'Health', 'Education', 'Cash', 'Other'
]

# First matching keyword wins. Credits are 'Income', transfers are 'Transfers'.
CATEGORY_RULES = [
    ('Cash', ['cash withdrawal', 'atm']),
    ('Food', ['swiggy', 'zomato', 'dining', 'coffee', 'cafe', 'restaurant',
              'grocer', 'bigbasket', 'food']),
    ('Shopping', ['myntra', 'amazon', 'flipkart', 'shopping', 'mall']),
    ('Housing', ['rent', 'maintenance']),
    ('Bills', ['bill', 'electricity', 'water', 'recharge', 'internet',
               'broadband', 'bescom', 'airtel', 'jio']),
    ('Travel', ['uber', 'ola', 'metro', 'irctc', 'flight', 'fuel', 'petrol']),
    ('Entertainment', ['netflix', 'spotify', 'movie', 'prime']),
    ('Health', ['pharmacy', 'hospital', 'doctor', 'medical']),
    ('Education', ['tuition', 'course', 'college', 'fees', 'book']),
]


def categorize(description, kind):
    text = str(description or '').lower()
    if text.startswith('transfer'):
        return 'Transfers'
    if kind == 'Credit':
        return 'Income'
    for category, words in CATEGORY_RULES:
        if any(word in text for word in words):
            return category
    return 'Other'


EMAIL_RE = re.compile(r'[^@\s]+@[^@\s]+\.[^@\s]+')
SESSION_MESSAGE = 'Your session has expired. Please sign in again.'
# Used so a login for an unknown email takes as long as a real one.
DUMMY_HASH = generate_password_hash('not-a-real-password')


# ---------------- ERRORS ----------------

class ApiError(Exception):
    """A business-rule error that becomes a JSON response.

    Raising inside `with transaction():` rolls the transaction back.
    """

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


@app.errorhandler(ApiError)
def handle_api_error(error):
    return jsonify({'message': error.message}), error.status


@app.errorhandler(404)
def handle_404(_error):
    return jsonify({'message': 'Resource not found.'}), 404


@app.errorhandler(405)
def handle_405(_error):
    return jsonify({'message': 'Method not allowed.'}), 405


@app.errorhandler(500)
def handle_500(_error):
    return jsonify({'message': 'Something went wrong on our side.'}), 500


@app.after_request
def add_security_headers(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Cache-Control'] = 'no-store'
    return response


# ---------------- DATABASE ----------------

def db():
    if 'db' not in g:
        # isolation_level=None -> autocommit; we open/commit transactions
        # explicitly so the locking behaviour is visible in the code.
        conn = sqlite3.connect(DATABASE, timeout=15, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys = ON')
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(_error=None):
    conn = g.pop('db', None)
    if conn is not None:
        conn.close()


@contextmanager
def transaction():
    """BEGIN IMMEDIATE takes SQLite's write lock up front, so two concurrent
    requests cannot both read the same balance and then both update it."""
    conn = db()
    conn.execute('BEGIN IMMEDIATE')
    try:
        yield conn
    except BaseException:
        conn.execute('ROLLBACK')
        raise
    else:
        conn.execute('COMMIT')


SCHEMA = '''
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    account_number TEXT NOT NULL UNIQUE,
    balance_paise INTEGER NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL CHECK (kind IN ('Credit', 'Debit')),
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    balance_after_paise INTEGER NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    reference TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'Completed',
    idempotency_key TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
ON transactions(user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency
ON transactions(user_id, idempotency_key)
WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS beneficiaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, account_number)
);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_user ON beneficiaries(user_id);

CREATE TABLE IF NOT EXISTS bill_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    category TEXT NOT NULL,
    provider TEXT NOT NULL,
    customer_reference TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    transaction_id INTEGER NOT NULL REFERENCES transactions(id),
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bill_payments_user_date
ON bill_payments(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    category TEXT NOT NULL,
    limit_paise INTEGER NOT NULL CHECK (limit_paise > 0),
    created_at TEXT NOT NULL,
    UNIQUE(user_id, category)
);

CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    target_paise INTEGER NOT NULL CHECK (target_paise > 0),
    saved_paise INTEGER NOT NULL DEFAULT 0 CHECK (saved_paise >= 0),
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);
'''


def now_utc():
    return datetime.now(timezone.utc)


def iso(moment):
    return moment.isoformat(timespec='seconds')


def seed_account(conn, name, email, password, account_number, entries):
    """Create a user whose ledger is complete: sum(credits) - sum(debits)
    equals the balance. `entries` are oldest-first tuples of
    (kind, amount_paise, description, reference, days_ago)."""
    created = iso(now_utc() - timedelta(days=max(e[4] for e in entries)))
    cur = conn.execute('''
        INSERT INTO users(full_name, email, password_hash, account_number,
                          balance_paise, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
    ''', (name, email, generate_password_hash(password),
          account_number, created))
    user_id = cur.lastrowid

    balance = 0
    for kind, amount, description, reference, days_ago in entries:
        balance += amount if kind == 'Credit' else -amount
        conn.execute('''
            INSERT INTO transactions(user_id, kind, amount_paise,
                balance_after_paise, description, category, reference,
                status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed', ?)
        ''', (user_id, kind, amount, balance, description,
              categorize(description, kind), reference,
              iso(now_utc() - timedelta(days=days_ago))))

    conn.execute('UPDATE users SET balance_paise = ? WHERE id = ?',
                 (balance, user_id))


def initialize_database():
    os.makedirs(os.path.dirname(DATABASE) or '.', exist_ok=True)
    conn = sqlite3.connect(DATABASE, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON')

    existing = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
    ).fetchone()
    if existing:
        columns = {r['name'] for r in conn.execute('PRAGMA table_info(users)')}
        if 'token_version' not in columns:
            conn.close()
            raise RuntimeError(
                'Old database schema detected. This is a demo database: '
                f'delete {DATABASE} and start the server again.'
            )

    conn.executescript(SCHEMA)

    # Older databases have no category column: add it and fill it in.
    tx_columns = {r['name'] for r in conn.execute('PRAGMA table_info(transactions)')}
    if 'category' not in tx_columns:
        conn.execute(
            "ALTER TABLE transactions ADD COLUMN category TEXT NOT NULL DEFAULT 'Other'"
        )
        for row in conn.execute(
            'SELECT id, kind, description FROM transactions'
        ).fetchall():
            conn.execute(
                'UPDATE transactions SET category = ? WHERE id = ?',
                (categorize(row['description'], row['kind']), row['id'])
            )

    conn.execute('BEGIN IMMEDIATE')
    if not conn.execute('SELECT 1 FROM users WHERE email = ?',
                        ('demo@unibank.com',)).fetchone():
        # Dates are relative to "today", so the dashboard is never empty.
        seed_account(
            conn, 'Sindhu Anand', 'demo@unibank.com', 'Demo@123',
            '204877100123',
            [
                ('Credit', 12029800, 'Opening balance', 'UBK-OPN-001', 45),
                ('Credit', 850000, 'Monthly salary · Edutainer',
                 'UBK-SAL-001', 19),
                ('Debit', 249900, 'Online shopping · Myntra',
                 'UBK-SHP-002', 17),
                ('Debit', 125000, 'Rent payment · Home', 'UBK-REN-003', 15),
                ('Debit', 45000, 'Dining · Third Wave Coffee',
                 'UBK-DIN-004', 12),
                ('Credit', 120000, 'Freelance payment', 'UBK-FRE-005', 10),
                ('Debit', 79900, 'Mobile & internet bill',
                 'UBK-BIL-006', 8),
            ]
        )
    if not conn.execute('SELECT 1 FROM users WHERE email = ?',
                        ('rahul@unibank.com',)).fetchone():
        # A second account so transfers between UniBank users can be demoed.
        seed_account(
            conn, 'Rahul Verma', 'rahul@unibank.com', 'Rahul@123',
            '204877100456',
            [('Credit', 5000000, 'Opening balance', 'UBK-OPN-101', 30)]
        )
    conn.execute('COMMIT')
    conn.close()


# ---------------- HELPERS ----------------

def json_body():
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else {}


def clean_text(value, max_length):
    return str(value or '').strip()[:max_length]


def money_to_paise(value):
    try:
        amount = Decimal(str(value)).quantize(Decimal('0.01'))
    except (InvalidOperation, TypeError, ValueError):
        raise ApiError('Enter a valid amount.')

    if not amount.is_finite() or amount <= 0 or amount > MAX_AMOUNT:
        raise ApiError(
            'Amount must be greater than ₹0 and no more than ₹1 crore.'
        )
    return int(amount * 100)


def transaction_row(row):
    return {
        'id': row['id'],
        'type': row['kind'],
        'amount': row['amount_paise'] / 100,
        'balanceAfter': row['balance_after_paise'] / 100,
        'description': row['description'],
        'category': row['category'],
        'reference': row['reference'],
        'status': row['status'],
        'date': row['created_at']
    }


def beneficiary_row(row):
    return {
        'id': row['id'],
        'name': row['name'],
        'accountNumber': row['account_number'],
        'createdAt': row['created_at']
    }


def payment_row(row):
    return {
        'id': row['id'],
        'category': row['category'],
        'provider': row['provider'],
        'customerReference': row['customer_reference'],
        'amount': row['amount_paise'] / 100,
        'date': row['created_at']
    }


def user_summary(row):
    return {
        'id': row['id'],
        'name': row['full_name'],
        'email': row['email'],
        'accountNumber': row['account_number']
    }


def validate_beneficiary(name, account):
    name = clean_text(name, 200)
    account = str(account or '').replace(' ', '').strip()

    if len(name) < 2 or len(name) > 80:
        raise ApiError('Beneficiary name must be 2–80 characters.')
    if not re.fullmatch(r'\d{8,18}', account):
        raise ApiError('Account number must contain 8–18 digits.')
    return name, account


# ---------------- AUTH ----------------

def create_token(user):
    issued = now_utc()
    return jwt.encode(
        {
            'sub': str(user['id']),
            'tv': user['token_version'],
            'iat': issued,
            'exp': issued + timedelta(minutes=TOKEN_TTL_MINUTES)
        },
        SECRET_KEY,
        algorithm='HS256'
    )


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get('Authorization', '')
        if not header.startswith('Bearer '):
            raise ApiError(SESSION_MESSAGE, 401)

        try:
            claims = jwt.decode(
                header[7:].strip(), SECRET_KEY, algorithms=['HS256']
            )
            user_id = int(claims['sub'])
        except (jwt.InvalidTokenError, KeyError, ValueError):
            raise ApiError(SESSION_MESSAGE, 401)

        user = db().execute(
            'SELECT id, token_version FROM users WHERE id = ?', (user_id,)
        ).fetchone()
        # token_version changes on password change -> old tokens die.
        if not user or user['token_version'] != claims.get('tv'):
            raise ApiError(SESSION_MESSAGE, 401)

        g.user_id = user['id']
        return fn(*args, **kwargs)

    return wrapper


@app.get('/api/health')
def health():
    return jsonify({'status': 'ok', 'service': 'UniBank API', 'mode': 'demo'})


@app.post('/api/auth/register')
def register():
    payload = json_body()
    name = clean_text(payload.get('name'), 200)
    email = clean_text(payload.get('email'), 300).lower()
    password = str(payload.get('password') or '')

    if len(name) < 2 or len(name) > 80:
        raise ApiError('Name must be 2–80 characters.')
    if len(email) > 254 or not EMAIL_RE.fullmatch(email):
        raise ApiError('Enter a valid email address.')
    if len(password) < 8 or len(password) > 128:
        raise ApiError('Password must be 8–128 characters.')

    conn = db()
    for _attempt in range(5):
        account = '2048' + ''.join(secrets.choice('0123456789')
                                   for _ in range(8))
        try:
            cur = conn.execute('''
                INSERT INTO users(full_name, email, password_hash,
                                  account_number, balance_paise, created_at)
                VALUES (?, ?, ?, ?, 0, ?)
            ''', (name, email, generate_password_hash(password),
                  account, iso(now_utc())))
            break
        except sqlite3.IntegrityError:
            exists = conn.execute('SELECT 1 FROM users WHERE email = ?',
                                  (email,)).fetchone()
            if exists:
                raise ApiError(
                    'An account with this email already exists.', 409
                )
            # otherwise the random account number collided: try again
    else:
        raise ApiError('Could not create the account. Please retry.', 500)

    user = conn.execute('SELECT * FROM users WHERE id = ?',
                        (cur.lastrowid,)).fetchone()
    return jsonify({'token': create_token(user),
                    'user': user_summary(user)}), 201


@app.post('/api/auth/login')
def login():
    payload = json_body()
    email = clean_text(payload.get('email'), 300).lower()
    password = str(payload.get('password') or '')

    conn = db()
    user = conn.execute('SELECT * FROM users WHERE email = ?',
                        (email,)).fetchone()

    if user and user['locked_until']:
        if datetime.fromisoformat(user['locked_until']) > now_utc():
            raise ApiError(
                'Too many failed attempts. Please try again in '
                f'{LOCK_MINUTES} minutes.', 429
            )

    password_ok = check_password_hash(
        user['password_hash'] if user else DUMMY_HASH, password
    )

    if not user or not password_ok:
        if user:
            attempts = user['failed_attempts'] + 1
            locked_until = None
            if attempts >= MAX_FAILED_LOGINS:
                locked_until = iso(now_utc() + timedelta(minutes=LOCK_MINUTES))
                attempts = 0
            conn.execute(
                'UPDATE users SET failed_attempts = ?, locked_until = ? '
                'WHERE id = ?', (attempts, locked_until, user['id'])
            )
        raise ApiError('The email or password you entered is incorrect.', 401)

    conn.execute(
        'UPDATE users SET failed_attempts = 0, locked_until = NULL '
        'WHERE id = ?', (user['id'],)
    )
    return jsonify({'token': create_token(user), 'user': user_summary(user)})


@app.post('/api/auth/logout')
@require_auth
def logout():
    # JWTs are stateless: the client discards the token. It also expires on
    # its own after TOKEN_TTL_MINUTES. (A denylist would be the next step.)
    return jsonify({'message': 'Signed out successfully.'})


@app.post('/api/auth/change-password')
@require_auth
def change_password():
    payload = json_body()
    current_password = str(payload.get('currentPassword') or '')
    new_password = str(payload.get('newPassword') or '')

    conn = db()
    user = conn.execute('SELECT * FROM users WHERE id = ?',
                        (g.user_id,)).fetchone()

    if not check_password_hash(user['password_hash'], current_password):
        raise ApiError('Your current password is incorrect.')
    if len(new_password) < 8 or len(new_password) > 128:
        raise ApiError('New password must be 8–128 characters.')
    if new_password == current_password:
        raise ApiError('New password must be different from the current one.')

    conn.execute(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1 '
        'WHERE id = ?', (generate_password_hash(new_password), g.user_id)
    )
    user = conn.execute('SELECT * FROM users WHERE id = ?',
                        (g.user_id,)).fetchone()

    # Every older token is now invalid; hand the caller a fresh one.
    return jsonify({'message': 'Password changed successfully.',
                    'token': create_token(user)})


# ---------------- LEDGER CORE ----------------

def idempotency_key(scope):
    """Optional `Idempotency-Key` header, namespaced per endpoint."""
    raw = request.headers.get('Idempotency-Key', '').strip()
    if not raw:
        return None
    if len(raw) > 64 or not re.fullmatch(r'[A-Za-z0-9_\-]+', raw):
        raise ApiError('Invalid Idempotency-Key header.')
    return f'{scope}:{raw}'


def find_replay(conn, user_id, key):
    if not key:
        return None
    return conn.execute(
        'SELECT * FROM transactions WHERE user_id = ? AND idempotency_key = ?',
        (user_id, key)
    ).fetchone()


def post_entry(conn, user_id, kind, amount_paise, description, key=None,
               category=None):
    """Apply one ledger entry. Must be called inside `transaction()`."""
    row = conn.execute('SELECT balance_paise FROM users WHERE id = ?',
                       (user_id,)).fetchone()
    if row is None:
        raise ApiError('User not found.', 404)

    delta = amount_paise if kind == 'Credit' else -amount_paise
    new_balance = row['balance_paise'] + delta
    if new_balance < 0:
        raise ApiError('Insufficient balance for this transaction.')

    conn.execute('UPDATE users SET balance_paise = ? WHERE id = ?',
                 (new_balance, user_id))
    cur = conn.execute('''
        INSERT INTO transactions(user_id, kind, amount_paise,
            balance_after_paise, description, category, reference, status,
            idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed', ?, ?)
    ''', (user_id, kind, amount_paise, new_balance, description,
          category or categorize(description, kind),
          'UBK' + secrets.token_hex(5).upper(), key, iso(now_utc())))
    return conn.execute('SELECT * FROM transactions WHERE id = ?',
                        (cur.lastrowid,)).fetchone()


# ---------------- DASHBOARD & TRANSACTIONS ----------------

@app.get('/api/dashboard')
@require_auth
def dashboard():
    conn = db()
    user = conn.execute('SELECT * FROM users WHERE id = ?',
                        (g.user_id,)).fetchone()
    rows = conn.execute('''
        SELECT * FROM transactions WHERE user_id = ?
        ORDER BY created_at DESC, id DESC LIMIT 6
    ''', (g.user_id,)).fetchall()

    since = iso(now_utc() - timedelta(days=30))
    totals = conn.execute('''
        SELECT
            COALESCE(SUM(CASE WHEN kind = 'Credit'
                         THEN amount_paise END), 0) AS income,
            COALESCE(SUM(CASE WHEN kind = 'Debit'
                         THEN amount_paise END), 0) AS expenses
        FROM transactions
        WHERE user_id = ? AND created_at >= ? AND category != 'Savings'
    ''', (g.user_id, since)).fetchone()

    return jsonify({
        'user': {
            'name': user['full_name'],
            'email': user['email'],
            'accountNumber': user['account_number']
        },
        'balance': user['balance_paise'] / 100,
        'currency': 'INR',
        # rolling last 30 days
        'monthlyIncome': totals['income'] / 100,
        'monthlyExpenses': totals['expenses'] / 100,
        'recentTransactions': [transaction_row(r) for r in rows]
    })


@app.get('/api/transactions')
@require_auth
def list_transactions():
    limit = min(max(request.args.get('limit', 100, type=int), 1), 100)
    offset = max(request.args.get('offset', 0, type=int), 0)

    conn = db()
    total = conn.execute(
        'SELECT COUNT(*) FROM transactions WHERE user_id = ?', (g.user_id,)
    ).fetchone()[0]
    rows = conn.execute('''
        SELECT * FROM transactions WHERE user_id = ?
        ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    ''', (g.user_id, limit, offset)).fetchall()

    return jsonify({
        'transactions': [transaction_row(r) for r in rows],
        'total': total, 'limit': limit, 'offset': offset
    })


def single_movement(kind, default_description, message, scope, category):
    payload = json_body()
    amount = money_to_paise(payload.get('amount'))
    description = clean_text(payload.get('description'), 90) \
        or default_description
    key = idempotency_key(scope)

    with transaction() as conn:
        replay = find_replay(conn, g.user_id, key)
        if replay:
            return jsonify({'message': message,
                            'transaction': transaction_row(replay),
                            'replayed': True})
        entry = post_entry(conn, g.user_id, kind, amount, description, key,
                           category)

    return jsonify({'message': message,
                    'transaction': transaction_row(entry)})


@app.post('/api/transactions/deposit')
@require_auth
def deposit():
    return single_movement('Credit', 'Cash deposit',
                           'Deposit completed successfully.', 'deposit',
                           'Income')


@app.post('/api/transactions/withdraw')
@require_auth
def withdraw():
    return single_movement('Debit', 'Cash withdrawal',
                           'Withdrawal completed successfully.', 'withdraw',
                           'Cash')


@app.post('/api/transactions/transfer')
@require_auth
def transfer():
    payload = json_body()
    amount = money_to_paise(payload.get('amount'))
    note = clean_text(payload.get('description'), 40)
    key = idempotency_key('transfer')

    beneficiary_id = payload.get('beneficiaryId')
    if beneficiary_id is not None:
        try:
            beneficiary_id = int(beneficiary_id)
        except (ValueError, TypeError):
            raise ApiError('Invalid beneficiary.')
        saved = db().execute(
            'SELECT * FROM beneficiaries WHERE id = ? AND user_id = ?',
            (beneficiary_id, g.user_id)
        ).fetchone()
        if not saved:
            raise ApiError('Saved beneficiary not found.', 404)
        name, account = saved['name'], saved['account_number']
    else:
        name, account = validate_beneficiary(
            payload.get('beneficiary'), payload.get('accountNumber')
        )

    with transaction() as conn:
        replay = find_replay(conn, g.user_id, key)
        if replay:
            result = transaction_row(replay)
            result['beneficiary'] = name
            return jsonify({'message': 'Transfer completed successfully.',
                            'transaction': result, 'replayed': True})

        sender = conn.execute(
            'SELECT full_name, account_number FROM users WHERE id = ?',
            (g.user_id,)
        ).fetchone()
        if account == sender['account_number']:
            raise ApiError("You can't transfer to your own account.")

        receiver = conn.execute(
            'SELECT id FROM users WHERE account_number = ?', (account,)
        ).fetchone()

        suffix = f' · {note}' if note else ''
        debit = post_entry(
            conn, g.user_id, 'Debit', amount,
            f'Transfer to {name} · A/C ending {account[-4:]}{suffix}'[:90],
            key, 'Transfers'
        )
        if receiver:
            post_entry(
                conn, receiver['id'], 'Credit', amount,
                f"Transfer from {sender['full_name']} · "
                f"A/C ending {sender['account_number'][-4:]}{suffix}"[:90],
                None, 'Transfers'
            )

    result = transaction_row(debit)
    result['beneficiary'] = name
    message = 'Transfer completed successfully.'
    if not receiver:
        message += ' (Simulated external account: no funds were credited.)'
    return jsonify({'message': message, 'transaction': result,
                    'internal': receiver is not None})


# ---------------- BENEFICIARIES ----------------

@app.get('/api/beneficiaries')
@require_auth
def get_beneficiaries():
    rows = db().execute(
        'SELECT * FROM beneficiaries WHERE user_id = ? '
        'ORDER BY created_at DESC, id DESC', (g.user_id,)
    ).fetchall()
    return jsonify({'beneficiaries': [beneficiary_row(r) for r in rows]})


@app.post('/api/beneficiaries')
@require_auth
def add_beneficiary():
    payload = json_body()
    name, account = validate_beneficiary(
        payload.get('name'), payload.get('accountNumber')
    )

    conn = db()
    try:
        cur = conn.execute(
            'INSERT INTO beneficiaries(user_id, name, account_number, '
            'created_at) VALUES (?, ?, ?, ?)',
            (g.user_id, name, account, iso(now_utc()))
        )
    except sqlite3.IntegrityError:
        raise ApiError('This account is already saved as a beneficiary.', 409)

    row = conn.execute('SELECT * FROM beneficiaries WHERE id = ?',
                       (cur.lastrowid,)).fetchone()
    return jsonify({'message': 'Beneficiary added successfully.',
                    'beneficiary': beneficiary_row(row)}), 201


@app.delete('/api/beneficiaries/<int:beneficiary_id>')
@require_auth
def delete_beneficiary(beneficiary_id):
    cursor = db().execute(
        'DELETE FROM beneficiaries WHERE id = ? AND user_id = ?',
        (beneficiary_id, g.user_id)
    )
    if cursor.rowcount == 0:
        raise ApiError('Beneficiary not found.', 404)
    return jsonify({'message': 'Beneficiary deleted successfully.'})


# ---------------- PROFILE ----------------

@app.patch('/api/profile')
@require_auth
def update_profile():
    payload = json_body()
    name = clean_text(payload.get('name'), 200)
    email = clean_text(payload.get('email'), 300).lower()

    if len(name) < 2 or len(name) > 80:
        raise ApiError('Name must be 2–80 characters.')
    if len(email) > 254 or not EMAIL_RE.fullmatch(email):
        raise ApiError('Enter a valid email address.')

    conn = db()
    try:
        conn.execute('UPDATE users SET full_name = ?, email = ? WHERE id = ?',
                     (name, email, g.user_id))
    except sqlite3.IntegrityError:
        raise ApiError('That email address is already in use.', 409)

    user = conn.execute('SELECT * FROM users WHERE id = ?',
                        (g.user_id,)).fetchone()
    return jsonify({'message': 'Profile updated successfully.',
                    'user': user_summary(user)})


# ---------------- BILL PAYMENTS ----------------

@app.get('/api/payments')
@require_auth
def get_payments():
    rows = db().execute('''
        SELECT id, category, provider, customer_reference, amount_paise,
               created_at
        FROM bill_payments WHERE user_id = ?
        ORDER BY created_at DESC, id DESC LIMIT 100
    ''', (g.user_id,)).fetchall()
    return jsonify({'payments': [payment_row(r) for r in rows]})


@app.post('/api/payments')
@require_auth
def make_payment():
    payload = json_body()
    category = clean_text(payload.get('category'), 50)
    provider = clean_text(payload.get('provider'), 200)
    customer_reference = clean_text(payload.get('customerReference'), 200)

    if category not in PAYMENT_CATEGORIES:
        raise ApiError('Select a valid payment category.')
    if not provider or len(provider) > 80:
        raise ApiError('Enter a valid provider name.')
    if not customer_reference or len(customer_reference) > 60:
        raise ApiError('Enter a valid customer or account reference.')

    amount = money_to_paise(payload.get('amount'))
    key = idempotency_key('payment')

    with transaction() as conn:
        replay = find_replay(conn, g.user_id, key)
        if replay:
            row = conn.execute(
                'SELECT * FROM bill_payments WHERE transaction_id = ?',
                (replay['id'],)
            ).fetchone()
            return jsonify({'message': 'Payment completed successfully.',
                            'payment': payment_row(row), 'replayed': True})

        entry = post_entry(
            conn, g.user_id, 'Debit', amount,
            f'{PAYMENT_CATEGORIES[category]} · {provider}'[:90], key, 'Bills'
        )
        cur = conn.execute('''
            INSERT INTO bill_payments(user_id, category, provider,
                customer_reference, amount_paise, transaction_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (g.user_id, category, provider, customer_reference, amount,
              entry['id'], entry['created_at']))
        row = conn.execute('SELECT * FROM bill_payments WHERE id = ?',
                           (cur.lastrowid,)).fetchone()

    payment = payment_row(row)
    payment['reference'] = entry['reference']
    return jsonify({'message': 'Payment completed successfully.',
                    'payment': payment}), 201


# ---------------- ANALYTICS, BUDGETS, GOALS, STATEMENT ----------------

def month_start_iso():
    return iso(now_utc().replace(day=1, hour=0, minute=0, second=0,
                                 microsecond=0))


def spent_by_category(conn, user_id, since_iso):
    """Money spent per category. Moving money into a savings goal is not
    spending, so the 'Savings' category is left out."""
    rows = conn.execute('''
        SELECT category, SUM(amount_paise) AS total
        FROM transactions
        WHERE user_id = ? AND kind = 'Debit' AND category != 'Savings'
          AND created_at >= ?
        GROUP BY category ORDER BY total DESC
    ''', (user_id, since_iso)).fetchall()
    return {row['category']: row['total'] for row in rows}


@app.get('/api/analytics/spending')
@require_auth
def spending_analytics():
    days = min(max(request.args.get('days', 30, type=int), 1), 365)
    totals = spent_by_category(
        db(), g.user_id, iso(now_utc() - timedelta(days=days))
    )
    return jsonify({
        'days': days,
        'total': sum(totals.values()) / 100,
        'categories': [
            {'category': name, 'total': value / 100}
            for name, value in totals.items()
        ]
    })


# ----- budgets -----

def budget_status(percent):
    if percent >= 100:
        return 'exceeded'
    return 'warning' if percent >= 80 else 'ok'


@app.get('/api/budgets')
@require_auth
def get_budgets():
    conn = db()
    spent = spent_by_category(conn, g.user_id, month_start_iso())
    rows = conn.execute(
        'SELECT category, limit_paise FROM budgets WHERE user_id = ? '
        'ORDER BY category', (g.user_id,)
    ).fetchall()

    budgets = []
    for row in rows:
        used = spent.get(row['category'], 0)
        percent = round(used * 100 / row['limit_paise'])
        budgets.append({
            'category': row['category'],
            'limit': row['limit_paise'] / 100,
            'spent': used / 100,
            'percent': percent,
            'status': budget_status(percent)
        })
    return jsonify({'budgets': budgets, 'categories': BUDGET_CATEGORIES})


@app.put('/api/budgets')
@require_auth
def set_budget():
    payload = json_body()
    category = clean_text(payload.get('category'), 40)
    if category not in BUDGET_CATEGORIES:
        raise ApiError('Select a valid category.')
    limit = money_to_paise(payload.get('limit'))

    db().execute('''
        INSERT INTO budgets(user_id, category, limit_paise, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id, category)
        DO UPDATE SET limit_paise = excluded.limit_paise
    ''', (g.user_id, category, limit, iso(now_utc())))
    return jsonify({'message': f'{category} budget saved.'})


@app.delete('/api/budgets/<string:category>')
@require_auth
def delete_budget(category):
    cursor = db().execute(
        'DELETE FROM budgets WHERE user_id = ? AND category = ?',
        (g.user_id, category)
    )
    if cursor.rowcount == 0:
        raise ApiError('Budget not found.', 404)
    return jsonify({'message': 'Budget removed.'})


# ----- savings goals -----

def goal_row(row):
    return {
        'id': row['id'],
        'name': row['name'],
        'target': row['target_paise'] / 100,
        'saved': row['saved_paise'] / 100,
        'percent': min(100, round(row['saved_paise'] * 100
                                  / row['target_paise'])),
        'createdAt': row['created_at']
    }


def load_goal(conn, goal_id):
    row = conn.execute('SELECT * FROM goals WHERE id = ? AND user_id = ?',
                       (goal_id, g.user_id)).fetchone()
    if not row:
        raise ApiError('Savings goal not found.', 404)
    return row


@app.get('/api/goals')
@require_auth
def get_goals():
    rows = db().execute(
        'SELECT * FROM goals WHERE user_id = ? ORDER BY id DESC',
        (g.user_id,)
    ).fetchall()
    return jsonify({'goals': [goal_row(r) for r in rows]})


@app.post('/api/goals')
@require_auth
def create_goal():
    payload = json_body()
    name = clean_text(payload.get('name'), 100)
    if len(name) < 2 or len(name) > 40:
        raise ApiError('Goal name must be 2–40 characters.')
    target = money_to_paise(payload.get('target'))

    conn = db()
    count = conn.execute('SELECT COUNT(*) FROM goals WHERE user_id = ?',
                         (g.user_id,)).fetchone()[0]
    if count >= 12:
        raise ApiError('You can have up to 12 savings goals.')

    cur = conn.execute(
        'INSERT INTO goals(user_id, name, target_paise, created_at) '
        'VALUES (?, ?, ?, ?)', (g.user_id, name, target, iso(now_utc()))
    )
    row = conn.execute('SELECT * FROM goals WHERE id = ?',
                       (cur.lastrowid,)).fetchone()
    return jsonify({'message': 'Savings goal created.',
                    'goal': goal_row(row)}), 201


@app.post('/api/goals/<int:goal_id>/add')
@require_auth
def goal_add_money(goal_id):
    amount = money_to_paise(json_body().get('amount'))
    key = idempotency_key('goal-add')

    with transaction() as conn:
        goal = load_goal(conn, goal_id)
        if not find_replay(conn, g.user_id, key):
            post_entry(conn, g.user_id, 'Debit', amount,
                       f"Savings goal · {goal['name']}"[:90], key, 'Savings')
            conn.execute(
                'UPDATE goals SET saved_paise = saved_paise + ? WHERE id = ?',
                (amount, goal_id)
            )
        row = conn.execute('SELECT * FROM goals WHERE id = ?',
                           (goal_id,)).fetchone()
    return jsonify({'message': 'Money added to your goal.',
                    'goal': goal_row(row)})


@app.post('/api/goals/<int:goal_id>/withdraw')
@require_auth
def goal_take_money(goal_id):
    amount = money_to_paise(json_body().get('amount'))
    key = idempotency_key('goal-withdraw')

    with transaction() as conn:
        goal = load_goal(conn, goal_id)
        if not find_replay(conn, g.user_id, key):
            if goal['saved_paise'] < amount:
                raise ApiError('That is more than you have saved in this goal.')
            post_entry(conn, g.user_id, 'Credit', amount,
                       f"From savings goal · {goal['name']}"[:90], key,
                       'Savings')
            conn.execute(
                'UPDATE goals SET saved_paise = saved_paise - ? WHERE id = ?',
                (amount, goal_id)
            )
        row = conn.execute('SELECT * FROM goals WHERE id = ?',
                           (goal_id,)).fetchone()
    return jsonify({'message': 'Money moved back to your account.',
                    'goal': goal_row(row)})


@app.delete('/api/goals/<int:goal_id>')
@require_auth
def delete_goal(goal_id):
    with transaction() as conn:
        goal = load_goal(conn, goal_id)
        if goal['saved_paise'] > 0:
            # Saved money goes back to the account, so the ledger stays correct.
            post_entry(conn, g.user_id, 'Credit', goal['saved_paise'],
                       f"Savings goal closed · {goal['name']}"[:90], None,
                       'Savings')
        conn.execute('DELETE FROM goals WHERE id = ?', (goal_id,))
    return jsonify({'message': 'Goal deleted. Saved money returned to your account.'})


# ----- statement download -----

def csv_safe(text):
    """Stop spreadsheet apps from running a cell that starts like a formula."""
    text = str(text)
    return "'" + text if text[:1] in ('=', '+', '-', '@', '\t', '\r') else text


@app.get('/api/statement')
@require_auth
def statement():
    today = now_utc().date()
    try:
        start = datetime.strptime(
            request.args.get('from') or str(today - timedelta(days=30)),
            '%Y-%m-%d').date()
        end = datetime.strptime(
            request.args.get('to') or str(today), '%Y-%m-%d').date()
    except ValueError:
        raise ApiError('Dates must look like YYYY-MM-DD.')
    if end < start:
        raise ApiError('The "from" date must be before the "to" date.')
    if (end - start).days > 366:
        raise ApiError('Please choose a range of up to one year.')

    rows = db().execute('''
        SELECT * FROM transactions
        WHERE user_id = ? AND created_at >= ? AND created_at < ?
        ORDER BY created_at, id LIMIT 5000
    ''', (g.user_id, f'{start}T00:00:00',
          f'{end + timedelta(days=1)}T00:00:00')).fetchall()

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(['Date', 'Reference', 'Description', 'Category',
                     'Debit (INR)', 'Credit (INR)', 'Balance after (INR)'])
    for row in rows:
        amount = f"{row['amount_paise'] / 100:.2f}"
        writer.writerow([
            row['created_at'][:10], row['reference'],
            csv_safe(row['description']), row['category'],
            amount if row['kind'] == 'Debit' else '',
            amount if row['kind'] == 'Credit' else '',
            f"{row['balance_after_paise'] / 100:.2f}"
        ])

    return Response(out.getvalue(), mimetype='text/csv', headers={
        'Content-Disposition':
            f'attachment; filename="unibank-statement-{start}-to-{end}.csv"'
    })


# ---------------- START APPLICATION ----------------

initialize_database()

if __name__ == '__main__':
    app.run(
        host='0.0.0.0',
        port=int(os.getenv('PORT', 5000)),
        debug=os.getenv('FLASK_DEBUG') == '1'
    )
