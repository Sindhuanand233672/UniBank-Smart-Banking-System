"""API tests. Run from the backend folder with either:

    python -m unittest discover -s tests -v
    pytest -v
"""
import os
import sys
import tempfile
import threading
import unittest
import uuid
from datetime import datetime, timedelta, timezone

# Use a throwaway database and a known secret BEFORE importing the app.
_TMP = tempfile.mkdtemp()
os.environ['DATABASE_PATH'] = os.path.join(_TMP, 'test.db')
os.environ['SECRET_KEY'] = 'test-secret-key-that-is-long-enough-for-hs256'
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import jwt  # noqa: E402
from app import app as flask_app  # noqa: E402
from app import SECRET_KEY  # noqa: E402

PASSWORD = 'Passw0rd!'


def auth(token, key=None):
    headers = {'Authorization': f'Bearer {token}'}
    if key:
        headers['Idempotency-Key'] = key
    return headers


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        self.client = flask_app.test_client()

    # -- helpers -----------------------------------------------------------
    def new_user(self):
        email = f'{uuid.uuid4().hex[:10]}@test.com'
        res = self.client.post('/api/auth/register', json={
            'name': 'Test User', 'email': email, 'password': PASSWORD})
        self.assertEqual(res.status_code, 201, res.get_json())
        data = res.get_json()
        return data['token'], data['user']['accountNumber'], email

    def balance(self, token):
        res = self.client.get('/api/dashboard', headers=auth(token))
        self.assertEqual(res.status_code, 200)
        return res.get_json()['balance']

    def deposit(self, token, amount, key=None):
        return self.client.post('/api/transactions/deposit',
                                json={'amount': amount},
                                headers=auth(token, key))

    def transactions(self, token):
        res = self.client.get('/api/transactions', headers=auth(token))
        return res.get_json()['transactions']


class AuthTests(ApiTestCase):
    def test_demo_login_and_wrong_password(self):
        ok = self.client.post('/api/auth/login', json={
            'email': 'demo@unibank.com', 'password': 'Demo@123'})
        self.assertEqual(ok.status_code, 200)
        self.assertIn('token', ok.get_json())

        bad = self.client.post('/api/auth/login', json={
            'email': 'demo@unibank.com', 'password': 'wrong'})
        self.assertEqual(bad.status_code, 401)

    def test_protected_route_rejects_missing_tampered_and_expired_tokens(self):
        self.assertEqual(self.client.get('/api/dashboard').status_code, 401)

        token, _, _ = self.new_user()
        tampered = token[:-3] + ('abc' if token[-3:] != 'abc' else 'xyz')
        res = self.client.get('/api/dashboard', headers=auth(tampered))
        self.assertEqual(res.status_code, 401)

        expired = jwt.encode(
            {'sub': '1', 'tv': 0,
             'exp': datetime.now(timezone.utc) - timedelta(minutes=1)},
            SECRET_KEY, algorithm='HS256')
        res = self.client.get('/api/dashboard', headers=auth(expired))
        self.assertEqual(res.status_code, 401)
        self.assertIn('session', res.get_json()['message'].lower())

    def test_account_locks_after_five_failed_logins(self):
        _, _, email = self.new_user()
        for _ in range(5):
            res = self.client.post('/api/auth/login', json={
                'email': email, 'password': 'nope-nope'})
            self.assertEqual(res.status_code, 401)
        # Even the correct password is refused while locked.
        res = self.client.post('/api/auth/login', json={
            'email': email, 'password': PASSWORD})
        self.assertEqual(res.status_code, 429)

    def test_duplicate_registration_is_rejected(self):
        _, _, email = self.new_user()
        res = self.client.post('/api/auth/register', json={
            'name': 'Again', 'email': email, 'password': PASSWORD})
        self.assertEqual(res.status_code, 409)

    def test_password_change_revokes_old_tokens(self):
        token, _, _ = self.new_user()
        res = self.client.post('/api/auth/change-password', headers=auth(token),
                               json={'currentPassword': PASSWORD,
                                     'newPassword': 'NewPassw0rd!'})
        self.assertEqual(res.status_code, 200)
        new_token = res.get_json()['token']

        self.assertEqual(
            self.client.get('/api/dashboard', headers=auth(token)).status_code,
            401)
        self.assertEqual(
            self.client.get('/api/dashboard',
                            headers=auth(new_token)).status_code, 200)


