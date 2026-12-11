# QuizPulse — Environment Setup Checklist

> **Prepared By:** Abhay Bhise (Security, QA Sign-Off & Deployment Documentation)  
> **Project:** QuizPulse (Online Quiz & Gamification Platform)  
> **Target Runtimes:** Node.js >= 22.0.0 · npm >= 10.0.0 · PostgreSQL 18.x · Redis 7.x (optional for single-node) · Python 3.10+ (E2E)

---

## 1. System Prerequisites

| Dependency | Minimum Version | Verification Command | Required For |
| --- | --- | --- | --- |
| Node.js | `>= 22.0.0` | `node -v` | Backend (`@quizpulse/server`) & Frontend (`@quizpulse/client`) |
| npm | `>= 10.0.0` | `npm -v` | Monorepo workspaces (`client/`, `server/`) |
| PostgreSQL | `16+` (tested on `18.3`) | `psql --version` | Primary relational database (`quizpulse`) |
| Redis | `7.x` | `redis-cli ping` | Socket.IO Redis adapter & BullMQ (optional in single-node dev; falls back cleanly) |
| Python + Selenium | `3.10+`, `selenium >= 4` | `python -c "import selenium"` | Automated E2E Testcase Dashboard (`e2e/run_selenium_tests.py`) |
| Chrome or Edge | Latest stable | `chrome --version` | Headless browser for Selenium E2E tests |

---

## 2. Backend Environment Variables (`server/.env`)

Defined and validated at startup by Zod in [`server/src/config/env.ts`](../server/src/config/env.ts).

| Variable | Required | Default (Dev) | Production Requirement / Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | Set to `production` in deployed environments (`development` \| `test` \| `production`). |
| `PORT` | No | `4000` | HTTP + Socket.IO listen port (`1`–`65535`). |
| `DATABASE_URL` | **Yes** | `postgresql://postgres:postgres@localhost:5432/quizpulse?schema=public` | PostgreSQL connection string used by Prisma ORM. |
| `REDIS_URL` | No | `redis://localhost:6379` | Redis connection URL. If unavailable, live rooms fall back to single-node memory coordinator. |
| `CORS_ORIGIN` | **Yes (Prod)** | `http://localhost:5173` | Comma-separated list of allowed frontend origins (e.g., `https://quizpulse.example.com`). |
| `LOG_LEVEL` | No | `info` | Pino log level (`fatal` \| `error` \| `warn` \| `info` \| `debug` \| `trace` \| `silent`). |
| `JWT_ACCESS_SECRET` | **Yes (Prod)** | `quizpulse-dev-secret-change-in-production-32chars` | **Must be >= 32 characters** and cryptographically random in production. |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Short-lived access token TTL. |
| `REFRESH_TOKEN_TTL_DAYS` | No | `7` | Refresh token family TTL in days (`1`–`90`). |
| `COOKIE_SECURE` | No | `false` | Set to `true` in production over HTTPS so refresh cookies carry the `Secure` flag. |
| `CLOUDINARY_CLOUD_NAME` | Optional | — | Required only for signed avatar uploads (`/api/v1/users/me/avatar/signature`). |
| `CLOUDINARY_API_KEY` | Optional | — | Cloudinary API key for upload signatures. |
| `CLOUDINARY_API_SECRET` | Optional | — | Cloudinary API secret for upload signatures. |
| `EMAIL_USER` | Optional | — | SMTP sender email (e.g., Gmail App Password account) for Forgot Password emails. |
| `EMAIL_PASS` | Optional | — | SMTP password / App Password (`nodemailer`). |
| `SMTP_HOST` | No | `smtp.gmail.com` | SMTP relay host. |
| `SMTP_PORT` | No | `587` | SMTP relay port (`587` STARTTLS or `465` SMTPS). |

### Sample `server/.env` Template
```env
NODE_ENV=development
PORT=4000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/quizpulse?schema=public"
REDIS_URL="redis://localhost:6379"
CORS_ORIGIN="http://localhost:5173"
LOG_LEVEL=info

# Auth & Security (replace with 32+ char random secret in production)
JWT_ACCESS_SECRET="quizpulse-dev-secret-change-in-production-32chars"
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=7
COOKIE_SECURE=false

# SMTP Password Reset (optional in dev; required for email delivery)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
EMAIL_USER=""
EMAIL_PASS=""

# Cloudinary Avatar Uploads (optional)
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
```

---

## 3. Frontend Environment Variables (`client/.env`)

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `/api/v1` | In local dev, Vite proxies `/api` and `/socket.io` to `http://localhost:4000`. In production (separate origins), set to `https://api.yourdomain.com/api/v1`. |

---

## 4. Pre-Flight Verification Checklist

- [ ] **Dependencies installed:** `npm install` at repository root succeeds without errors.
- [ ] **PostgreSQL reachable:** Database `quizpulse` exists and `DATABASE_URL` is configured in `server/.env`.
- [ ] **Prisma Client generated:** `npm run prisma:generate` completes cleanly.
- [ ] **Migrations applied:** `npx prisma migrate deploy --schema server/prisma/schema.prisma` (or `npm run prisma:migrate` in dev) reports all migrations applied.
- [ ] **Baseline seed loaded:** `npm run prisma:seed` creates default `admin@quizpulse.dev`, `instructor@quizpulse.dev`, and `student@quizpulse.dev` accounts + categories + sample quizzes.
- [ ] **Backend & Frontend tests pass:** `npm test` passes all server and client Vitest suites.
- [ ] **Health endpoint check:** `GET /api/v1/health` returns `200` (with Postgres + Redis up) or `503 degraded` (if Redis is intentionally omitted in single-node dev).
- [ ] **Swagger API docs reachable:** `GET /api/docs` loads OpenAPI specification.
- [ ] **Security secrets rotated (Production):** `JWT_ACCESS_SECRET` replaced, `COOKIE_SECURE=true`, `CORS_ORIGIN` locked to production domain.
