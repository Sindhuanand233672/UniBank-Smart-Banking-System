import React, { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend
} from "recharts";

function App() {

  // ================= LOGIN STATES =================

  const [loggedIn, setLoggedIn] = useState(
    () => localStorage.getItem("unibank_loggedIn") === "true"
);

  const [username, setUsername] = useState("");

  const [password, setPassword] = useState("");

  // SAVED PASSWORD
  const [savedPassword, setSavedPassword] = useState(
    () => localStorage.getItem("unibank_password") || "123321"
);

    const [transactionPin] = useState("7777");

  // ================= APP STATES =================

 const [balance, setBalance] = useState(0);

  const [amount, setAmount] = useState("");

  const [receiver, setReceiver] = useState("");

  const [transactions, setTransactions] =
    useState([]);

  const [theme, setTheme] = useState("dark");

  const [fraudAlert, setFraudAlert] =
    useState(false);

  const [activePage, setActivePage] =
    useState("dashboard");
    // ================= LOAD SAVED DATA =================

useEffect(() => {
    if (!loggedIn) return;

    const loadBankData = async () => {
        try {
            // Load saved balance
            const balanceResponse = await axios.get(
                "http://127.0.0.1:5000/balance?pin=7777"
            );

            setBalance(balanceResponse.data.balance);

            // Load saved transactions
            const transactionsResponse = await axios.get(
                "http://127.0.0.1:5000/transactions"
            );

            setTransactions(transactionsResponse.data);

        } catch (error) {
            console.error("Failed to load bank data:", error);
        }
    };

    loadBankData();
}, [loggedIn]);

  // ================= LOGIN FUNCTION =================

 const handleLogin = () => {

    if (
        username === "admin" &&
        password === savedPassword
    ) {

        alert("Login Successful ✅");

        setLoggedIn(true);

        localStorage.setItem(
            "unibank_loggedIn",
            "true"
        );

    } else {

        alert("Invalid Username or Password ❌");

    }
};

  // ================= LOGOUT =================

  const handleLogout = () => {

    alert("Logged Out Successfully");

    setLoggedIn(false);

    localStorage.removeItem(
        "unibank_loggedIn"
    );

    setUsername("");

    setPassword("");
};

  // ================= THEME =================

  const toggleTheme = () => {

    if (theme === "dark") {

      setTheme("light");

    } else if (theme === "light") {

      setTheme("pink");

    } else {

      setTheme("dark");
    }
  };

  // ================= CHECK BALANCE =================

  const checkBalance = async () => {

    const enteredPin = prompt(
      "Enter 4 Digit Transaction PIN"
    );
  
    if (enteredPin !== transactionPin) {
  
      alert("Invalid Transaction PIN");
  
      return;
    }
  
    try {
  
      const response = await axios.get(
        "http://127.0.0.1:5000/balance?pin=7777"
      );
  
      setBalance(response.data.balance);
  
      alert(
        `Current Balance: ₹${response.data.balance}`
      );
  
    } catch (error) {
  
      alert("Failed to fetch balance");
    }
  };
  // ================= DEPOSIT =================

  const depositMoney = async () => {

    const enteredPin = prompt(
        "Enter 4 Digit Transaction PIN"
    );

    if (enteredPin !== transactionPin) {
        alert("Invalid Transaction PIN");
        return;
    }

    if (!amount || Number(amount) <= 0) {
        alert("Enter amount");
        return;
    }

    try {

        await axios.post(
            `http://127.0.0.1:5000/deposit?amount=${amount}`
        );

        // Get updated balance
        const balanceResponse = await axios.get(
            "http://127.0.0.1:5000/balance?pin=7777"
        );

        setBalance(balanceResponse.data.balance);

        // Get updated transactions
        const transactionsResponse = await axios.get(
            "http://127.0.0.1:5000/transactions"
        );

        setTransactions(transactionsResponse.data);

        alert(`₹${amount} deposited successfully ✅`);

        setAmount("");

    } catch (error) {

        console.error(error);

        alert("Deposit failed");
    }
};
  // ================= WITHDRAW =================

  const withdrawMoney = async () => {

    const enteredPin = prompt(
        "Enter 4 Digit Transaction PIN"
    );

    if (enteredPin !== transactionPin) {
        alert("Invalid Transaction PIN");
        return;
    }

    if (!amount || Number(amount) <= 0) {
        alert("Enter amount");
        return;
    }

    try {

        await axios.post(
            `http://127.0.0.1:5000/withdraw?amount=${amount}&pin=7777`
        );

        // Get updated balance
        const balanceResponse = await axios.get(
            "http://127.0.0.1:5000/balance?pin=7777"
        );

        setBalance(balanceResponse.data.balance);

        // Get updated transactions
        const transactionsResponse = await axios.get(
            "http://127.0.0.1:5000/transactions"
        );

        setTransactions(transactionsResponse.data);

        alert(`₹${amount} withdrawn successfully ✅`);

        setAmount("");

    } catch (error) {

        console.error(error);

        if (error.response?.data?.message) {
            alert(error.response.data.message);
        } else {
            alert("Withdraw failed");
        }
    }
};

  // ================= TRANSFER =================

const transferMoney = async () => {

    const enteredPin = prompt(
        "Enter 4 Digit Transaction PIN"
    );

    if (enteredPin !== transactionPin) {
        alert("Invalid Transaction PIN");
        return;
    }

    if (!amount || Number(amount) <= 0 || !receiver) {
        alert("Enter amount and receiver account number");
        return;
    }

    if (receiver.length !== 10) {
        alert(
            "⚠ Receiver Account Number must be exactly 10 digits"
        );
        return;
    }

    try {

        await axios.post(
            `http://127.0.0.1:5000/transfer?amount=${amount}&receiver=${receiver}`
        );

        // Get updated balance
        const balanceResponse = await axios.get(
            "http://127.0.0.1:5000/balance?pin=7777"
        );

        setBalance(balanceResponse.data.balance);

        // Get updated transactions
        const transactionsResponse = await axios.get(
            "http://127.0.0.1:5000/transactions"
        );

        setTransactions(transactionsResponse.data);

        // Fraud alert for large transfers
        if (Number(amount) >= 10000) {
            setFraudAlert(true);
        } else {
            setFraudAlert(false);
        }

        alert(
            `₹${amount} transferred to ${receiver} successfully ✅`
        );

        setAmount("");
        setReceiver("");

    } catch (error) {

        console.error(error);

        if (error.response?.data?.message) {
            alert(error.response.data.message);
        } else {
            alert("Transfer failed");
        }
    }
};
  // ================= PDF =================

  const downloadPDF = () => {

    const content = `
UniBank Statement

Current Balance: ₹${balance}

Transactions:
${transactions
  .map(
    (t) =>
      `${t.type} - ₹${t.amount}`
  )
  .join("\n")}
`;

    const blob = new Blob([content], {
      type: "text/plain"
    });

    const link = document.createElement("a");

    link.href = URL.createObjectURL(blob);

    link.download =
      "UniBank_Statement.txt";

    link.click();
  };

  // ================= SETTINGS =================

  const changePassword = () => {

    const oldPassword = prompt(
      "Enter Old Password"
    );
  
    if (oldPassword !== savedPassword) {
  
      alert("Old Password Incorrect");
  
      return;
    }
  
    const newPassword = prompt(
      "Enter New Password"
    );
  
    if (!newPassword) {
  
      alert("Password cannot be empty");
  
      return;
    }
  
    const confirmPassword = prompt(
      "Confirm New Password"
    );
  
    if (newPassword !== confirmPassword) {
  
      alert("Passwords do not match");
  
      return;
    }
  
    setSavedPassword(newPassword);

localStorage.setItem(
    "unibank_password",
    newPassword
);
    alert(
      "Password Updated Successfully ✅"
    );
  };

  const updateMobile = () => {

    const mobile = prompt(
      "Enter New Mobile Number"
    );

    if (mobile) {

      alert(
        `Mobile Number Updated to ${mobile}`
      );
    }
  };

  const enableNotifications = () => {

    alert(
      "Notifications Enabled Successfully"
    );
  };

  // ================= ANALYTICS =================

  const chartData =
    transactions.length > 0
      ? transactions.map((t) => ({
          name: t.type,
          value: Number(t.amount)
        }))
      : [
          {
            name: "No Transactions",
            value: 1
          }
        ];

  const COLORS = [
    "#00C49F",
    "#0088FE",
    "#FF8042",
    "#FFBB28"
  ];

  // ================= LOGIN SCREEN =================

  if (!loggedIn) {

    return (

      <div className={`app ${theme}`}>

        <div className="login-screen">

          <div className="login-card">

            <h1>UniBank Login</h1>

            <input
              type="text"
              placeholder="Username"
              className="login-input"
              value={username}
              onChange={(e) =>
                setUsername(e.target.value)
              }
            />

            <input
              type="password"
              placeholder="Password"
              className="login-input"
              value={password}
              onChange={(e) =>
                setPassword(e.target.value)
              }
            />

            <button
              className="login-btn"
              onClick={handleLogin}
            >
              Login
            </button>

          </div>

        </div>

      </div>
    );
  }

  // ================= MAIN UI =================

  return (

    <div className={`app ${theme}`}>

      {/* SIDEBAR */}

      <div className="sidebar">

        <h1 className="logo">
          <span>U</span>niBank
        </h1>

        <div className="sidebar-menu">

          <div
            className={`menu-item ${
              activePage === "dashboard"
                ? "active"
                : ""
            }`}
            onClick={() =>
              setActivePage("dashboard")
            }
          >
            🏠 Dashboard
          </div>

          <div
            className={`menu-item ${
              activePage === "payments"
                ? "active"
                : ""
            }`}
            onClick={() =>
              setActivePage("payments")
            }
          >
            💳 Payments
          </div>

          <div
            className={`menu-item ${
              activePage === "analytics"
                ? "active"
                : ""
            }`}
            onClick={() =>
              setActivePage("analytics")
            }
          >
            📊 Analytics
          </div>

          <div
            className={`menu-item ${
              activePage === "security"
                ? "active"
                : ""
            }`}
            onClick={() =>
              setActivePage("security")
            }
          >
            🔐 Security
          </div>

          <div
            className={`menu-item ${
              activePage === "settings"
                ? "active"
                : ""
            }`}
            onClick={() =>
              setActivePage("settings")
            }
          >
            ⚙ Settings
          </div>

        </div>

      </div>

      {/* MAIN CONTENT */}

      <div className="main-content">

        {/* ================= DASHBOARD ================= */}

{activePage === "dashboard" && (

<>

  <div className="topbar">

    <h1>
      Hello Sindhu 👋
    </h1>

    <div>

      <button
        className="logout-btn"
        onClick={handleLogout}
      >
        Logout
      </button>

      <button
        className="theme-btn"
        onClick={toggleTheme}
      >
        {theme === "dark"
          ? "Light ☀"
          : theme === "light"
          ? "Pink 🌸"
          : "Dark 🌙"}
      </button>

    </div>

  </div>

  {fraudAlert && (

    <div className="alert-box">
      🚨 Suspicious Transaction Detected!
    </div>

  )}

  {/* STATS */}

  <div className="stats-grid">

    <div className="stat-card">

      <h3>Total Balance</h3>

      <h1>₹ {balance}</h1>

    </div>

    <div className="stat-card">

      <h3>Total Transactions</h3>

      <h1>{transactions.length}</h1>

    </div>

    <div className="stat-card">

      <h3>Bank Name</h3>

      <h1>UniBank</h1>

    </div>

  </div>

  {/* BANK CARD */}

  <div className="bank-card">

    <h1>UniBank Premium Card</h1>

    <h2>
      4587 9632 1045 2210
    </h2>

    <div className="card-details">

      <div>

        <p>Card Holder</p>

        <h3>Sindhu</h3>

      </div>

      <div>

        <p>Expiry</p>

        <h3>12/29</h3>

      </div>

      <div>

        <p>CVV</p>

        <h3>456</h3>

      </div>

    </div>

  </div>

  {/* MAIN GRID */}

  <div className="middle-grid">

    {/* LEFT */}

    <div className="transaction-section">

      <h2>
        Current Balance: ₹ {balance}
      </h2>

      <input
        type="number"
        placeholder="Enter Amount"
        value={amount}
        onChange={(e) =>
          setAmount(e.target.value)
        }
      />

      <input
        type="text"
        placeholder="Receiver Account Number"
        value={receiver}
        onChange={(e) =>
          setReceiver(e.target.value)
        }
      />

      <div className="btn-group">

        <button onClick={checkBalance}>
          Check Balance
        </button>

        <button onClick={depositMoney}>
          Deposit
        </button>

        <button onClick={withdrawMoney}>
          Withdraw
        </button>

        <button onClick={transferMoney}>
          Transfer
        </button>

        <button onClick={downloadPDF}>
          PDF Statement
        </button>

      </div>

      {/* HISTORY */}

      <div className="history-box">

        <h2>Recent Transactions</h2>

        <div className="history-scroll">

          {transactions.length === 0 ? (

            <div className="history-card">

              <h3>No Transactions Yet</h3>

              <p>
                Your transaction history
                will appear here.
              </p>

            </div>

          ) : (

            transactions.map((t, index) => (

              <div
                key={index}
                className="history-card"
              >

                <h3>{t.type}</h3>

                <p>
                  Amount: ₹{t.amount}
                </p>

                {t.receiver && (

                  <p>
                    Receiver:
                    {t.receiver}
                  </p>
                  

                )}
                {t.date_time && (
  <p>
    Date: {t.date_time}
  </p>
)}

              </div>

            ))

          )}

        </div>

      </div>

    </div>

    {/* RIGHT */}

    <div className="right-panel">

      {/* PROFILE */}

      <div className="profile-card">

        <h1>👤 Profile</h1>

        <h3>Name: Sindhu</h3>

        <h3>Bank: UniBank</h3>

        <h3>
          Account:
          458796321045
        </h3>

        <h3>
          IFSC:
          UNIB0001234
        </h3>

      </div>

      {/* ANALYTICS */}

      <div className="analytics-card">

        <h1>Analytics</h1>

        <PieChart
          width={350}
          height={300}
        >

          <Pie
            data={chartData}
            dataKey="value"
            outerRadius={100}
            label
          >

            {chartData.map(
              (entry, index) => (

                <Cell
                  key={index}
                  fill={
                    COLORS[
                      index %
                        COLORS.length
                    ]
                  }
                />

              )
            )}

          </Pie>

          <Tooltip />

          <Legend />

        </PieChart>

      </div>

    </div>

  </div>

</>

)}

        {/* ================= PAYMENTS ================= */}

{activePage === "payments" && (

<div className="page-box">

  <h1>💳 Payments</h1>

  <p
    style={{
      marginBottom: "25px",
      fontSize: "24px"
    }}
  >
    Manage all banking payments here.
  </p>

  <button
  className="setting-btn"
  onClick={async () => {

  const upiId = prompt("Enter UPI ID");
  const paymentAmount = prompt("Enter Amount");

  if (!upiId || !paymentAmount) {
    return;
  }

  const amount = Number(paymentAmount);

  if (amount <= 0) {
    alert("Enter a valid amount");
    return;
  }

  try {

    const response = await fetch(
      `http://127.0.0.1:5000/payment?type=UPI%20Payment&amount=${amount}&receiver=${encodeURIComponent(upiId)}`,
      {
        method: "POST"
      }
    );

    const data = await response.json();

    if (!response.ok) {
      alert(data.message);
      return;
    }

    alert(`₹${amount} sent to ${upiId} successfully ✅`);

    // Get latest balance from database
    const balanceResponse = await fetch(
      "http://127.0.0.1:5000/balance?pin=7777"
    );

    const balanceData = await balanceResponse.json();

    setBalance(balanceData.balance);

    // Get latest transactions from database
    const transactionResponse = await fetch(
      "http://127.0.0.1:5000/transactions"
    );

    const transactionData = await transactionResponse.json();

    setTransactions(transactionData);

  } catch (error) {

    console.error(error);
    alert("Unable to connect to backend");

  }

}}
>
  Send UPI Payment
</button>

     {/* ================= ELECTRICITY BILL ================= */}

     <button
      className="setting-btn"
      onClick={async () => {

  const consumerNumber = prompt("Enter Electricity Consumer Number");
  const paymentAmount = prompt("Enter Bill Amount");

  if (!consumerNumber || !paymentAmount) {
    return;
  }

  const amount = Number(paymentAmount);

  if (amount <= 0) {
    alert("Enter a valid amount");
    return;
  }

  try {

    const response = await fetch(
      `http://127.0.0.1:5000/payment?type=Electricity%20Bill&amount=${amount}&receiver=${encodeURIComponent(consumerNumber)}`,
      {
        method: "POST"
      }
    );

    const data = await response.json();

    if (!response.ok) {
      alert(data.message);
      return;
    }

    alert(`₹${amount} Electricity Bill paid successfully ✅`);

    // Get updated balance
    const balanceResponse = await fetch(
      "http://127.0.0.1:5000/balance?pin=7777"
    );

    const balanceData = await balanceResponse.json();

    setBalance(balanceData.balance);

    // Get updated transactions
    const transactionResponse = await fetch(
      "http://127.0.0.1:5000/transactions"
    );

    const transactionData = await transactionResponse.json();

    setTransactions(transactionData);

  } catch (error) {

    console.error(error);
    alert("Unable to connect to backend");

  }
}}
    >
      Pay Electricity Bill
    </button>

    {/* ================= MOBILE RECHARGE ================= */}

    <button
      className="setting-btn"
     onClick={async () => {

  const mobileNumber = prompt("Enter Mobile Number");
  const paymentAmount = prompt("Enter Recharge Amount");

  if (!mobileNumber || !paymentAmount) {
    return;
  }

  const amount = Number(paymentAmount);

  if (amount <= 0) {
    alert("Enter a valid amount");
    return;
  }

  try {

    const response = await fetch(
      `http://127.0.0.1:5000/payment?type=Mobile%20Recharge&amount=${amount}&receiver=${encodeURIComponent(mobileNumber)}`,
      {
        method: "POST"
      }
    );

    const data = await response.json();

    if (!response.ok) {
      alert(data.message);
      return;
    }

    alert(
      `₹${amount} recharge successful for ${mobileNumber} ✅`
    );

    // Update balance from database
    const balanceResponse = await fetch(
      "http://127.0.0.1:5000/balance?pin=7777"
    );

    const balanceData = await balanceResponse.json();

    setBalance(balanceData.balance);

    // Update transactions from database
    const transactionResponse = await fetch(
      "http://127.0.0.1:5000/transactions"
    );

    const transactionData = await transactionResponse.json();

    setTransactions(transactionData);

  } catch (error) {

    console.error(error);
    alert("Unable to connect to backend");

  }

}}
    >
      Mobile Recharge
    </button>

    {/* ================= QUICK BANK TRANSFER ================= */}

    <button
      className="setting-btn"
      onClick={async () => {

  const accountNumber = prompt(
    "Enter Receiver Account Number"
  );

  const paymentAmount = prompt(
    "Enter Transfer Amount"
  );

  if (!accountNumber || !paymentAmount) {
    return;
  }

  const amount = Number(paymentAmount);

  if (amount <= 0) {
    alert("Enter a valid amount");
    return;
  }

  try {

    const response = await fetch(
      `http://127.0.0.1:5000/payment?type=Bank%20Transfer&amount=${amount}&receiver=${encodeURIComponent(accountNumber)}`,
      {
        method: "POST"
      }
    );

    const data = await response.json();

    if (!response.ok) {
      alert(data.message);
      return;
    }

    alert(
      `₹${amount} transferred to ${accountNumber} successfully ✅`
    );

    // Get updated balance
    const balanceResponse = await fetch(
      "http://127.0.0.1:5000/balance?pin=7777"
    );

    const balanceData = await balanceResponse.json();

    setBalance(balanceData.balance);

    // Get updated transactions
    const transactionResponse = await fetch(
      "http://127.0.0.1:5000/transactions"
    );

    const transactionData = await transactionResponse.json();

    setTransactions(transactionData);

  } catch (error) {

    console.error(error);
    alert("Unable to connect to backend");

  }

}}
    >
      Quick Bank Transfer
    </button>

  </div>

)}

        {/* ANALYTICS */}

        {activePage === "analytics" && (

          <div className="page-box">

            <h1>📊 Banking Analytics</h1>

            <p
              style={{
                marginBottom: "30px",
                fontSize: "22px"
              }}
            >
              Track your banking activities
              visually.
            </p>

            <PieChart
              width={500}
              height={350}
            >

              <Pie
                data={chartData}
                dataKey="value"
                outerRadius={120}
                label
              >

                {chartData.map(
                  (entry, index) => (

                    <Cell
                      key={index}
                      fill={
                        COLORS[
                          index %
                            COLORS.length
                        ]
                      }
                    />

                  )
                )}

              </Pie>

              <Tooltip />

              <Legend />

            </PieChart>

          </div>
        )}

        {/* ================= SECURITY ================= */}

{activePage === "security" && (

<div className="page-box">

  <h1>🔐 Security Dashboard</h1>

  {/* ================= SECURITY CARDS ================= */}

  <div
    className="security-card safe"
    onClick={() =>
      alert(
        "Your bank account is fully protected with advanced encryption."
      )
    }
    style={{ cursor: "pointer" }}
  >
    ✅ Account Protected
  </div>

  <div
    className="security-card warning"
    onClick={() =>
      alert(
        "Fraud detection system is actively monitoring suspicious activities."
      )
    }
    style={{ cursor: "pointer" }}
  >
    ⚠ Fraud Detection Enabled
  </div>

  <div
    className="security-card"
    onClick={() =>
      alert(
        "2FA Authentication is currently enabled for your account security."
      )
    }
    style={{ cursor: "pointer" }}
  >
    🔒 2FA Authentication Active
  </div>

  {/* ================= BUTTONS ================= */}

  <div className="security-btn-group">

    <button
      className="setting-btn"
      onClick={() => {

        alert(
          "Security Scan Completed Successfully ✅"
        );

      }}
    >
      Run Security Scan
    </button>

    <button
      className="setting-btn"
      onClick={() => {

        alert(
          "All devices logged out successfully ✅"
        );

      }}
    >
      Logout From All Devices
    </button>

    <button
      className="setting-btn"
      onClick={() => {

        alert(
          "Your account has been temporarily locked 🔒"
        );

      }}
    >
      Lock Account
    </button>

  </div>

</div>

)}

        {/* SETTINGS */}

        {activePage === "settings" && (

          <div className="page-box">

            <h1>⚙ Settings</h1>

            <button
              className="setting-btn"
              onClick={changePassword}
            >
              Change Password
            </button>

            <button
              className="setting-btn"
              onClick={updateMobile}
            >
              Update Mobile Number
            </button>

            <button
              className="setting-btn"
              onClick={enableNotifications}
            >
              Enable Notifications
            </button>

            <button
              className="setting-btn"
              onClick={toggleTheme}
            >
              Toggle Theme
            </button>

          </div>
        )}

      </div>

    </div>
  );
}

export default App;