# ⚡ QuizPulse — Online Quiz & Gamification Platform

QuizPulse is a full-stack, real-time quiz and gamification platform featuring role-based dashboards (Student, Instructor, Admin), live multiplayer rooms via Socket.IO, XP & badges, SMTP password recovery, and an automated Selenium E2E Testcase Dashboard.

---

## ✨ Key Features

- **Role-Based Access Control (RBAC):** Dedicated experiences for **Students**, **Instructors**, and **Admins**.
- **Live Multiplayer Arena:** Join rooms with a 6-digit PIN powered by **Socket.IO** with real-time leaderboards.
- **Gamification:** Earn XP, level up, unlock badges, and track analytics over time.
- **Instructor Studio:** Build quizzes, manage a reusable Question Bank, and view quiz analytics.
- **Security & Auth:** JWT + refresh-token rotation, mandatory profile email enforcement, and **SMTP (`nodemailer`)** password reset emails.
- **Automated Testing:** Unit/integration tests (`Vitest`) + **Selenium E2E Testcase Dashboard**.

---

## 🛠️ Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Zustand, React Query
- **Backend:** Node.js, Express, TypeScript, Prisma, PostgreSQL, Socket.IO, Redis (optional), Nodemailer
- **Testing:** Vitest, Selenium WebDriver (Python)

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Update `server/.env` with your database, JWT, and SMTP (`EMAIL_USER`, `EMAIL_PASS`) credentials.

### 3. Setup Database
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### 4. Run the Application
Open two terminals in the project root:
```bash
# Terminal 1 — Backend API
npm run dev:server

# Terminal 2 — Frontend Client
npm run dev:client
```

---

## 🧪 Running Tests

```bash
# TypeScript typecheck
npm run typecheck

# Unit & integration tests
npm test

# Selenium E2E tests + HTML Testcase Dashboard
python e2e/run_selenium_tests.py
```
