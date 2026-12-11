# QuizPulse — Security Audit & QA Sign-Off Report

> **Owner:** Abhay Bhise (Security, QA Sign-Off & Deployment Documentation)  
> **Date:** December 11, 2026  
> **Status:** **SIGNED OFF (PASS)**

---

## 1. Executive Summary

All security, input validation, RBAC boundary, and end-to-end regression checks for **QuizPulse** have been verified and executed:

- **Unit & Integration Regression (`npm test`):** **28 / 28 passing** (`@quizpulse/server`: 22/22 across 5 test files; `@quizpulse/client`: 6/6 across 1 test file).
- **Security & RBAC Audit Suite ([`server/src/__tests__/security-rbac-validation.test.ts`](../server/src/__tests__/security-rbac-validation.test.ts)):** **6 / 6 test groups passing**, covering Helmet security headers, auth rate limiting (`429`), Zod schema validation, and RBAC/ownership boundaries.
- **Selenium E2E Testcase Dashboard (`e2e/run_selenium_tests.py`):** **20 / 20 passing (100.0%)** in **11.36s** against live PostgreSQL 18.3 (`quizpulse`), Express API (`:4000`), and React/Vite frontend (`:5173`).

---

## 2. Rate Limiting & HTTP Security Hardening

Verified in [`server/src/app.ts`](../server/src/app.ts) and [`server/src/modules/auth/auth.routes.ts`](../server/src/modules/auth/auth.routes.ts):

- **Helmet & Express Hardening:**
  - `app.disable('x-powered-by')` removes framework fingerprinting headers.
  - `helmet()` enforces standard security headers (`x-content-type-options: nosniff`, `x-frame-options`, etc.).
  - `express.json({ limit: '1mb' })` caps JSON payload sizes.
  - `cors(...)` restricts origins to configured `CORS_ORIGIN` values with `credentials: true`.
- **Auth Rate Limiter (`express-rate-limit`):**
  - Window: `15 * 60 * 1000` ms (15 minutes), `max: 40` requests, `standardHeaders: true`, `legacyHeaders: false`.
  - Enforced on:
    - `POST /api/v1/auth/register`
    - `POST /api/v1/auth/login`
    - `POST /api/v1/auth/forgot-password`
    - `POST /api/v1/auth/reset-password`
  - Verified via Supertest: returns `RateLimit-Limit: 40`, decrements `RateLimit-Remaining`, and returns `429 Too Many Requests` on the 41st request.
- **Observations / Future Hardening (Non-Blocking):**
  - `POST /api/v1/auth/refresh` and non-auth write endpoints (e.g., `POST /api/v1/reports`) do not currently have a separate rate limiter; adding a general API limiter behind `trust proxy` is recommended before high-traffic public launch.

---

## 3. Input Validation (Zod Schemas)

Verified via [`server/src/middleware/validate.ts`](../server/src/middleware/validate.ts) (`validateBody`, `validateQuery`, `validateParams`) and `server/src/shared/schemas/*.ts`:

| Module | Schemas Verified | Key Constraints |
| --- | --- | --- |
| `auth` | `registerSchema`, `loginSchema`, `refreshSchema`, `forgotPasswordSchema`, `resetPasswordSchema` | Email normalization, strong password regex, username `[a-z0-9_]{3,32}`, `role` restricted to `STUDENT \| INSTRUCTOR` (blocks `ADMIN` self-registration). |
| `users` | `usernameAvailabilityQuerySchema`, `updateProfileSchema`, `changePasswordSchema` | Age `5–120`, bio `<= 300`, quote `<= 200`, valid `avatarUrl`, enum-checked `educationStatus` & `gender`. |
| `quizzes` / `question-bank` | `quizListQuerySchema`, `createQuizSchema`, `updateQuizSchema`, `createQuestionSchema`, `updateQuestionSchema`, `reorderQuestionsSchema`, `createBankItemSchema`, `importBankQuestionsSchema` | UUID checks, `passingScorePct` `0–100`, `TRUE_FALSE` strictly 2 options with 1 correct, `MCQ` strictly 1 correct, `MULTI_SELECT` >= 1 correct. |
| `attempts` | `submitAttemptAnswerSchema` | UUID `questionId`, 1–8 UUID `selectedOptionIds`, non-negative `timeSpentSec`. |
| `sessions` | `pinCodeSchema`, `createSessionSchema`, `joinRoomSchema`, `liveAnswerSchema` | Strict 6-digit PIN (`/^\d{6}$/`), `maxParticipants` `2–500`. |
| `admin` / `reports` | `createReportSchema`, `resolveReportSchema`, `adminUpdateUserStatusSchema`, `adminUpdateUserRoleSchema`, `adminModerateQuizSchema` | Conditional `targetQuizId` / `targetUserId` via `superRefine`, mandatory `reason` / `resolutionNote`. |

