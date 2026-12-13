# QuizPulse — Complete Project Audit (`PROJECT_AUDIT.md`)

**Date:** December 13, 2026  
**Repository:** `h:\My projects\System Design` (Monorepo with `@quizpulse/server` and `@quizpulse/client`)

---

## 1. Existing Project Architecture
QuizPulse is structured as a TypeScript npm workspaces monorepo (`"workspaces": ["client", "server"]`):
- **Frontend (`client/`):** React 18 SPA bundled with Vite, styled with Tailwind CSS (`index.css` CSS variables for Light/Dark/System themes), client-side routing via `react-router-dom` v7, global auth/theme state in Zustand (`auth.store.ts`, `theme.store.ts`), and server-state caching/mutations via TanStack React Query v5.
- **Backend (`server/`):** Express 4 REST API + Socket.IO 4 real-time multiplayer server (`live.gateway.ts`), modularized under `server/src/modules/` (`auth`, `users`, `quizzes`, `attempts`, `sessions`, `gamification`, `notifications`, `analytics`, `admin`, `roles`, `scoring`), with Zod request validation, Pino structured/plain-text logging, Helmet security headers, and `express-rate-limit`.
- **Database (`server/prisma/`):** PostgreSQL managed via Prisma ORM v6 (`schema.prisma`), with 3 existing versioned migrations under `server/prisma/migrations/` and an idempotent seed script (`seed.ts`). Redis (`ioredis` + `@socket.io/redis-adapter`) is supported optionally for multi-node Socket.IO scaling and gracefully falls back to single-node mode when unavailable.

---

## 2. Frontend Technologies
- **Core:** `react` `^18.3.1`, `react-dom` `^18.3.1`, `typescript` `^5.8.2`, `vite` `^4.3.4` (`@vitejs/plugin-react`)
- **State & Networking:** `@tanstack/react-query` `^5.69.0`, `zustand` `^5.0.3`, `socket.io-client` `^4.8.1`
- **Forms & Validation:** `react-hook-form` `^7.54.2`, `@hookform/resolvers` `^3.10.0`, `zod` `^3.24.2`
- **UI & Styling:** `tailwindcss` `^3.4.17`, `lucide-react` `^0.483.0`, `clsx`, `tailwind-merge`, `class-variance-authority`
- **Testing:** `vitest` `^3.1.1`, `@testing-library/react` `^16.2.0`, `@testing-library/jest-dom`, `jsdom`

---

## 3. Backend Technologies
- **Core:** `express` `^4.21.2`, `typescript` `^5.8.2`, `tsx` `^4.19.3`, Node.js `>=22.0.0`
- **Database & Cache:** `@prisma/client` `^6.16.0`, `prisma` `^6.16.0`, `ioredis` `^5.6.0`, `@socket.io/redis-adapter` `^8.3.0`, `bullmq` `^5.49.0`
- **Security & Auth:** `argon2` `^0.41.1`, `jsonwebtoken` `^9.0.2`, `helmet` `^8.1.0`, `cors` `^2.8.5`, `cookie-parser` `^1.4.7`, `express-rate-limit` `^7.5.0`, `zod` `^3.24.2`
- **Mail & Observability:** `nodemailer` `^10.6.2`, `pino` `^9.6.0`, `swagger-ui-express` `^5.0.1`
- **Testing:** `vitest` `^3.1.1`, `supertest` `^7.0.0`

---

## 4. Database Architecture
- **Engine:** PostgreSQL (`DATABASE_URL`)
- **Core Models:** `User`, `RefreshToken`, `PasswordResetToken`, `Category`, `Quiz`, `Question`, `QuestionOption`, `QuestionBankItem`, `Attempt`, `AttemptAnswer`, `LiveSession`, `SessionParticipant`, `XpTransaction`, `Achievement`, `UserAchievement`, `UserStreak`, `Notification`, `ContentReport`, `AuditLog`.
- **Strengths:** UUID primary keys, composite indexes on leaderboard queries (`[status, totalXp(sort: Desc), createdAt(sort: Asc)]`), `[role, status]`, transactional `$transaction` grading and XP ledger idempotency.

---

