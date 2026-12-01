# QuizPulse — Technical Decisions Log (ADR)

> **Purpose:** Record architectural, tooling, and security decisions with context and trade-offs so the 5-member team stays aligned across sessions.

---

## ADR-001: 3-Folder Modular Monolithic Architecture (`docs/`, `client/`, `server/`)
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** QuizPulse has 14 domain areas including real-time Socket.IO multiplayer and async gamification jobs. Keeping the repo organized cleanly into `docs/`, `client/`, and `server/` simplifies navigation.
- **Decision:** Structure the repository into three top-level directories (`docs/`, `client/`, `server/`) with backend modules under `server/src/modules/*` and shared contracts under `server/src/shared/` (aliased into `client/`).
- **Consequences:** Strong module boundaries and zero duplicated contracts without extra `apps/` or `packages/` nesting.

## ADR-002: Package Manager & Monorepo Workspace Choice (`npm` Workspaces)
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Environment audit confirmed `node v22.14.0` and `npm 11.5.2` are installed, whereas `pnpm` is not installed (`pnpm : NOT FOUND`).
- **Decision:** Default to standard **npm workspaces** (`client`, `server`) unless the user installs `pnpm`.
- **Consequences:** Zero extra package manager prerequisite for contributors on this machine.

## ADR-003: PostgreSQL Source of Truth + Redis Ephemeral/Ranking Layer
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Quiz attempts, scores, XP transactions, achievements, and audit logs require ACID durability; multiplayer rooms, synchronized countdowns, WebSocket scaling, BullMQ queues, and live rankings require low-latency ephemeral state.
- **Decision:** Store all permanent records and gamification ledgers in **PostgreSQL 18.3** via Prisma transactions; use **Redis** for room state, server timer anchors, submission idempotency locks, `@socket.io/redis-adapter`, BullMQ queues (`maxRetriesPerRequest: null`), and sorted-set (`ZSET`) leaderboards.
- **Consequences:** Prevents data loss on Redis restarts while keeping multiplayer broadcast and timer checks sub-10ms.

## ADR-004: Authoritative Server Timers & Scoring
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Educational gamification platforms are vulnerable to client-clock manipulation, answer inspection via network responses, and duplicate submission race conditions.
- **Decision:** Clients never receive `isCorrect` / `correctOptionIds` prior to submission/question reveal. All attempt deadlines (`expiresAt`) and question intervals are persisted server-side, evaluated against server UTC timestamps, and guarded by unique constraints / Redis locks for idempotency.
- **Consequences:** Cheat-resistant scoring and deterministic attempt recovery on page refresh or temporary disconnects.

## ADR-005: Stitch MCP as Design-Time Only Tool
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Stitch MCP generates static HTML/CSS prototypes and screenshots via remote RPC.
- **Decision:** Use Stitch exclusively during design/refinement phases (`docs/UI_UX_DESIGN_SYSTEM.md`, `docs/FRONTEND_PAGE_MAP.md`) and translate exported designs into clean React + Tailwind + `shadcn/ui`-style components. Do not include any MCP package in runtime `package.json`.
- **Consequences:** Production bundle stays lean, typed, accessible, and decoupled from design tooling.

## ADR-006: Prisma v6 (`prisma-client-js`) & Repository Encapsulation
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Prisma v7 introduced driver-adapter requirements and custom client generation paths, whereas Prisma v6 (`^6.16.0`) works directly with PostgreSQL 18.3 and standard TypeScript compilation. Additionally, backend modules require deterministic unit/HTTP testing even when local PostgreSQL/Redis are offline.
- **Decision:** Pin `@prisma/client` and `prisma` to `^6.16.0` with standard `prisma-client-js`, and encapsulate persistence behind module repository interfaces (`AuthRepository`, `CategoryRepository`) injected into `createApp(deps)`.
- **Consequences:** Enables fast, zero-mock-framework Supertest suites using in-memory repositories alongside transactional `Prisma*Repository` implementations for production/integration tests.

## ADR-007: Refresh Token Family Rotation & Reuse Detection
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Long-lived refresh tokens require protection against silent theft or replay.
- **Decision:** Store only SHA-256 hashes of opaque 48-byte refresh tokens alongside a `familyId`. Every `/auth/refresh` atomically revokes the presented token and issues a successor in the same family. Presenting any already-revoked token immediately revokes the entire `familyId` and logs `AUTH_TOKEN_REUSE_DETECTED`.
- **Consequences:** Compromised refresh tokens are immediately neutralized on replay without breaking legitimate multi-device sessions (separate `familyId` per login).

## ADR-008: Deterministic Level Progression & Live Scoring Math in `server/src/shared/`
- **Date:** 2026-12-01
- **Status:** Accepted
- **Context:** Frontend progress bars and backend XP/scoring engines must agree on level thresholds and scoring curves without duplicating formulas.
- **Decision:** Centralize `calculateLevel` (`floor(sqrt(xp / 100)) + 1`), `xpRequiredForLevel`, `getLevelProgress`, `evaluateQuestionAnswer`, `calculateLiveScore`, and `calculateAttemptXp` inside `server/src/shared/` (consumed directly by `server/` and via `@quizpulse/shared` Vite/TS alias in `client/`).
- **Consequences:** Single source of truth for UI display and authoritative backend computation.
