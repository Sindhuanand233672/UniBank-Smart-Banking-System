# 🏦 UniBank – Smart Banking System

> A full-stack smart banking application built with **React.js, Flask, and SQLite**, designed to simulate essential banking operations through a modern and user-friendly interface.

---

## 📌 Overview

**UniBank** is a full-stack banking application that simulates common banking activities such as deposits, withdrawals, transfers, UPI payments, transaction tracking, balance management, and analytics.

The application uses a **React.js frontend**, **Flask REST API backend**, and **SQLite database** to provide persistent data management and communication between the client and server.

The project demonstrates practical implementation of frontend development, backend API development, database operations, validation, and full-stack integration.

---

## ✨ Features

### 💰 Account Management

- View current account balance
- Persistent account balance using SQLite
- Display account and profile information
- Dashboard with total balance
- Total transaction count

### 💸 Banking Operations

- Deposit money
- Withdraw money
- Transfer money
- Send UPI payments
- Pay electricity bills
- Mobile recharge
- Quick bank transfer

### 🔐 Validation & Security

- Transaction PIN verification
- Insufficient balance prevention
- Negative deposit prevention
- Zero-value transaction prevention
- Invalid amount validation
- Receiver validation for transfers

### 📊 Transaction Management

- Persistent transaction history
- Transaction type tracking
- Transaction amount tracking
- Receiver information
- Date and time of transactions
- Transactions remain available after browser refresh
- Transaction data persists after Flask backend restart

### 📈 Analytics

- Transaction-based analytics
- Visual representation of banking activity
- Charts using Recharts

### 🎨 User Interface

- Modern banking dashboard
- Dark-blue banking theme
- Sidebar navigation
- Premium card interface
- Payments section
- Analytics section
- Security section
- Settings section
- Responsive and user-friendly layout

---

## 🛠️ Tech Stack

### Frontend

| Technology | Purpose |
|---|---|
| React.js | User interface |
| JavaScript | Application logic |
| HTML5 | Page structure |
| CSS3 | Styling |
| Axios | API communication |
| Recharts | Data visualization |

### Backend

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| Flask | REST API development |
| Flask-CORS | Cross-origin communication |
| SQLite | Database |
| REST APIs | Frontend-backend communication |

### Development Tools

| Tool | Purpose |
|---|---|
| Visual Studio Code | Development |
| Git | Version control |
| GitHub | Source code hosting |
| Chrome | Application testing |

---

## 🏗️ System Architecture

```text
                    ┌─────────────────────────┐
                    │     React Frontend      │
                    │                         │
                    │  Dashboard              │
                    │  Payments               │
                    │  Analytics              │
                    │  Security               │
                    │  Settings               │
                    └────────────┬────────────┘
                                 │
                                 │ HTTP / REST API
                                 ▼
                    ┌─────────────────────────┐
                    │     Flask Backend       │
                    │                         │
                    │  Balance API            │
                    │  Deposit API            │
                    │  Withdraw API            │
                    │  Transfer API            │
                    │  Payment API             │
                    │  Transactions API       │
                    └────────────┬────────────┘
                                 │
                                 │ SQL
                                 ▼
                    ┌─────────────────────────┐
                    │        SQLite           │
                    │                         │
                    │  User Data              │
                    │  Transaction Data       │
                    └─────────────────────────┘
```

---

## 📂 Project Structure

```text
UniBank-Smart-Banking-System/
│
├── backend/
│   ├── app.py
│   ├── app_backup.py
│   ├── bank.py
│   ├── main.py
│   ├── data.json
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── App.js
│   │   ├── App.css
│   │   ├── App.test.js
│   │   ├── index.js
│   │   └── index.css
│   ├── package.json
│   └── package-lock.json
│
├── .gitignore
└── README.md
```

---

## 🔌 Backend API

| Endpoint | Method | Description |
|---|---|---|
| `/balance` | GET | Retrieves account balance |
| `/deposit` | POST | Deposits money into the account |
| `/withdraw` | POST | Withdraws money from the account |
| `/transfer` | POST | Transfers money to another account |
| `/payment` | POST | Processes payments |
| `/transactions` | GET | Retrieves transaction history |

---

## 🔒 Transaction Validation

The application validates transactions before updating the account.

The following validations are implemented:

```text
✓ Amount must be greater than ₹0
✓ Negative deposits are prevented
✓ Zero-value transactions are prevented
✓ Invalid amounts are rejected
✓ Insufficient balance is prevented
✓ Receiver is required for transfers
✓ Transaction PIN is verified
```

