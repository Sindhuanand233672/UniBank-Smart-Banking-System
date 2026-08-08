# 🏦 UniBank – Smart Banking System

> A full-stack smart banking application built with **React.js, Flask, and SQLite**, providing a modern interface for managing balances, transactions, payments, and banking activities.

---

## 📌 Overview

**UniBank** is a full-stack banking application developed to simulate core banking operations through a clean and user-friendly web interface.

The application connects a **React.js frontend** with a **Flask REST API backend** and uses **SQLite** for persistent transaction and balance management.

The project focuses on implementing real-world banking workflows such as deposits, withdrawals, transfers, UPI payments, transaction history, balance tracking, and analytics.

---

## ✨ Features

### 💰 Account Management
- View current account balance
- Persistent balance storage using SQLite
- Account profile information
- Banking dashboard with transaction summary

### 💸 Banking Operations
- Deposit money
- Withdraw money
- Transfer money to another account
- UPI payments
- Electricity bill payments
- Mobile recharge
- Quick bank transfers

### 🔐 Validation & Security
- Transaction PIN verification
- Insufficient balance prevention
- Negative amount prevention
- Zero-value transaction prevention
- Invalid amount validation
- Receiver validation for transfers

### 📊 Transaction Management
- Persistent transaction history
- Transaction type and amount tracking
- Receiver information
- Date and time for transactions
- Transactions remain available after browser refresh and Flask restart

### 📈 Analytics
- Visual representation of transaction activity
- Transaction-based analytics using charts

### 🎨 User Interface
- Responsive banking dashboard
- Modern dark-blue banking theme
- Navigation sidebar
- Premium card interface
- Payments section
- Analytics section
- Security and settings sections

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
| Flask | REST API |
| Flask-CORS | Frontend-backend communication |
| SQLite | Database |
| REST APIs | Data exchange |

---

## 🏗️ System Architecture

```text
┌─────────────────────────────┐
│        React Frontend       │
│                             │
│  Dashboard                  │
│  Payments                   │
│  Analytics                  │
│  Security                   │
│  Settings                   │
└──────────────┬──────────────┘
               │
               │ REST API
               ▼
┌─────────────────────────────┐
│        Flask Backend        │
│                             │
│  Balance API                │
│  Deposit API                │
│  Withdraw API               │
│  Transfer API               │
│  Payment API                │
│  Transactions API           │
└──────────────┬──────────────┘
               │
               │ SQL
               ▼
┌─────────────────────────────┐
│          SQLite             │
│                             │
│  User                       │
│  Transactions               │
└─────────────────────────────┘