## 5. Authentication & Authorization Flow
- **Passwords:** Hashed with `argon2id`.
- **Tokens:** Short-lived JWT Access Token (`Bearer`) + opaque HTTP-only `qp_refresh` cookie (`Path=/api/v1/auth`, `SameSite=Lax`, `HttpOnly`, `COOKIE_SECURE` in prod) with refresh-token family rotation & reuse detection.
- **RBAC & Approval:**
  - `STUDENT`: Registers as `ACTIVE`, immediate access to `/dashboard` and student APIs.
  - `INSTRUCTOR`: Registers as `PENDING`, blocked from login and instructor APIs until `SUPER_ADMIN` sets status to `APPROVED`.
  - `ADMIN`: Moderation & categories (`ADMIN` or `SUPER_ADMIN`).
  - `SUPER_ADMIN`: Seeded via `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` env vars, exclusive access to `/api/v1/super-admin/*`.

---

## 6. Existing Features
- Public Landing Page with cursor-interactive `SpotlightCard` Bento Grid, Explore Catalog, Leaderboards, and 6-box Live PIN Join.
- Role-isolated Student Dashboard, Self-Paced Quiz Player (zero answer leakage), Attempt Review, Achievements, Streaks, Analytics, Profile (with Cloudinary signed upload, Username Trie availability, mandatory email & OTP verification).
- Instructor Studio, Quiz Builder, Question Bank (CSV/JSON import & export), Live Arena host controls (`Socket.IO`), Quiz Analytics.
- Super Admin Console (`/super-admin`) and Admin Moderation Console (`/admin`).
- SMTP Mail (`nodemailer`) for Forgot Password & Email Verification OTP.
- Automated Selenium E2E Testcase Dashboard (`e2e/run_selenium_tests.py`).

---

## 7. Current Deployment Limitations
1. **No Dockerfiles or `docker-compose.yml`:** No containerized builds for frontend (Nginx) or backend (Node.js), nor local PostgreSQL/Redis Compose orchestration.
2. **No `.dockerignore`:** Without `.dockerignore`, host `node_modules`, `.env`, and `.git` risk leaking into build contexts.
3. **No GitHub Actions CI/CD Workflows (`.github/workflows/`):** Automated lint/typecheck, tests, builds, and security audits do not run on push/PR.
4. **No `.env.example`:** Onboarding or deploying requires guessing required environment variables.
5. **No ESLint Script Configured:** `package.json` has `typecheck` and `test`, but lacks explicit `lint` scripts and production healthcheck scripts.
6. **Prisma Migration Drift Check:** Recent `Role.SUPER_ADMIN` and `UserStatus` (`PENDING`, `APPROVED`, `REJECTED`) additions were applied via `prisma db push` locally and should have a versioned Prisma migration file for CI/production deploys.

---

## 8. Security Weaknesses & Recommendations
1. **Secrets Hygiene:** `.gitignore` properly ignores `.env` and `.env.*`, and `.env.example` is needed so developers never copy real `.env` files.
2. **Container Privilege & Surface Area:** Production containers must run as non-root users, omit devDependencies, and never expose PostgreSQL/Redis ports publicly in production Compose profiles.
3. **CI Security Scanning:** Missing automated `npm audit` and secret scanning in `.github/workflows/security.yml`.
4. **Backend Healthcheck & Graceful Shutdown:** Ensure `/api/v1/health` works reliably as a Docker `HEALTHCHECK` and `SIGTERM`/`SIGINT` cleanly closes HTTP and Prisma connections.

---

## 9. Missing Tests & Quality Tooling
- Both `server` (`28` tests across 7 files) and `client` (`10` tests across 2 files) have solid Vitest suites, plus `21` Selenium E2E cases.
- **Gaps:** No CI coverage reporting (`@vitest/coverage-v8`), no isolated PostgreSQL CI validation job, and no root `lint` / `test:coverage` scripts.

---

## 10. Deployment Architecture Recommendation
- **Recommended Stack:**
  - **Reverse Proxy / TLS:** Nginx or Caddy terminating HTTPS (`443`) and routing `/api/*` + `/socket.io/*` to the Node.js backend (`4000`) and static SPA assets (`/`) to the frontend Nginx container (`80`/`8080`).
  - **Backend Container:** Multi-stage `node:22-alpine` non-root image running `node dist/server.js`.
  - **Database:** Managed PostgreSQL (RDS / Neon / Supabase) in production or self-hosted `postgres:16-alpine` with named volume in Docker Compose, plus optional `redis:7-alpine` for multi-instance Socket.IO scaling.
