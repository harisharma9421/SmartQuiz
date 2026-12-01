# QuizPulse

## Overview
QuizPulse is a scalable, responsive, multi-role educational SaaS platform (inspired by Kahoot and Quizizz) supporting **Students**, **Instructors / Quiz Creators**, and **Administrators** across self-paced learning, live room PIN-based multiplayer sessions, XP/badge gamification, analytics, content moderation, and immutable audit logging.

## Architecture Principles
- **TypeScript Modular Monolith:** Single monorepo (`apps/web`, `apps/api`, `packages/shared`) with 14 separated backend modules under `apps/api/src/modules/`.
- **PostgreSQL as Source of Truth:** Permanent records, normalized relational entities, XP ledger, and audit trails stored in PostgreSQL 18.3 via Prisma ORM.
- **Redis for Ephemeral State & Speed:** Multiplayer room state, server-authoritative timers, idempotency locks, `@socket.io/redis-adapter`, BullMQ async queues, caching, and live/weekly sorted-set leaderboards.
- **Backend Authority:** Server owns timers, correctness, scoring, XP calculation, and reward grants. Correct answers are never leaked before submission.
- **Shared Contracts First:** All DTOs, Zod validators, enums, and Socket.IO event schemas live in `packages/shared`.
- **Design-Time Prototyping:** Google Stitch MCP is used strictly for UI/UX design & HTML/screenshot reference exports, then cleanly rebuilt in React + Tailwind CSS + shadcn/ui.

## Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide React, React Router, TanStack Query, Zustand, React Hook Form, Zod
- **Backend:** Node.js v22.14.0, Express.js, TypeScript, Prisma ORM, PostgreSQL 18.3, Redis, Socket.IO, BullMQ, Argon2id, JWT, Pino, Swagger/OpenAPI
- **Testing:** Vitest, Supertest, Playwright (`@playwright/test`), k6
- **Package Manager:** `npm` workspaces (ADR-002)
