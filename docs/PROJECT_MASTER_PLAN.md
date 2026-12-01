# QuizPulse — Project Master Plan

> **Project Name:** QuizPulse  
> **Project Type:** Online Quiz & Gamification Platform  
> **Architecture:** TypeScript Modular Monolith (`apps/web`, `apps/api`, `packages/shared`)  
> **Current Phase:** Phase 0 — Discovery (Awaiting Approval to Start Phase 1)  
> **Last Updated:** 2026-12-01

---

## 1. Vision & Scope

QuizPulse is a scalable, responsive, multi-role educational SaaS platform inspired by Kahoot and Quizizz. It supports **Students**, **Instructors / Quiz Creators**, and **Administrators** across self-paced learning, live room PIN-based multiplayer quiz sessions, XP/badge gamification, analytics, moderation, and audit logging.

### Core System Principles
- **PostgreSQL as Source of Truth:** Permanent users, quizzes, questions, attempts, answers, XP transactions, achievements, notifications, reports, and audit logs live in PostgreSQL via Prisma ORM.
- **Redis for Ephemeral State & Speed:** Multiplayer room state, server-authoritative timers, idempotency guards, Socket.IO pub/sub adapter, BullMQ job queues, caching, and live/weekly leaderboard rankings.
- **Backend Authority:** The server owns quiz timers, answer correctness, scoring, XP calculation, and reward allocation. Correct answers are never leaked to clients before submission.
- **Modular Monolith First:** 14 cleanly separated backend modules inside a single deployable API service—no premature microservices, Kafka, or Kubernetes.

---

## 2. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide React, React Router, TanStack Query, Zustand, React Hook Form, Zod |
| **Backend** | Node.js (`v22.14.0`), Express.js, TypeScript, Prisma ORM, PostgreSQL (`18.3`), Redis, Socket.IO, BullMQ |
| **Auth & Security** | JWT access tokens, Refresh token rotation, Argon2id (or bcrypt), Role-Based Access Control (RBAC), Zod input validation |
| **Testing & QA** | Vitest, Supertest, Playwright (`@playwright/test` + Playwright MCP), k6 (load testing) |
| **Infra & Docs** | Docker, Environment config (`.env`), Swagger / OpenAPI, Sentry (optional) |
| **UI Prototyping** | Google Stitch MCP (design-time only; never bundled into runtime app) |

---

## 3. Target Monorepo Architecture

```text
quizpulse/
├── apps/
│   ├── web/                  # React + Vite + Tailwind + shadcn/ui SPA
│   └── api/                  # Express + Prisma + Socket.IO + BullMQ backend
├── packages/
│   └── shared/               # Shared Zod schemas, API DTOs, Socket event types, role/question enums
├── docs/                     # Architecture, DB, Design System, API, Progress & QA reports
├── tests/                    # Cross-stack integration, Playwright E2E, k6 performance tests
└── docker-compose.yml        # PostgreSQL + Redis + API + Web orchestration
```

### Backend Modules (`apps/api/src/modules/`)
1. `auth` — Registration, login, logout, refresh token rotation, password reset
2. `users` — Profiles, account settings, avatar/preferences
3. `roles` — Role definitions (`STUDENT`, `INSTRUCTOR`, `ADMIN`) and RBAC guards
4. `quizzes` — Quiz CRUD, settings, randomization flags, draft/published/archived lifecycle
5. `questions` — Quiz-scoped questions, options, explanations, marks, ordering
6. `question-bank` — Reusable instructor question bank, categorization, search, difficulty filtering
7. `attempts` — Self-paced quiz starts, answer persistence, submission, recovery, review
8. `scoring` — Authoritative answer evaluation, time-bonus / streak scoring rules
9. `sessions` — Live multiplayer rooms, PIN generation, participant state, synchronized broadcast
10. `gamification` — XP ledger, level progression, badges, achievements, daily learning streaks
11. `leaderboard` — Global, weekly, and live session rankings
12. `analytics` — Student accuracy/category breakdowns, instructor quiz/question metrics, platform stats
13. `notifications` — In-app notifications and BullMQ async delivery
14. `admin` — User moderation, quiz moderation, categories, abuse reports, immutable audit logs