class MoneyTests(ApiTestCase):
    def test_invalid_amounts_are_rejected(self):
        token, _, _ = self.new_user()
        for bad in (0, -5, 'abc', None, 10 ** 9, 'NaN', 'Infinity'):
            res = self.deposit(token, bad)
            self.assertEqual(res.status_code, 400, f'amount={bad!r}')
        self.assertEqual(self.balance(token), 0)

    def test_deposit_withdraw_and_insufficient_balance(self):
        token, _, _ = self.new_user()
        self.assertEqual(self.deposit(token, 1000).status_code, 200)
        res = self.client.post('/api/transactions/withdraw',
                               json={'amount': 400}, headers=auth(token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.balance(token), 600)

        res = self.client.post('/api/transactions/withdraw',
                               json={'amount': 5000}, headers=auth(token))
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.balance(token), 600)

    def test_ledger_balance_after_and_reconciliation(self):
        token, _, _ = self.new_user()
        self.deposit(token, 500)
        self.client.post('/api/transactions/withdraw', json={'amount': 120.5},
                         headers=auth(token))
        self.deposit(token, 20.25)

        rows = self.transactions(token)
        self.assertEqual(rows[0]['balanceAfter'], self.balance(token))
        credits = sum(r['amount'] for r in rows if r['type'] == 'Credit')
        debits = sum(r['amount'] for r in rows if r['type'] == 'Debit')
        self.assertAlmostEqual(credits - debits, self.balance(token), places=2)

    def test_internal_transfer_debits_sender_and_credits_receiver(self):
        sender, _, _ = self.new_user()
        receiver, receiver_account, _ = self.new_user()
        self.deposit(sender, 1000)

        res = self.client.post('/api/transactions/transfer', headers=auth(sender),
                               json={'amount': 250, 'beneficiary': 'Receiver',
                                     'accountNumber': receiver_account})
        self.assertEqual(res.status_code, 200, res.get_json())
        self.assertTrue(res.get_json()['internal'])

        self.assertEqual(self.balance(sender), 750)
        self.assertEqual(self.balance(receiver), 250)
        received = self.transactions(receiver)
        self.assertEqual(len(received), 1)
        self.assertEqual(received[0]['type'], 'Credit')

    def test_external_transfer_only_debits(self):
        token, _, _ = self.new_user()
        self.deposit(token, 500)
        res = self.client.post('/api/transactions/transfer', headers=auth(token),
                               json={'amount': 100, 'beneficiary': 'Outsider',
                                     'accountNumber': '99999999999'})
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.get_json()['internal'])
        self.assertEqual(self.balance(token), 400)

    def test_transfer_to_own_account_is_rejected(self):
        token, account, _ = self.new_user()
        self.deposit(token, 500)
        res = self.client.post('/api/transactions/transfer', headers=auth(token),
                               json={'amount': 50, 'beneficiary': 'Me',
                                     'accountNumber': account})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.balance(token), 500)

    def test_failed_transfer_changes_nothing(self):
        sender, _, _ = self.new_user()
        receiver, receiver_account, _ = self.new_user()
        self.deposit(sender, 100)
        res = self.client.post('/api/transactions/transfer', headers=auth(sender),
                               json={'amount': 500, 'beneficiary': 'R',
                                     'accountNumber': receiver_account})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.balance(sender), 100)
        self.assertEqual(self.balance(receiver), 0)

    def test_idempotency_key_prevents_double_debit(self):
        token, _, _ = self.new_user()
        self.deposit(token, 1000)
        body = {'amount': 300, 'beneficiary': 'Outsider',
                'accountNumber': '88888888888'}
        key = uuid.uuid4().hex

        first = self.client.post('/api/transactions/transfer',
                                 json=body, headers=auth(token, key))
        second = self.client.post('/api/transactions/transfer',
                                  json=body, headers=auth(token, key))

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertTrue(second.get_json().get('replayed'))
        self.assertEqual(first.get_json()['transaction']['id'],
                         second.get_json()['transaction']['id'])
        self.assertEqual(self.balance(token), 700)

    def test_bill_payment_debits_balance_and_is_listed(self):
        token, _, _ = self.new_user()
        self.deposit(token, 2000)
        res = self.client.post('/api/payments', headers=auth(token), json={
            'category': 'Electricity', 'provider': 'BESCOM',
            'customerReference': '1234567890', 'amount': 850})
        self.assertEqual(res.status_code, 201, res.get_json())
        self.assertEqual(self.balance(token), 1150)

        payments = self.client.get('/api/payments',
                                   headers=auth(token)).get_json()['payments']
        self.assertEqual(len(payments), 1)
        self.assertEqual(self.transactions(token)[0]['type'], 'Debit')

    def test_concurrent_withdrawals_cannot_overdraw(self):
        token, _, _ = self.new_user()
        self.deposit(token, 100)
        statuses = []

        def withdraw():
            client = flask_app.test_client()
            res = client.post('/api/transactions/withdraw',
                              json={'amount': 60}, headers=auth(token))
            statuses.append(res.status_code)

        threads = [threading.Thread(target=withdraw) for _ in range(6)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(statuses.count(200), 1, statuses)
        self.assertEqual(self.balance(token), 40)


class FeatureTests(ApiTestCase):
    def test_transactions_get_categories(self):
        token, _, _ = self.new_user()
        self.deposit(token, 5000)
        self.client.post('/api/transactions/withdraw', json={'amount': 100},
                         headers=auth(token))
        self.client.post('/api/payments', headers=auth(token), json={
            'category': 'Electricity', 'provider': 'BESCOM',
            'customerReference': '123', 'amount': 300})
        by_desc = {t['description']: t['category']
                   for t in self.transactions(token)}
        self.assertEqual(by_desc['Cash deposit'], 'Income')
        self.assertEqual(by_desc['Cash withdrawal'], 'Cash')
        self.assertEqual(by_desc['Electricity bill · BESCOM'], 'Bills')

    def test_demo_seed_is_categorised(self):
        res = self.client.post('/api/auth/login', json={
            'email': 'demo@unibank.com', 'password': 'Demo@123'})
        rows = self.transactions(res.get_json()['token'])
        cats = {t['description']: t['category'] for t in rows}
        self.assertEqual(cats['Online shopping · Myntra'], 'Shopping')
        self.assertEqual(cats['Rent payment · Home'], 'Housing')
        self.assertEqual(cats['Dining · Third Wave Coffee'], 'Food')

    def test_spending_breakdown(self):
        token, _, _ = self.new_user()
        self.deposit(token, 5000)
        self.client.post('/api/payments', headers=auth(token), json={
            'category': 'Water', 'provider': 'BWSSB',
            'customerReference': '9', 'amount': 400})
        data = self.client.get('/api/analytics/spending',
                               headers=auth(token)).get_json()
        self.assertEqual(data['total'], 400)
        self.assertEqual(data['categories'][0]['category'], 'Bills')

    def test_budget_warns_and_can_be_removed(self):
        token, _, _ = self.new_user()
        self.deposit(token, 5000)
        res = self.client.put('/api/budgets', headers=auth(token),
                              json={'category': 'Bills', 'limit': 500})
        self.assertEqual(res.status_code, 200)
        self.client.post('/api/payments', headers=auth(token), json={
            'category': 'Internet', 'provider': 'ACT',
            'customerReference': '1', 'amount': 450})
        budget = self.client.get('/api/budgets',
                                 headers=auth(token)).get_json()['budgets'][0]
        self.assertEqual(budget['percent'], 90)
        self.assertEqual(budget['status'], 'warning')

        bad = self.client.put('/api/budgets', headers=auth(token),
                              json={'category': 'Nonsense', 'limit': 10})
        self.assertEqual(bad.status_code, 400)
        gone = self.client.delete('/api/budgets/Bills', headers=auth(token))
        self.assertEqual(gone.status_code, 200)

    def test_savings_goal_moves_money_and_keeps_ledger_correct(self):
        token, _, _ = self.new_user()
        self.deposit(token, 1000)
        goal = self.client.post('/api/goals', headers=auth(token),
                                json={'name': 'Laptop', 'target': 800}
                                ).get_json()['goal']

        res = self.client.post(f"/api/goals/{goal['id']}/add",
                               json={'amount': 300}, headers=auth(token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.balance(token), 700)
        self.assertEqual(res.get_json()['goal']['saved'], 300)

        too_much = self.client.post(f"/api/goals/{goal['id']}/withdraw",
                                    json={'amount': 999}, headers=auth(token))
        self.assertEqual(too_much.status_code, 400)

        self.client.post(f"/api/goals/{goal['id']}/withdraw",
                         json={'amount': 100}, headers=auth(token))
        self.assertEqual(self.balance(token), 800)

        # Deleting the goal returns the remaining saved money (200).
        self.client.delete(f"/api/goals/{goal['id']}", headers=auth(token))
        self.assertEqual(self.balance(token), 1000)

        rows = self.transactions(token)
        credits = sum(r['amount'] for r in rows if r['type'] == 'Credit')
        debits = sum(r['amount'] for r in rows if r['type'] == 'Debit')
        self.assertAlmostEqual(credits - debits, 1000, places=2)

    def test_goal_belongs_to_its_owner(self):
        owner, _, _ = self.new_user()
        other, _, _ = self.new_user()
        goal = self.client.post('/api/goals', headers=auth(owner),
                                json={'name': 'Trip', 'target': 100}
                                ).get_json()['goal']
        self.deposit(other, 500)
        res = self.client.post(f"/api/goals/{goal['id']}/add",
                               json={'amount': 50}, headers=auth(other))
        self.assertEqual(res.status_code, 404)
        self.assertEqual(self.balance(other), 500)

    def test_goal_add_is_idempotent(self):
        token, _, _ = self.new_user()
        self.deposit(token, 1000)
        goal = self.client.post('/api/goals', headers=auth(token),
                                json={'name': 'Phone', 'target': 500}
                                ).get_json()['goal']
        key = uuid.uuid4().hex
        for _ in range(2):
            self.client.post(f"/api/goals/{goal['id']}/add",
                             json={'amount': 200}, headers=auth(token, key))
        self.assertEqual(self.balance(token), 800)

    def test_statement_csv_download(self):
        token, _, _ = self.new_user()
        self.client.post('/api/transactions/deposit',
                         json={'amount': 250, 'description': '=HYPERLINK("x")'},
                         headers=auth(token))
        res = self.client.get('/api/statement', headers=auth(token))
        self.assertEqual(res.status_code, 200)
        self.assertIn('text/csv', res.content_type)
        text = res.get_data(as_text=True)
        self.assertTrue(text.startswith('Date,Reference,Description'))
        self.assertIn("'=HYPERLINK", text)   # formula is neutralised
        self.assertIn('250.00', text)

        bad = self.client.get('/api/statement?from=2026-12-31&to=2026-01-01',
                              headers=auth(token))
        self.assertEqual(bad.status_code, 400)
        bad = self.client.get('/api/statement?from=nonsense',
                              headers=auth(token))
        self.assertEqual(bad.status_code, 400)

    def test_savings_moves_are_not_counted_as_spending(self):
        token, _, _ = self.new_user()
        self.deposit(token, 1000)
        goal = self.client.post('/api/goals', headers=auth(token),
                                json={'name': 'Trip', 'target': 900}
                                ).get_json()['goal']
        self.client.post(f"/api/goals/{goal['id']}/add",
                         json={'amount': 300}, headers=auth(token))
        data = self.client.get('/api/dashboard', headers=auth(token)).get_json()
        self.assertEqual(data['monthlyExpenses'], 0)
        self.assertEqual(data['monthlyIncome'], 1000)
        self.assertEqual(data['balance'], 700)


if __name__ == '__main__':
    unittest.main()