import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import './App.css';
import './Features.css';

const API = (process.env.REACT_APP_API_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

const money = (n) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2
}).format(Number(n || 0));

const dateLabel = (value) => new Date(value).toLocaleDateString('en-IN', {
  day: '2-digit', month: 'short'
});

// Unique key sent with money requests so a retry or double-click cannot
// apply the same transaction twice (the server treats a repeated key as a replay).
const newKey = () => `${Date.now()}${Math.random().toString(36).slice(2)}`;

const PALETTE = ['#315fba', '#36a98b', '#8c91df', '#e6ad64', '#d96c6c',
  '#5aa9d6', '#9a8bd0', '#7bbf8e', '#c4a35a', '#8b95a7'];
const dayString = (daysAgo = 0) =>
  new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);

async function api(path, token, options = {}) {
  const response = await fetch(`${API}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('unibank_token') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [idemKey, setIdemKey] = useState('');
  const [payKey, setPayKey] = useState(newKey());

  const [page, setPage] = useState('Overview');
  const [dashboard, setDashboard] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [payments, setPayments] = useState([]);
  const [spending, setSpending] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [budgetCategories, setBudgetCategories] = useState([]);
  const [goals, setGoals] = useState([]);

  const [budgetCategory, setBudgetCategory] = useState('Food');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [goalAmounts, setGoalAmounts] = useState({});
  const [featureBusy, setFeatureBusy] = useState(false);
  const [stmtFrom, setStmtFrom] = useState(dayString(30));
  const [stmtTo, setStmtTo] = useState(dayString(0));

  const [modal, setModal] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [beneficiary, setBeneficiary] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [selectedBeneficiary, setSelectedBeneficiary] = useState('');

  const [newBeneficiaryName, setNewBeneficiaryName] = useState('');
  const [newBeneficiaryAccount, setNewBeneficiaryAccount] = useState('');
  const [addingBeneficiary, setAddingBeneficiary] = useState(false);

  const [paymentCategory, setPaymentCategory] = useState('Electricity');
  const [paymentProvider, setPaymentProvider] = useState('');
  const [customerReference, setCustomerReference] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);

  const [notice, setNotice] = useState({ type: '', text: '' });
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [balanceVisible, setBalanceVisible] = useState(true);

  // Settings forms
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  // My Cards controls
  const [cardNumberVisible, setCardNumberVisible] = useState(false);
  const [cardBlocked, setCardBlocked] = useState(
    () => localStorage.getItem('unibank_demo_card_blocked') === 'true'
  );

  const demoCardNumber = '4111 1111 1111 7710';

  const copyCardNumber = async () => {
    try {
      await navigator.clipboard.writeText(demoCardNumber);
      setNotice({ type: 'success', text: 'Demo card number copied.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: 'Could not copy the card number. Please copy it manually.'
      });
    }
  };

  const toggleCardBlock = () => {
    const nextBlocked = !cardBlocked;
    setCardBlocked(nextBlocked);
    localStorage.setItem('unibank_demo_card_blocked', String(nextBlocked));
    setNotice({
      type: 'success',
      text: nextBlocked
        ? 'Your demo card has been blocked.'
        : 'Your demo card has been unblocked.'
    });
  };

  const refresh = useCallback(async (activeToken = token) => {
    if (!activeToken) return;

    const [
      overview, history, savedBeneficiaries, paymentHistory,
      spendingData, budgetData, goalData
    ] = await Promise.all([
      api('/dashboard', activeToken),
      api('/transactions', activeToken),
      api('/beneficiaries', activeToken),
      api('/payments', activeToken),
      api('/analytics/spending?days=30', activeToken),
      api('/budgets', activeToken),
      api('/goals', activeToken)
    ]);

    setDashboard(overview);
    setTransactions(history.transactions || []);
    setBeneficiaries(savedBeneficiaries.beneficiaries || []);
    setPayments(paymentHistory.payments || []);
    setSpending(spendingData);
    setBudgets(budgetData.budgets || []);
    setBudgetCategories(budgetData.categories || []);
    setGoals(goalData.goals || []);
  }, [token]);

  const signOut = async () => {
    const current = token;
    sessionStorage.removeItem('unibank_token');
    setToken('');
    setDashboard(null);
    setTransactions([]);
    setBeneficiaries([]);
    setPayments([]);
    setBudgets([]);
    setGoals([]);
    setSpending(null);

    if (current) {
      try {
        await api('/auth/logout', current, { method: 'POST' });
      } catch (_) {}
    }
  };

  useEffect(() => {
    if (dashboard?.user) {
      setProfileName(dashboard.user.name || '');
      setProfileEmail(dashboard.user.email || '');
    }
  }, [dashboard]);

  useEffect(() => {
    if (!token) return;

    refresh(token).catch((err) => {
      setNotice({ type: 'error', text: err.message });
      if (err.message.toLowerCase().includes('session')) signOut();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, refresh]);

  const signIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setAuthError('');

    try {
      const result = await api('/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      sessionStorage.setItem('unibank_token', result.token);
      setToken(result.token);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openAction = (action) => {
    setIdemKey(newKey());
    setModal(action);
    setAmount('');
    setDescription('');
    setBeneficiary('');
    setAccountNumber('');
    setSelectedBeneficiary('');
    setNotice({ type: '', text: '' });
  };

  const submitTransaction = async (event) => {
    event.preventDefault();
    setBusy(true);

    const payload = {
      amount: Number(amount),
      description: description.trim()
    };

    if (modal === 'transfer') {
      if (selectedBeneficiary) {
        payload.beneficiaryId = Number(selectedBeneficiary);
      } else {
        payload.beneficiary = beneficiary.trim();
        payload.accountNumber = accountNumber.replace(/\s/g, '');
      }
    }

    try {
      const result = await api(`/transactions/${modal}`, token, {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify(payload)
      });
      await refresh(token);
      setModal('');
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const addBeneficiary = async (event) => {
    event.preventDefault();
    setAddingBeneficiary(true);

    try {
      const result = await api('/beneficiaries', token, {
        method: 'POST',
        body: JSON.stringify({
          name: newBeneficiaryName.trim(),
          accountNumber: newBeneficiaryAccount.replace(/\s/g, '')
        })
      });

      setNewBeneficiaryName('');
      setNewBeneficiaryAccount('');
      await refresh(token);
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setAddingBeneficiary(false);
    }
  };

  const deleteBeneficiary = async (id) => {
    if (!window.confirm('Are you sure you want to delete this beneficiary?')) return;

    try {
      const result = await api(`/beneficiaries/${id}`, token, {
        method: 'DELETE'
      });
      await refresh(token);
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const submitPayment = async (event) => {
    event.preventDefault();
    setPaymentBusy(true);

    try {
      const result = await api('/payments', token, {
        method: 'POST',
        headers: { 'Idempotency-Key': payKey },
        body: JSON.stringify({
          category: paymentCategory,
          provider: paymentProvider.trim(),
          customerReference: customerReference.trim(),
          amount: Number(paymentAmount)
        })
      });

      setPaymentProvider('');
      setCustomerReference('');
      setPaymentAmount('');
      setPayKey(newKey());
      await refresh(token);

      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setPaymentBusy(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileBusy(true);
    try {
      const result = await api('/profile', token, {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName.trim(), email: profileEmail.trim() })
      });
      await refresh(token);
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setProfileBusy(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    if (newPassword.length < 8) {
      setNotice({ type: 'error', text: 'New password must contain at least 8 characters.' });
      return;
    }

    setPasswordBusy(true);
    try {
      const result = await api('/auth/change-password', token, {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      // The server invalidates old tokens on password change and sends a new one.
      sessionStorage.setItem('unibank_token', result.token);
      setToken(result.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'success', text: result.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setPasswordBusy(false);
    }
  };

  // Runs an API action, reloads the data and shows a message.
  const runFeature = async (action) => {
    setFeatureBusy(true);
    try {
      const result = await action();
      await refresh(token);
      setNotice({ type: 'success', text: result.message });
      return true;
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      return false;
    } finally {
      setFeatureBusy(false);
    }
  };

  const saveBudget = async (event) => {
    event.preventDefault();
    const ok = await runFeature(() => api('/budgets', token, {
      method: 'PUT',
      body: JSON.stringify({ category: budgetCategory, limit: Number(budgetLimit) })
    }));
    if (ok) setBudgetLimit('');
  };

  const removeBudget = (category) => runFeature(() =>
    api(`/budgets/${encodeURIComponent(category)}`, token, { method: 'DELETE' })
  );

  const createGoal = async (event) => {
    event.preventDefault();
    const ok = await runFeature(() => api('/goals', token, {
      method: 'POST',
      body: JSON.stringify({ name: newGoalName.trim(), target: Number(newGoalTarget) })
    }));
    if (ok) {
      setNewGoalName('');
      setNewGoalTarget('');
    }
  };

  const goalMove = async (id, action) => {
    const value = Number(goalAmounts[id]);
    if (!value || value <= 0) {
      setNotice({ type: 'error', text: 'Enter an amount for this goal first.' });
      return;
    }
    const ok = await runFeature(() => api(`/goals/${id}/${action}`, token, {
      method: 'POST',
      body: JSON.stringify({ amount: value })
    }));
    if (ok) setGoalAmounts((prev) => ({ ...prev, [id]: '' }));
  };

  const removeGoal = (goal) => {
    if (!window.confirm(`Delete "${goal.name}"? Any saved money returns to your account.`)) return;
    runFeature(() => api(`/goals/${goal.id}`, token, { method: 'DELETE' }));
  };

  const downloadStatement = async () => {
    try {
      const params = new URLSearchParams({ from: stmtFrom, to: stmtTo });
      const response = await fetch(`${API}/api/statement?${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Could not download the statement.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `unibank-statement-${stmtFrom}-to-${stmtTo}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice({ type: 'success', text: 'Statement downloaded.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const filteredTransactions = useMemo(() => transactions.filter((tx) => {
    const matchesType = filter === 'All' ||
      (filter === 'Income' ? tx.type === 'Credit' : tx.type === 'Debit');

    const matchesSearch = `${tx.description} ${tx.reference}`
      .toLowerCase().includes(search.toLowerCase());

    return matchesType && matchesSearch;
  }), [transactions, filter, search]);

  const chartData = useMemo(() => {
    const months = new Map();

    transactions.forEach((tx) => {
      // The seeded opening balance is not real income, so keep it out of the chart.
      if (tx.description === 'Opening balance' || tx.category === 'Savings') return;

      const key = new Date(tx.date).toLocaleDateString('en-IN', { month: 'short' });
      const item = months.get(key) || { month: key, income: 0, expenses: 0 };
      item[tx.type === 'Credit' ? 'income' : 'expenses'] += tx.amount;
      months.set(key, item);
    });

    return Array.from(months.values()).reverse();
  }, [transactions]);

  if (!token || !dashboard) {
    return (
      <div className="login-shell">
        <div className="login-visual">
          <div className="brand brand-light">
            <span className="brand-mark">u</span><span>UniBank</span>
          </div>
          <div className="login-copy">
            <span className="eyebrow">BANKING, MADE HUMAN</span>
            <h1>Your money.<br /><em>Your momentum.</em></h1>
            <p>A clearer view of your finances, with everyday banking tools in one calm, secure space.</p>
            <div className="login-card-preview">
              <div className="card-top"><span>UNIBANK</span><span>◈</span></div>
              <div className="chip">▦</div>
              <div className="card-number">•••• &nbsp; •••• &nbsp; •••• &nbsp; 7710</div>
              <div className="card-bottom"><span>YOUR NAME</span><span>VISA</span></div>
            </div>
          </div>
          <div className="login-foot">A portfolio demonstration · No real money is moved</div>
        </div>

        <div className="login-panel">
          <form className="login-form" onSubmit={signIn}>
            <div className="mobile-brand brand">
              <span className="brand-mark">u</span><span>UniBank</span>
            </div>
            <span className="eyebrow">WELCOME BACK</span>
            <h2>Sign in to your account</h2>
            <p className="muted">Enter your details to access your banking dashboard.</p>
            <label>Email address
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {authError && <div className="inline-error">{authError}</div>}
            <button className="primary-btn full-btn" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'} <span>→</span>
            </button>
            <div className="demo-credentials">
              <strong>Demo access</strong>
              <span>demo@unibank.com</span>
              <span>Demo@123</span>
              <button type="button" onClick={() => {
                setEmail('demo@unibank.com');
                setPassword('Demo@123');
              }}>Use demo credentials</button>
            </div>
            <p className="security-note">◈ &nbsp; Protected demo session · Your data stays in this demo environment</p>
          </form>
        </div>
      </div>
    );
  }

  const navGroups = [
    { title: 'MENU', items: [['Overview', '⌂'], ['Transactions', '↔'], ['My cards', '▤'], ['Analytics', '▥']] },
    { title: 'TOOLS', items: [['Beneficiaries', '♙'], ['Budgets', '◔'], ['Goals', '◎'], ['Payments', '◷'], ['Settings', '⚙']] }
  ];

  const greeting = new Date().getHours() < 12 ? 'Good morning' :
    new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">u</span><span>UniBank</span></div>
        <div className="workspace-label">PERSONAL BANKING</div>

        {navGroups.map((group) => (
          <div className="nav-group" key={group.title}>
            <div className="nav-title">{group.title}</div>
            {group.items.map(([name, icon]) => (
              <button key={name} className={`nav-link ${page === name ? 'active' : ''}`} onClick={() => setPage(name)}>
                <span className="nav-icon">{icon}</span>{name}
                {name === 'Transactions' && <span className="nav-count">{transactions.length}</span>}
                {name === 'Beneficiaries' && beneficiaries.length > 0 && <span className="nav-count">{beneficiaries.length}</span>}
                {name === 'Payments' && payments.length > 0 && <span className="nav-count">{payments.length}</span>}
              </button>
            ))}
          </div>
        ))}

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">✳</div><strong>Need a hand?</strong>
            <p>Our support team is here to help.</p>
            <button onClick={() => setNotice({ type: 'success', text: 'This is a demo workspace. Support chat is not connected.' })}>Visit help centre <span>↗</span></button>
          </div>
          <button className="profile-mini" onClick={signOut}>
            <div className="avatar">{dashboard.user.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</div>
            <div><strong>{dashboard.user.name}</strong><small>Personal account</small></div>
            <span className="logout-icon">↪</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Personal banking <span>/</span> <strong>{page}</strong></div>
          <div className="top-actions">
            <span className="secure-pill"><i /> Secure connection</span>
            <button className="icon-btn" aria-label="Notifications" onClick={() => setNotice({ type: 'success', text: 'You are all caught up. No new notifications.' })}>♧<i /></button>
            <div className="top-avatar">{dashboard.user.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</div>
          </div>
        </header>

        <div className="content-area">
          {notice.text && (
            <div className={`toast ${notice.type}`}>
              <span>{notice.type === 'success' ? '✓' : '!'}</span>{notice.text}
              <button onClick={() => setNotice({ type: '', text: '' })}>×</button>
            </div>
          )}

          {page === 'Overview' && (
            <>
              <div className="page-heading">
                <div><span className="eyebrow">YOUR FINANCIAL OVERVIEW</span>
                  <h1>{greeting}, {dashboard.user.name.split(' ')[0]} <span className="wave">✦</span></h1>
                  <p>Here’s what’s happening with your money today.</p>
                </div>
                <button className="date-chip">▦ &nbsp;{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</button>
              </div>

              {budgets.filter((b) => b.status !== 'ok').map((b) => (
                <div key={b.category} className={`budget-alert ${b.status}`}>
                  <strong>{b.status === 'exceeded' ? 'Over budget' : 'Budget alert'}:</strong>{' '}
                  {b.category} is at {b.percent}% ({money(b.spent)} of {money(b.limit)} this month).
                  <button type="button" onClick={() => setPage('Budgets')}>View budgets</button>
                </div>
              ))}

              <section className="overview-grid">
                <div className="balance-card">
                  <div className="balance-card-head"><span>Total account balance</span><button onClick={() => setBalanceVisible(!balanceVisible)}>{balanceVisible ? '◉ Hide' : '◎ Show'}</button></div>
                  <div className="balance-amount">{balanceVisible ? money(dashboard.balance) : '₹ ••••••••'}</div>
                  <div className="account-meta"><span>Primary savings account</span><strong>{dashboard.user.accountNumber}</strong></div>
                  <div className="balance-decoration one" /><div className="balance-decoration two" />
                </div>

                <div className="metric-card">
                  <div className="metric-head"><span>Monthly income</span><span className="metric-icon income">↙</span></div>
                  <strong>{money(dashboard.monthlyIncome)}</strong><small><b className="positive">↑ Income</b> last 30 days</small>
                  <div className="metric-spark income-spark"><i /><i /><i /><i /><i /><i /><i /><i /></div>
                </div>

                <div className="metric-card">
                  <div className="metric-head"><span>Monthly expenses</span><span className="metric-icon expense">↗</span></div>
                  <strong>{money(dashboard.monthlyExpenses)}</strong><small><b className="neutral">↗ Spending</b> last 30 days</small>
                  <div className="metric-spark expense-spark"><i /><i /><i /><i /><i /><i /><i /><i /></div>
                </div>
              </section>

              <section className="quick-actions">
                <div><span className="eyebrow">QUICK ACCESS</span><h3>What would you like to do?</h3></div>
                <div className="quick-list">
                  <button onClick={() => openAction('transfer')}><span className="quick-icon blue">↗</span><span><b>Send money</b><small>Transfer to an account</small></span><i>→</i></button>
                  <button onClick={() => openAction('deposit')}><span className="quick-icon green">＋</span><span><b>Add money</b><small>Deposit to your account</small></span><i>→</i></button>
                  <button onClick={() => openAction('withdraw')}><span className="quick-icon orange">↓</span><span><b>Withdraw</b><small>Take out your money</small></span><i>→</i></button>
                  <button onClick={() => setPage('Transactions')}><span className="quick-icon purple">▤</span><span><b>Statements</b><small>View your activity</small></span><i>→</i></button>
                </div>
              </section>

              <section className="lower-grid">
                <div className="panel transactions-panel">
                  <div className="panel-heading"><div><span className="eyebrow">YOUR ACTIVITY</span><h3>Recent transactions</h3></div><button className="text-btn" onClick={() => setPage('Transactions')}>View all →</button></div>
                  <TransactionList items={dashboard.recentTransactions} compact />
                </div>
                <div className="panel spending-panel">
                  <div className="panel-heading"><div><span className="eyebrow">CASH FLOW</span><h3>Money movement</h3></div><span className="period-label">Recent activity</span></div>
                  <div className="chart-legend"><span><i className="legend-income" /> Income</span><span><i className="legend-expense" /> Expenses</span></div>
                  <div className="chart-wrap">
                    {chartData.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={{ top: 10, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#36a98b" stopOpacity={0.2} /><stop offset="100%" stopColor="#36a98b" stopOpacity={0} /></linearGradient>
                            <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8c91df" stopOpacity={0.18} /><stop offset="100%" stopColor="#8c91df" stopOpacity={0} /></linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf0f4" />
                          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#929aaa', fontSize: 11 }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#929aaa', fontSize: 10 }} tickFormatter={v => `₹${Math.round(v / 1000)}k`} />
                          <Tooltip formatter={v => money(v)} />
                          <Area type="monotone" dataKey="income" stroke="#36a98b" strokeWidth={2.5} fill="url(#incomeFill)" />
                          <Area type="monotone" dataKey="expenses" stroke="#8c91df" strokeWidth={2.5} fill="url(#expenseFill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : <div className="empty-chart">Your cash flow will appear here as you transact.</div>}
                  </div>
                </div>
              </section>
            </>
          )}

          {page === 'Transactions' && (
            <>
              <div className="page-heading"><div><span className="eyebrow">ACCOUNT ACTIVITY</span><h1>Transactions</h1><p>Keep track of every credit and debit in your account.</p></div><button className="primary-btn" onClick={() => openAction('transfer')}>＋ New transfer</button></div>
              <div className="statement-bar">
                <div><strong>Download statement</strong><small>Pick dates and get a CSV file you can open in Excel.</small></div>
                <label>From<input type="date" value={stmtFrom} max={stmtTo} onChange={e => setStmtFrom(e.target.value)} /></label>
                <label>To<input type="date" value={stmtTo} min={stmtFrom} onChange={e => setStmtTo(e.target.value)} /></label>
                <button className="primary-btn" type="button" onClick={downloadStatement}>Download CSV</button>
              </div>
              <div className="panel full-panel">
                <div className="transaction-toolbar">
                  <div className="filter-tabs">{['All', 'Income', 'Expenses'].map(x => <button key={x} className={filter === x ? 'selected' : ''} onClick={() => setFilter(x)}>{x}</button>)}</div>
                  <div className="search-box">⌕<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search transactions" /></div>
                </div>
                <TransactionList items={filteredTransactions} />
                {!filteredTransactions.length && <div className="empty-state">No transactions match your search.</div>}
              </div>
            </>
          )}

          {page === 'My cards' && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">CARDS & PAYMENTS</span>
                  <h1>My cards</h1>
                  <p>Manage your UniBank demo debit card.</p>
                </div>
              </div>

              <div className="cards-layout">
                <div
                  className="bank-card"
                  style={{
                    opacity: cardBlocked ? 0.62 : 1,
                    filter: cardBlocked ? 'grayscale(0.8)' : 'none',
                    transition: 'opacity 180ms ease, filter 180ms ease'
                  }}
                >
                  <div className="card-top">
                    <span>UNIBANK</span>
                    <span>◈</span>
                  </div>
                  <div className="chip">▦</div>
                  <div className="card-number">
                    {cardNumberVisible ? demoCardNumber : '••••  ••••  ••••  7710'}
                  </div>
                  <div className="card-bottom">
                    <span>{dashboard.user.name.toUpperCase()}</span>
                    <span>VISA</span>
                  </div>
                  {cardBlocked && (
                    <div style={{
                      marginTop: 12,
                      display: 'inline-block',
                      padding: '5px 10px',
                      borderRadius: 20,
                      background: 'rgba(255,255,255,0.18)',
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: 1
                    }}>
                      CARD BLOCKED
                    </div>
                  )}
                </div>

                <div className="panel card-details">
                  <span className="eyebrow">CARD DETAILS</span>
                  <h3>UniBank Debit Card</h3>
                  <p className="muted">Virtual demo card · Savings account</p>

                  <div className="detail-row">
                    <span>Card number</span>
                    <b>{cardNumberVisible ? demoCardNumber : '•••• •••• •••• 7710'}</b>
                  </div>
                  <div className="detail-row">
                    <span>Card holder</span>
                    <b>{dashboard.user.name}</b>
                  </div>
                  <div className="detail-row">
                    <span>Card type</span>
                    <b>Visa · Debit</b>
                  </div>
                  <div className="detail-row">
                    <span>Card status</span>
                    <b style={{ color: cardBlocked ? '#c45151' : '#269879' }}>
                      ● {cardBlocked ? 'Blocked (demo)' : 'Active (demo)'}
                    </b>
                  </div>

                  <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginTop: 22
                  }}>
                    <button
                      type="button"
                      className="outline-btn"
                      onClick={() => setCardNumberVisible(value => !value)}
                    >
                      {cardNumberVisible ? 'Hide card number' : 'Show card number'}
                    </button>
                    <button
                      type="button"
                      className="outline-btn"
                      onClick={copyCardNumber}
                    >
                      Copy card number
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      style={{
                        background: cardBlocked ? '#269879' : '#c45151',
                        borderColor: cardBlocked ? '#269879' : '#c45151'
                      }}
                      onClick={toggleCardBlock}
                    >
                      {cardBlocked ? 'Unblock demo card' : 'Block demo card'}
                    </button>
                  </div>

                  <div className="demo-disclaimer" style={{ marginTop: 20 }}>
                    Demo only: this fictional card number is for portfolio testing.
                    Card visibility and block status are simulated in this browser.
                    No real card or banking network is connected.
                  </div>
                </div>
              </div>
            </>
          )}

          {page === 'Analytics' && (
            <>
              <div className="page-heading"><div><span className="eyebrow">INSIGHTS</span><h1>Your analytics</h1><p>Understand your money habits at a glance.</p></div></div>
              <div className="analytics-grid">
                <div className="metric-card"><span>Lifetime income</span><strong>{money(transactions.filter(t => t.type === 'Credit' && t.description !== 'Opening balance' && t.category !== 'Savings').reduce((s, t) => s + t.amount, 0))}</strong></div>
                <div className="metric-card"><span>Lifetime expenses</span><strong>{money(transactions.filter(t => t.type === 'Debit' && t.category !== 'Savings').reduce((s, t) => s + t.amount, 0))}</strong></div>
                <div className="metric-card"><span>Total transactions</span><strong>{transactions.length}</strong></div>
              </div>

              <div className="panel donut-panel">
                <div className="panel-heading"><div><span className="eyebrow">SPENDING</span><h3>Where your money went (last 30 days)</h3></div>{spending && <span className="period-label">Total {money(spending.total)}</span>}</div>
                {spending && spending.categories.length ? (
                  <div className="donut-layout">
                    <div className="donut-wrap">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={spending.categories} dataKey="total" nameKey="category" innerRadius="60%" outerRadius="90%" paddingAngle={2}>
                            {spending.categories.map((c, i) => <Cell key={c.category} fill={PALETTE[i % PALETTE.length]} />)}
                          </Pie>
                          <Tooltip formatter={v => money(v)} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="donut-legend">
                      {spending.categories.map((c, i) => (
                        <li key={c.category}>
                          <i style={{ background: PALETTE[i % PALETTE.length] }} />
                          <span>{c.category}</span>
                          <b>{money(c.total)}</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : <div className="empty-state">No spending in the last 30 days.</div>}
              </div>
              <div className="panel analytics-panel"><div className="panel-heading"><div><span className="eyebrow">CASH FLOW</span><h3>Income vs expenses</h3></div></div><div className="large-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf0f4" /><XAxis dataKey="month" axisLine={false} tickLine={false} /><YAxis axisLine={false} tickLine={false} /><Tooltip formatter={v => money(v)} /><Area type="monotone" dataKey="income" stroke="#36a98b" fill="#36a98b" fillOpacity={0.12} /><Area type="monotone" dataKey="expenses" stroke="#8c91df" fill="#8c91df" fillOpacity={0.12} /></AreaChart></ResponsiveContainer></div></div>
            </>
          )}

          {page === 'Beneficiaries' && (
            <>
              <div className="page-heading"><div><span className="eyebrow">MANAGE YOUR CONTACTS</span><h1>Beneficiaries</h1><p>Save and manage the people you send money to.</p></div><button className="primary-btn" onClick={() => document.getElementById('add-beneficiary-form')?.scrollIntoView({ behavior: 'smooth' })}>＋ Add beneficiary</button></div>

              <div className="panel full-panel" style={{ marginBottom: 24 }}>
                <div className="panel-heading"><div><span className="eyebrow">SAVED CONTACTS</span><h3>Your beneficiaries</h3></div><span className="period-label">{beneficiaries.length} saved</span></div>
                {!beneficiaries.length ? <div className="empty-state">No beneficiaries yet. Add someone to make future transfers easier.</div> :
                  <div className="transaction-list">
                    {beneficiaries.map(item => (
                      <div className="transaction-row" key={item.id}>
                        <div className="avatar">{item.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()}</div>
                        <div className="transaction-info"><strong>{item.name}</strong><small>Account: {item.accountNumber}</small></div>
                        <div className="beneficiary-actions">
                          <button className="outline-btn" onClick={() => { openAction('transfer'); setSelectedBeneficiary(String(item.id)); }}>Send money</button>
                          <button className="outline-btn" onClick={() => deleteBeneficiary(item.id)}>Delete</button>
                        </div>
                      </div>
                    ))}
                  </div>}
              </div>

              <div className="panel full-panel" id="add-beneficiary-form">
                <div className="panel-heading"><div><span className="eyebrow">NEW CONTACT</span><h3>Add a beneficiary</h3></div></div>
                <form onSubmit={addBeneficiary} className="stack-form">
                  <label>Beneficiary name<input type="text" value={newBeneficiaryName} onChange={e => setNewBeneficiaryName(e.target.value)} placeholder="Enter account holder name" minLength="2" maxLength="80" required /></label>
                  <label>Account number<input type="text" value={newBeneficiaryAccount} onChange={e => setNewBeneficiaryAccount(e.target.value)} placeholder="Enter 8–18 digit account number" inputMode="numeric" maxLength="18" required /></label>
                  <button className="primary-btn" type="submit" disabled={addingBeneficiary}>{addingBeneficiary ? 'Saving…' : 'Save beneficiary'} →</button>
                  <p className="muted">Demo feature: beneficiary details are stored in your local UniBank demo database.</p>
                </form>
              </div>
            </>
          )}

          {page === 'Budgets' && (
            <>
              <div className="page-heading"><div><span className="eyebrow">MONTHLY LIMITS</span><h1>Budgets</h1><p>Set a limit for each category and watch it this month.</p></div></div>

              <div className="panel full-panel padded" style={{ marginBottom: 24 }}>
                <div className="panel-heading"><div><span className="eyebrow">THIS MONTH</span><h3>Your budgets</h3></div><span className="period-label">{budgets.length} set</span></div>
                {!budgets.length ? <div className="empty-state">No budgets yet. Add one below.</div> :
                  <div className="budget-list">
                    {budgets.map(b => (
                      <div className="budget-row" key={b.category}>
                        <div className="budget-top"><strong>{b.category}</strong><span>{money(b.spent)} of {money(b.limit)}</span></div>
                        <div className="progress"><div className={`progress-bar ${b.status}`} style={{ width: `${Math.min(b.percent, 100)}%` }} /></div>
                        <div className="budget-bottom">
                          <small>{b.percent}% used{b.status === 'exceeded' ? ' · over budget' : b.status === 'warning' ? ' · almost at the limit' : ''}</small>
                          <button className="text-btn" type="button" disabled={featureBusy} onClick={() => removeBudget(b.category)}>Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>}
              </div>

              <div className="panel full-panel padded">
                <div className="panel-heading"><div><span className="eyebrow">SET A LIMIT</span><h3>Add or change a budget</h3></div></div>
                <form className="stack-form" onSubmit={saveBudget}>
                  <label>Category
                    <select value={budgetCategory} onChange={e => setBudgetCategory(e.target.value)}>
                      {budgetCategories.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Monthly limit (INR)
                    <input type="number" min="1" step="0.01" value={budgetLimit} onChange={e => setBudgetLimit(e.target.value)} placeholder="e.g. 5000" required />
                  </label>
                  <button className="primary-btn" type="submit" disabled={featureBusy}>Save budget →</button>
                  <p className="muted">You will see an alert on the Overview page when a budget reaches 80%.</p>
                </form>
              </div>
            </>
          )}

          {page === 'Goals' && (
            <>
              <div className="page-heading"><div><span className="eyebrow">SAVE FOR SOMETHING</span><h1>Savings goals</h1><p>Move money into a goal and watch it grow.</p></div></div>

              {!goals.length ? <div className="panel empty-state" style={{ marginBottom: 24 }}>No goals yet. Create your first one below.</div> :
                <div className="goal-grid">
                  {goals.map(goal => (
                    <div className="panel goal-card" key={goal.id}>
                      <div className="goal-head"><strong>{goal.name}</strong><button className="text-btn" type="button" disabled={featureBusy} onClick={() => removeGoal(goal)}>Delete</button></div>
                      <div className="goal-amount">{money(goal.saved)} <span>of {money(goal.target)}</span></div>
                      <div className="progress"><div className="progress-bar ok" style={{ width: `${goal.percent}%` }} /></div>
                      <small className="muted">{goal.percent}% saved</small>
                      <div className="goal-actions">
                        <input type="number" min="0.01" step="0.01" placeholder="Amount" value={goalAmounts[goal.id] || ''} onChange={e => setGoalAmounts(prev => ({ ...prev, [goal.id]: e.target.value }))} />
                        <button className="primary-btn" type="button" disabled={featureBusy} onClick={() => goalMove(goal.id, 'add')}>Add</button>
                        <button className="outline-btn" type="button" disabled={featureBusy} onClick={() => goalMove(goal.id, 'withdraw')}>Take out</button>
                      </div>
                    </div>
                  ))}
                </div>}

              <div className="panel full-panel padded">
                <div className="panel-heading"><div><span className="eyebrow">NEW GOAL</span><h3>Create a savings goal</h3></div></div>
                <form className="stack-form" onSubmit={createGoal}>
                  <label>Goal name
                    <input value={newGoalName} onChange={e => setNewGoalName(e.target.value)} placeholder="e.g. Laptop fund" minLength="2" maxLength="40" required />
                  </label>
                  <label>Target amount (INR)
                    <input type="number" min="1" step="0.01" value={newGoalTarget} onChange={e => setNewGoalTarget(e.target.value)} placeholder="e.g. 60000" required />
                  </label>
                  <button className="primary-btn" type="submit" disabled={featureBusy}>Create goal →</button>
                </form>
              </div>
            </>
          )}

          {page === 'Payments' && (
            <>
              <div className="page-heading">
                <div><span className="eyebrow">BILLS & RECHARGES</span><h1>Payments</h1><p>Pay your everyday bills from your UniBank demo account.</p></div>
                <span className="date-chip">◈ Demo payments</span>
              </div>

              <div className="payment-category-grid">
                {[
                  ['Electricity', 'ϟ', 'Pay electricity bills'],
                  ['Water', '♒', 'Pay water bills'],
                  ['Mobile Recharge', '▣', 'Recharge mobile'],
                  ['Internet', '⌁', 'Pay internet bills']
                ].map(([category, icon, subtitle]) => (
                  <button
                    type="button"
                    key={category}
                    className={`payment-category ${paymentCategory === category ? 'selected' : ''}`}
                    onClick={() => setPaymentCategory(category)}
                  >
                    <span className="payment-category-icon">{icon}</span>
                    <strong>{category}</strong>
                    <small>{subtitle}</small>
                  </button>
                ))}
              </div>

              <div className="payments-layout">
                <div className="panel payment-form-panel">
                  <div className="panel-heading"><div><span className="eyebrow">MAKE A PAYMENT</span><h3>{paymentCategory}</h3></div><span className="payment-form-icon">₹</span></div>

                  <form onSubmit={submitPayment} className="stack-form">
                    <label>Payment category
                      <select value={paymentCategory} onChange={e => setPaymentCategory(e.target.value)}>
                        <option>Electricity</option>
                        <option>Water</option>
                        <option>Mobile Recharge</option>
                        <option>Internet</option>
                      </select>
                    </label>

                    <label>Provider / operator name
                      <input value={paymentProvider} onChange={e => setPaymentProvider(e.target.value)} placeholder="e.g. BESCOM, Airtel, Jio" maxLength="80" required />
                    </label>

                    <label>Customer / account reference
                      <input value={customerReference} onChange={e => setCustomerReference(e.target.value)} placeholder="Enter consumer number or mobile number" maxLength="60" required />
                    </label>

                    <label>Payment amount (INR)
                      <input type="number" min="0.01" max="10000000" step="0.01" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} placeholder="Enter amount" required />
                    </label>

                    <div className="available-balance"><span>Available balance</span><strong>{money(dashboard.balance)}</strong></div>

                    <button className="primary-btn full-btn" type="submit" disabled={paymentBusy}>
                      {paymentBusy ? 'Processing payment…' : 'Confirm payment'} <span>→</span>
                    </button>
                    <p className="muted payment-note">This is a simulated portfolio payment. No actual bill is paid and no service provider is contacted.</p>
                  </form>
                </div>

                <div className="panel payment-info-panel">
                  <span className="eyebrow">HOW IT WORKS</span>
                  <h3>Simple payments, one place.</h3>
                  <div className="payment-step"><span>1</span><div><strong>Choose a category</strong><small>Select the bill or recharge type.</small></div></div>
                  <div className="payment-step"><span>2</span><div><strong>Enter your details</strong><small>Provide the provider and reference number.</small></div></div>
                  <div className="payment-step"><span>3</span><div><strong>Confirm payment</strong><small>The demo balance and history will update.</small></div></div>
                  <div className="demo-disclaimer">No real bank, biller or payment gateway is connected.</div>
                </div>
              </div>

              <div className="panel full-panel payment-history-panel">
                <div className="panel-heading"><div><span className="eyebrow">YOUR PAYMENT ACTIVITY</span><h3>Recent bill payments</h3></div><span className="period-label">{payments.length} payments</span></div>
                {!payments.length ? <div className="empty-state">No bill payments yet. Your completed payments will appear here.</div> :
                  <div className="transaction-list">
                    {payments.map(item => (
                      <div className="transaction-row" key={item.id}>
                        <div className="transaction-symbol debit">₹</div>
                        <div className="transaction-info"><strong>{item.category} · {item.provider}</strong><small>{dateLabel(item.date)} · Ref: {item.customerReference}</small></div>
                        <div className="transaction-status"><small className="completed">Completed</small><strong className="debit-text">−{money(item.amount)}</strong></div>
                      </div>
                    ))}
                  </div>}
              </div>
            </>
          )}

          {page === 'Settings' && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">ACCOUNT PREFERENCES</span>
                  <h1>Settings</h1>
                  <p>Update your personal information and keep your account secure.</p>
                </div>
              </div>

              <div className="panel settings-panel" style={{ marginBottom: 24 }}>
                <div className="settings-row">
                  <div className="avatar large-avatar">
                    {dashboard.user.name.split(' ').map(x => x[0]).slice(0, 2).join('')}
                  </div>
                  <div>
                    <h3>{dashboard.user.name}</h3>
                    <p>{dashboard.user.email}</p>
                  </div>
                </div>
                <div className="detail-row"><span>Account number</span><b>{dashboard.user.accountNumber}</b></div>
                <div className="detail-row"><span>Account type</span><b>Personal savings (demo)</b></div>
                <div className="detail-row"><span>Currency</span><b>Indian Rupee (INR)</b></div>
              </div>

              <div className="panel full-panel" style={{ marginBottom: 24 }}>
                <div className="panel-heading">
                  <div><span className="eyebrow">PERSONAL INFORMATION</span><h3>Edit profile</h3></div>
                </div>
                <form className="stack-form" onSubmit={saveProfile}>
                  <label>Full name
                    <input value={profileName} onChange={e => setProfileName(e.target.value)} minLength="2" maxLength="80" required />
                  </label>
                  <label>Email address
                    <input type="email" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} required />
                  </label>
                  <button className="primary-btn" type="submit" disabled={profileBusy}>
                    {profileBusy ? 'Saving changes…' : 'Save profile'} →
                  </button>
                </form>
              </div>

              <div className="panel full-panel" style={{ marginBottom: 24 }}>
                <div className="panel-heading">
                  <div><span className="eyebrow">ACCOUNT SECURITY</span><h3>Change password</h3></div>
                </div>
                <form className="stack-form" onSubmit={savePassword}>
                  <label>Current password
                    <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
                  </label>
                  <label>New password
                    <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength="8" maxLength="128" autoComplete="new-password" required />
                  </label>
                  <label>Confirm new password
                    <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength="8" maxLength="128" autoComplete="new-password" required />
                  </label>
                  <p className="muted">Use at least 8 characters. Your new password is saved securely as a password hash.</p>
                  <button className="primary-btn" type="submit" disabled={passwordBusy}>
                    {passwordBusy ? 'Updating password…' : 'Update password'} →
                  </button>
                </form>
              </div>

              <div className="panel settings-panel">
                <button className="outline-btn" onClick={signOut}>Sign out of UniBank</button>
                <p className="muted" style={{ marginTop: 14 }}>UniBank is a portfolio demo. Do not use a real banking password.</p>
              </div>
            </>
          )}

          <footer className="app-footer">
            <span>© 2026 UniBank · Smart banking, made simple.</span>
            <span><i /> Demo environment · No real money is moved</span>
          </footer>
        </div>
      </main>

      {modal && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(''); }}>
          <form className="transaction-modal" onSubmit={submitTransaction}>
            <button type="button" className="modal-close" onClick={() => setModal('')}>×</button>
            <span className="eyebrow">{modal === 'transfer' ? 'SEND MONEY' : modal === 'deposit' ? 'ADD FUNDS' : 'CASH WITHDRAWAL'}</span>
            <h2>{modal === 'transfer' ? 'Make a transfer' : modal === 'deposit' ? 'Deposit money' : 'Withdraw money'}</h2>
            <p className="muted">{modal === 'transfer' ? 'Send funds to another demo account.' : 'Manage your UniBank demo balance.'}</p>

            {modal === 'transfer' && <>
              <label>Choose saved beneficiary
                <select value={selectedBeneficiary} onChange={e => { setSelectedBeneficiary(e.target.value); setBeneficiary(''); setAccountNumber(''); }}>
                  <option value="">Enter details manually</option>
                  {beneficiaries.map(item => <option key={item.id} value={item.id}>{item.name} · {item.accountNumber}</option>)}
                </select>
              </label>
              {!selectedBeneficiary && <>
                <label>Beneficiary name<input value={beneficiary} onChange={e => setBeneficiary(e.target.value)} placeholder="Enter account holder name" required minLength="2" /></label>
                <label>Account number<input value={accountNumber} onChange={e => setAccountNumber(e.target.value)} placeholder="8–18 digit account number" inputMode="numeric" required /></label>
              </>}
            </>}

            <label>Amount (INR)<div className="amount-input"><span>₹</span><input type="number" min="0.01" max="10000000" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" required /></div></label>
            <label>Description (optional)<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Add a note" /></label>
            <div className="available-balance"><span>Available balance</span><strong>{money(dashboard.balance)}</strong></div>
            <button className="primary-btn full-btn" disabled={busy}>{busy ? 'Processing…' : modal === 'transfer' ? 'Review & transfer' : modal === 'deposit' ? 'Confirm deposit' : 'Confirm withdrawal'} <span>→</span></button>
            <div className="modal-disclaimer">Demo transaction only. No real funds are transferred.</div>
          </form>
        </div>
      )}
    </div>
  );
}

function TransactionList({ items = [], compact = false }) {
  if (!items.length) return <div className="empty-state">No transactions yet. Your activity will show here.</div>;

  return (
    <div className="transaction-list">
      {items.map(tx => (
        <div className="transaction-row" key={tx.id}>
          <div className={`transaction-symbol ${tx.type === 'Credit' ? 'credit' : 'debit'}`}>{tx.type === 'Credit' ? '↓' : '↗'}</div>
          <div className="transaction-info"><strong>{tx.description}</strong><small>{dateLabel(tx.date)} · {tx.category} · {tx.reference}</small></div>
          <div className="transaction-status">
            {!compact && <small className="completed">{tx.status}</small>}
            <strong className={tx.type === 'Credit' ? 'positive' : 'debit-text'}>{tx.type === 'Credit' ? '+' : '−'}{money(tx.amount)}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}

export default App;