---

## 4. Team Collaboration Structure (5-Member Model)

| Member | Primary Ownership | Suggested Branch |
| --- | --- | --- |
| **Member 1** | Frontend architecture, design system translation, auth & public pages | `feature/frontend-core` |
| **Member 2** | Student dashboard, quiz discovery, self-paced & live quiz-taking UI | `feature/frontend-student` |
| **Member 3** | Instructor dashboard, quiz builder, question bank, instructor analytics UI | `feature/frontend-instructor` |
| **Member 4** | Backend REST APIs, PostgreSQL, Prisma schema/migrations, Auth/RBAC, Admin | `feature/backend-api` |
| **Member 5** | Socket.IO multiplayer, Redis, BullMQ, gamification, leaderboards, integration & QA | `feature/realtime-gamification` |

### Shared Coordination Rules
- Centralize all request/response contracts, Zod validators, and Socket.IO event payloads in `packages/shared`.
- Never let independent branches invent diverging API shapes or duplicate business logic.
- Coordinate all Prisma schema changes and migrations through `feature/backend-api` and `docs/DATABASE_DESIGN.md`.

---

## 5. Development Roadmap (Phases 0–10)

| Phase | Name | Primary Deliverables & Exit Gate |
| --- | --- | --- |
| **Phase 0** | **Discovery** | Repo/tool audit, `docs/DEVELOPMENT_TOOLING.md`, `docs/PROJECT_MASTER_PLAN.md`, `docs/PROJECT_PROGRESS.md`, Discovery Report & user sign-off |
| **Phase 1** | **Architecture & Planning** | Functional/NFR specs, HLD/LLD, `docs/DATABASE_DESIGN.md`, `docs/ER_DIAGRAM.md`, `docs/API_DOCUMENTATION.md`, route map |
| **Phase 2** | **UI/UX Design (Stitch)** | Stitch design system + all 29+ screens (desktop/tablet/mobile), `docs/UI_UX_DESIGN_SYSTEM.md`, `docs/FRONTEND_PAGE_MAP.md` |
| **Phase 3** | **Foundation** | Workspace setup, Prisma + PostgreSQL migrations, Redis, Express + Socket.IO + BullMQ, JWT/Argon2id Auth, Swagger, logging, error handling |
| **Phase 4** | **Core Application** | Auth pages, Student/Instructor/Admin shells, Quiz CRUD, Question Bank, publishing & discovery |
| **Phase 5** | **Quiz Engine** | Self-paced attempts, server-authoritative timers, idempotent answer submission, scoring, review, refresh recovery |
| **Phase 6** | **Real-Time System** | Multiplayer rooms, 6-digit PIN joining, lobby, synchronized question broadcast, live scoring & leaderboards, reconnect handling |
| **Phase 7** | **Gamification** | Transactional XP ledger, level formula, badges/achievements, daily streaks, global & weekly leaderboards |
| **Phase 8** | **Analytics & Admin** | Student/Instructor/Platform analytics from real DB data, notifications, moderation reports, audit logs |
| **Phase 9** | **Testing & Optimization** | Vitest unit/component tests, Supertest API/Socket tests, Playwright E2E & responsive/a11y checks, security tests, k6 load tests, `docs/TESTING_REPORT.md` |
| **Phase 10** | **Deployment** | Dockerfiles, `docker-compose.yml`, production env setup, migration verification, smoke tests, monitoring |

---

## 6. Definition of Done

A task moves to `COMPLETED` **only** when all 5 criteria hold:
1. Implementation exists and integrates cleanly with real backend/database state.
2. Relevant automated tests (unit, integration, and/or Playwright E2E) pass after final edits.
3. No critical bugs, security leaks (e.g., pre-submission answer exposure or client-trusted scoring), or placeholder controls remain.
4. Responsive behavior and loading/empty/error states are verified.
5. Documentation (`PROJECT_PROGRESS.md`, `API_DOCUMENTATION.md`, `TECHNICAL_DECISIONS.md`) is updated.