- **Observation (Non-Blocking):** `GET /api/v1/admin/users`, `GET /api/v1/admin/quizzes`, `GET /api/v1/admin/reports`, and `GET /api/v1/admin/audit-logs` parse optional query filters manually; wiring `adminReportQuerySchema` via `validateQuery` would make query validation uniform.

---

## 4. RBAC & Ownership Boundaries

Verified across [`server/src/middleware/auth.ts`](../server/src/middleware/auth.ts) and [`server/src/modules/roles/roles.guards.ts`](../server/src/modules/roles/roles.guards.ts):

| Endpoint Group | Auth Required | Allowed Roles | Ownership / Extra Guard |
| --- | --- | --- | --- |
| `/api/v1/health`, `/api/v1/categories`, `/api/v1/quizzes` (GET public), `/api/v1/leaderboards/*`, `/api/v1/achievements`, `/api/v1/sessions/active`, `/api/v1/sessions/pin/:pin` | No | Public | Draft/private quizzes gated by `assertOwnerOrAdmin` |
| `/api/v1/auth/me`, `/logout`, `/users/me/*`, `/attempts/*`, `/gamification/*`, `/notifications/*`, `/reports` (POST), `/analytics/student/overview` | Yes (`401` if missing) | `STUDENT`, `INSTRUCTOR`, `ADMIN` | Scoped to `req.user.id`; `SUSPENDED` users blocked with `403` |
| `/api/v1/quizzes/mine`, `POST /quizzes`, `PATCH/DELETE /quizzes/:id`, `/quizzes/:id/publish`, `/quizzes/:id/archive`, `/quizzes/:quizId/questions*`, `/question-bank/*`, `/sessions/mine`, `POST /sessions`, `/analytics/instructor/quizzes/:quizId` | Yes (`401`) | `INSTRUCTOR`, `ADMIN` (`403` for `STUDENT`) | `assertOwnerOrAdmin(req.user, creatorId)` blocks cross-instructor access (`403`) |
| `/api/v1/admin/*`, `/api/v1/admin/categories/*`, `/api/v1/analytics/admin/overview` | Yes (`401`) | `ADMIN` (`403` for `STUDENT` & `INSTRUCTOR`) | Admin cannot suspend own account (`400`) |

---

## 5. Regression Test Results

### 5.1 `npm test` (Vitest + Supertest + React Testing Library)
- `@quizpulse/server`: **5 test files passed, 22 tests passed** (`6.92s`)
  - `scoring-and-schemas.test.ts` (6 tests)
  - `profile-and-username-engine.test.ts` (3 tests)
  - `auth-and-rbac.test.ts` (5 tests)
  - `quiz-engine-and-live.test.ts` (2 tests)
  - `security-rbac-validation.test.ts` (6 tests — newly added)
- `@quizpulse/client`: **1 test file passed, 6 tests passed** (`14.27s`)
  - `app.test.tsx` (6 tests)

### 5.2 Selenium E2E Testcase Dashboard (`python e2e/run_selenium_tests.py`)
- **Browser:** Chrome (Headless)
- **Target:** `http://localhost:5173` (with live Express API `:4000` & PostgreSQL 18.3)
- **Result:** **20 / 20 passed (100.0%)** in **11.36s**
- **Generated Artifacts:** [`e2e/selenium-report.html`](../e2e/selenium-report.html) and [`e2e/selenium-results.json`](../e2e/selenium-results.json)