This helps prevent invalid banking operations and maintains consistent transaction data.

---

# 🚀 How to Run the Project

Follow the steps below to run UniBank locally.

## 1. Clone the Repository

Open a terminal and run:

```bash
git clone https://github.com/Sindhuanand233672/UniBank-Smart-Banking-System.git
```

Move into the project directory:

```bash
cd UniBank-Smart-Banking-System
```

---

## 2. Start the Flask Backend

Open a terminal inside the project directory.

Navigate to the backend:

```bash
cd backend
```

Install the required Python dependencies:

```bash
pip install -r requirements.txt
```

Start the Flask server:

```bash
python app.py
```

The backend will run at:

```text
http://127.0.0.1:5000
```

Keep this terminal running.

---

## 3. Start the React Frontend

Open a **second terminal**.

Navigate to the frontend:

```bash
cd frontend
```

Install the required Node.js dependencies:

```bash
npm install
```

Start the React development server:

```bash
npm start
```

The frontend will run at:

```text
http://localhost:3000
```

Open the URL in your browser to access the UniBank application.

---

## 🔄 Running Both Servers

You need **two terminals** running at the same time:

### Terminal 1 – Flask Backend

```bash
cd backend
python app.py
```

Backend:

```text
http://127.0.0.1:5000
```

### Terminal 2 – React Frontend

```bash
cd frontend
npm start
```

Frontend:

```text
http://localhost:3000
```

The React frontend communicates with the Flask backend through REST APIs.

---

## 💡 Key Learning Outcomes

This project provided practical experience in:

- React component development
- React state management
- JavaScript application logic
- REST API integration
- Axios-based API communication
- Flask backend development
- SQLite database operations
- SQL queries
- Transaction management
- Frontend-backend integration
- Input validation
- Persistent data storage
- Data visualization
- Git and GitHub version control

---

## 🔮 Future Enhancements

The following features can be added in future versions:

### 🔐 Authentication

- User registration
- Secure login system
- Password hashing
- JWT-based authentication
- Session management

### 🏦 Banking Features

- Multiple user accounts
- Multiple bank accounts
- Beneficiary management
- Transaction search and filtering
- Scheduled payments
- Recurring payments
- Account statement generation

### 💳 Payments

- Real payment gateway integration
- UPI QR code payments
- Payment confirmation
- Payment notifications
- Failed payment handling

### 📩 Notifications

- Email transaction notifications
- SMS notifications
- Low-balance alerts
- Payment reminders

### ☁️ Deployment

- Deploy the React frontend to a cloud platform
- Deploy the Flask backend to a cloud platform
- Use a production database
- Configure environment variables
- Set up CI/CD

### 📱 User Experience

- Improved mobile responsiveness
- Advanced dashboard analytics
- Dark/light theme customization
- Improved accessibility
- Enhanced error messages and loading states

### 🛡️ Security

- Role-based access control
- API authentication
- Secure password storage
- Rate limiting
- Improved transaction authorization
- Production-grade security practices

---

## 🧪 Testing

The application was tested for important banking scenarios including:

- Successful deposits
- Successful withdrawals
- Successful transfers
- Successful UPI payments
- Insufficient balance
- Invalid amounts
- Zero-value transactions
- Negative amounts
- Missing transfer receiver
- Transaction persistence
- Balance persistence
- Browser refresh behavior
- Flask backend restart behavior

---

## 📈 Project Highlights

```text
Frontend       → React.js
Backend        → Flask
Database       → SQLite
API            → REST
Charts         → Recharts
Communication  → Axios
Version Control → Git + GitHub
```

The project demonstrates how a frontend application can communicate with a backend API and persist financial transaction data using a relational database.

---

## 👩‍💻 Author

### Sindhu A

**B.E. – Artificial Intelligence & Machine Learning**

Interested in software development, full-stack development, and building practical applications.

### Connect With Me

- 🐙 GitHub: [Sindhuanand233672](https://github.com/Sindhuanand233672)
- 💼 LinkedIn: [LinkedIn Profile](https://www.linkedin.com/)

---

## ⭐ Project

If you find this project useful or interesting, consider giving the repository a ⭐ on GitHub.

---

> **UniBank – A practical full-stack banking application demonstrating React, Flask, SQLite, REST APIs, validation, persistence, and data visualization.**
