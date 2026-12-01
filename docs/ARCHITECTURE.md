# QuizPulse — System Architecture (HLD & LLD)

> **Version:** 1.0.0  
> **Phase:** Phase 1 — Architecture & Planning (`QP-002`)  
> **Last Updated:** 2026-12-01  
> **Architecture Pattern:** TypeScript Modular Monolith (`docs/`, `client/`, `server/`)

---

## 1. High-Level Design (HLD)

QuizPulse is structured as a **clean three-folder workspace** (`docs/`, `client/`, `server/`) with a single deployable Express/Socket.IO backend (`server/`), a React SPA (`client/`), and shared TypeScript/Zod contracts (`server/src/shared/`).

```mermaid
flowchart TB
    subgraph Clients["Client Layer (SPA + Responsive Mobile/Tablet/Desktop)"]
        Web["client/ (React + Vite + Tailwind CSS)"]
        WSClient["Socket.IO Client (/live namespace)"]
    end

    subgraph Edge["Express + Socket.IO Gateway (server/)"]
        HTTP["REST API (/api/v1/*) + Swagger (/api/docs)"]
        MW["Helmet · CORS · Pino · Rate Limiter · Zod · Auth/RBAC"]
        WS["Socket.IO Server + JWT Handshake + @socket.io/redis-adapter"]
    end

    subgraph Modules["14 Domain Modules (Modular Monolith)"]
        M1["auth / users / roles"]
        M2["quizzes / questions / question-bank"]
        M3["attempts / scoring"]
        M4["sessions (live multiplayer)"]
        M5["gamification / leaderboard"]
        M6["analytics / notifications / admin"]
    end

    subgraph Data["Persistence & Messaging Layer"]
        PG[("PostgreSQL 18.3 (Prisma ORM) — Source of Truth")]
        Redis[("Redis — Room State, Timers, ZSET Rankings, Pub/Sub, Locks")]
        BullMQ["BullMQ Workers — Async Notifications, Streak/Leaderboard Sync"]
    end

    Web -->|HTTPS JSON| HTTP
    WSClient <-->|WSS / WebSocket| WS
    HTTP --> MW --> Modules
    WS --> Modules
    Modules -->|ACID Transactions| PG
    Modules -->|Ephemeral State & Locks| Redis
    Modules -->|Enqueue Jobs| BullMQ
    BullMQ --> PG
    BullMQ --> Redis
```

### 1.1 Architectural Principles
1. **Single Source of Truth in PostgreSQL:** Permanent user records, quiz definitions, questions, attempts, answers, XP ledger entries, achievements, notifications, moderation reports, and audit logs reside in PostgreSQL 18.3.
2. **Ephemeral Speed in Redis:** Live multiplayer room snapshots, per-question timer deadlines, idempotency locks (`SET NX PX`), Socket.IO cross-worker pub/sub, BullMQ job queues, and live/weekly leaderboard sorted sets live in Redis.
3. **Zero Client Trust:** Clients never receive `isCorrect`, `correctOptionIds`, or `explanation` before submission/question reveal. All clocks, scoring, streak multipliers, and XP allocations are evaluated server-side.
4. **Shared Contracts (`server/src/shared`):** Every Zod validation schema, request/response DTO, enum, scoring constant, and Socket.IO event map is exported from `server/src/shared` (`@quizpulse/shared` alias in `client/`) so frontend and backend stay type-locked.

---

## 2. Backend Modular Monolith Boundaries (`server/src/modules/`)

Each module owns its **routes/controller**, **service**, **repository**, and **module-local helpers**. Cross-module reads/writes go through exported module service interfaces or Prisma transactions coordinated by the orchestrating service—never direct cross-module table poaching when invariants must be preserved.

| # | Module | Primary Responsibilities | Owns Tables | Depends On |
| --- | --- | --- | --- | --- |
| 1 | `auth` | Register, login, refresh rotation, logout, password reset | `RefreshToken`, `PasswordResetToken` | `users`, `roles`, `admin` (audit) |
| 2 | `users` | Profile CRUD, avatar, preferences, account status checks | `User` | `roles` |
| 3 | `roles` | Role enum (`STUDENT`, `INSTRUCTOR`, `ADMIN`), RBAC guards, ownership helpers | — (enum on `User`) | — |
| 4 | `quizzes` | Quiz CRUD, publish/archive lifecycle, discovery/search, settings | `Quiz`, `Category` | `users`, `questions`, `admin` |
| 5 | `questions` | Quiz-scoped questions (`MCQ`, `TRUE_FALSE`, `MULTI_SELECT`), options, ordering | `Question`, `QuestionOption` | `quizzes` |
| 6 | `question-bank` | Reusable instructor bank items, filtering, cloning into quizzes | `QuestionBankItem`, `QuestionBankOption` | `quizzes`, `questions` |
| 7 | `attempts` | Self-paced attempt start, active recovery, idempotent answer upsert, finalize, review | `Attempt`, `AttemptAnswer` | `quizzes`, `questions`, `scoring`, `gamification` |
| 8 | `scoring` | Pure deterministic evaluation for `MCQ`/`TRUE_FALSE`/`MULTI_SELECT`, time-bonus, streak multiplier | — (stateless domain engine) | `server/src/shared` |
| 9 | `sessions` | Live multiplayer room creation, 6-digit PIN, lobby, synchronized question loop, reconnect | `LiveSession`, `SessionParticipant`, `SessionAnswer` | `quizzes`, `scoring`, `gamification`, `leaderboard` |
| 10 | `gamification` | Transactional `XpTransaction` ledger, level calculation, badges/achievements, daily streaks | `XpTransaction`, `Achievement`, `UserAchievement`, `UserStreak` | `notifications` |
| 11 | `leaderboard` | Live session ZSETs, weekly rolling ZSETs, global all-time ranking | — (Redis ZSET + PG `User.totalXp`) | `users`, `gamification` |
| 12 | `analytics` | Student performance, instructor quiz/question item analysis, admin KPIs | — (read-model queries) | `attempts`, `sessions`, `quizzes`, `users` |
| 13 | `notifications` | In-app notification inbox, read markers, BullMQ async fan-out | `Notification` | `BullMQ` |
| 14 | `admin` | User suspension/role management, quiz moderation, category CRUD, reports, audit logs | `ContentReport`, `AuditLog`, `Category` | `users`, `quizzes`, `notifications` |

---

## 3. PostgreSQL vs. Redis Responsibility Matrix

| Concern | Primary Store | Key / Table Pattern | TTL / Durability | Rationale |
| --- | --- | --- | --- | --- |
| User accounts & auth tokens | PostgreSQL | `users`, `refresh_tokens`, `password_reset_tokens` | Permanent / token expiry | ACID token rotation & reuse detection |
| Rate limiting & brute-force guards | Redis | `rl:{scope}:{ipOrUser}` | Sliding window TTL (`60s`–`15m`) | Low-latency distributed counter |
| Self-paced attempts & answers | PostgreSQL | `attempts`, `attempt_answers` | Permanent | Survives browser refresh & server restarts |
| Self-paced answer submit lock | Redis (optional fast guard) + PG unique key | `lock:attempt:{attemptId}:q:{questionId}` | `5s` PX lock | Prevents parallel double-submit race |
| Live multiplayer room state | Redis Hash + PG `LiveSession` | `room:{pin}:meta`, `room:{pin}:questions`, `room:{pin}:players` | `6h` TTL (persisted to PG on end) | Sub-10ms state lookup & broadcast |
| Live question timer deadline | Redis + Server UTC timestamp | `room:{pin}:timer` (`questionStartedAt`, `questionEndsAt`) | Question duration + buffer | Deterministic server clock authority |
| Live answer idempotency | Redis `SET NX` + PG unique key | `lock:session:{sessionId}:q:{questionId}:p:{participantId}` | Question duration + `60s` | Guarantees 1 answer per question per player |
| Live & weekly leaderboards | Redis ZSET + PG backup | `lb:session:{sessionId}`, `lb:weekly:{yyyy-ww}`, `lb:global` | Session `24h` / Weekly `14d` / Global synced | `O(log N)` rank & top-K retrieval |
| Socket.IO horizontal scaling | Redis Pub/Sub | `@socket.io/redis-adapter` channels | Ephemeral | Supports multi-instance API deployment |
| Async jobs | Redis (BullMQ) | `queue:notifications`, `queue:gamification`, `queue:session-persist` | Retried with exponential backoff | Decouples non-blocking emails/notifs/summaries |

---

## 4. Low-Level Design (LLD) of Core Flows

### 4.1 Refresh Token Rotation & Reuse Detection
1. Client logs in -> API verifies Argon2id hash -> issues JWT access token (`15m`, signed with `JWT_ACCESS_SECRET`) and opaque cryptographically random refresh token (`7d`).
2. Only `SHA-256(refreshToken)` is persisted in `refresh_tokens` along with `familyId`, `userId`, `expiresAt`, and `revokedAt`.
3. On `POST /api/v1/auth/refresh`:
   - Lookup token by `tokenHash`.
   - **If already revoked (`revokedAt != null`)**: potential token theft/replay -> revoke **entire `familyId`** immediately, write `AuditLog` (`AUTH_TOKEN_REUSE_DETECTED`), and return `401 UNAUTHORIZED`.
   - **If active & unexpired**: inside `prisma.$transaction`, mark current token `revokedAt = now()`, set `replacedByTokenId`, and issue a fresh token in the same `familyId`.

### 4.2 Authoritative Self-Paced Quiz Engine & Anti-Leakage
1. **Start (`POST /api/v1/quizzes/:quizId/attempts`):**
   - Verifies quiz is `PUBLISHED`, checks `maxAttempts` if configured.
   - Determines question order (`shuffleQuestions`) and option order (`shuffleOptions`) and persists `questionOrder` snapshot on `Attempt` so browser refresh preserves exact question sequence.
   - Sets `startedAt = now()` and `expiresAt = quiz.timeLimitSec ? now() + quiz.timeLimitSec : null`.
   - Returns questions & options **explicitly projected without** `isCorrect` or `explanation`.
2. **Submit Answer (`PUT /api/v1/attempts/:attemptId/answers`):**
   - Checks ownership (`attempt.userId === req.user.id`), status (`IN_PROGRESS`), and server clock (`!attempt.expiresAt || now <= attempt.expiresAt + GRACE_WINDOW_MS`).
   - If expired, transitions attempt to `EXPIRED` and returns `409 ATTEMPT_EXPIRED`.
   - Evaluates correctness immediately server-side (without leaking `isCorrect` in response if `showImmediateFeedback === false`) and upserts `AttemptAnswer` cleanly within unique `(attemptId, questionId)`.
3. **Finalize (`POST /api/v1/attempts/:attemptId/submit`):**
   - Runs inside `prisma.$transaction`:
     - Computes total score, correct count, accuracy %, passing status, and completion duration.
     - Transitions status to `SUBMITTED` (guarded by `where: { id, status: 'IN_PROGRESS' }`, guaranteeing single finalization).
     - Grants XP via `XpTransaction` with idempotency key `attempt:{attemptId}:completion`.
     - Updates `User.totalXp`, `User.level`, `UserStreak`, and evaluates unlocked `Achievement` rows.
   - Enqueues `gamification` / `notifications` job if new level or achievement unlocked.

### 4.3 Live Multiplayer State Machine (Socket.IO + Redis)

```mermaid
stateDiagram-v2
    [*] --> LOBBY: Host creates room (6-digit PIN)
    LOBBY --> QUESTION_ACTIVE: Host emits host:start
    QUESTION_ACTIVE --> QUESTION_LOCKED: Timer expires OR all players answered OR host skips
    QUESTION_LOCKED --> LEADERBOARD: Server reveals correct options & updates Redis ZSET
    LEADERBOARD --> QUESTION_ACTIVE: Host emits host:next (more questions)
    LEADERBOARD --> COMPLETED: Host emits host:next (last question done)
    LOBBY --> CANCELLED: Host cancels before start
    QUESTION_ACTIVE --> COMPLETED: Host emits host:end
    COMPLETED --> [*]: Persist SessionAnswers & XP to PostgreSQL
```

- **Time Bonus Scoring Formula (Authoritative Server Calculation):**
  - Base points = `question.points` (default `1000` in live mode or quiz configured points).
  - If incorrect: `pointsAwarded = 0`, `playerStreak = 0`.
  - If correct in self-paced mode: `pointsAwarded = question.points`.
  - If correct in live multiplayer mode:
    - Remaining ratio `r = clamp((questionEndsAt - submittedAt) / totalDurationMs, 0, 1)`.
    - Speed multiplier `m = 0.5 + 0.5 * r` (50% base for correctness + up to 50% speed bonus).
    - Streak bonus = `min(currentStreak - 1, 5) * 50`.
    - `pointsAwarded = Math.round(question.points * m) + streakBonus`.
- **Reconnection Recovery:**
  - On socket connect with valid JWT + `pin`, client emits `room:sync`.
  - Server reads `room:{pin}:meta` and `room:{pin}:timer`, calculates remaining `ms = max(0, questionEndsAt - Date.now())`, checks whether participant already answered current `questionIndex`, and emits `room:state` snapshot without leaking answers.

### 4.4 Gamification & Level Progression
- **Level Curve Formula:** `level = Math.floor(Math.sqrt(totalXp / 100)) + 1`
  - Level 1: `0–99 XP`
  - Level 2: `100–399 XP`
  - Level 3: `400–899 XP`
  - Level 5: `1,600–2,499 XP`
  - Level 10: `8,100–9,999 XP`
  - Inverse XP threshold for next level `L`: `(L - 1)^2 * 100`.
- **XP Ledger Idempotency:** Every `XpTransaction` requires a unique `idempotencyKey` (`attempt:{id}:completion`, `session:{sessionId}:participant:{pid}:reward`, `achievement:{userId}:{achievementId}`, `streak:{userId}:{yyyy-mm-dd}`). Duplicate transaction inserts are rejected cleanly at the DB constraint level.

---

## 5. Non-Functional Requirements & Security Controls

| Area | Control / Target | Enforcement Mechanism |
| --- | --- | --- |
| **Password Security** | Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`) | `argon2` package in `auth.service.ts` |
| **Transport & Headers** | Strict CSP, HSTS (prod), no-sniff, frameguard | `helmet()` middleware + strict CORS allowlist |
| **Input Validation** | Reject unknown fields & malformed payloads | Zod schemas from `server/src/shared` via `validate()` middleware |
| **Rate Limiting** | Auth (`10 req / 15m`), Join PIN (`20 req / 5m`), General API (`120 req / min`) | `express-rate-limit` backed by Redis store (memory fallback in unit tests) |
| **Observability** | Structured JSON logs with `requestId` correlation | `pino` + `pino-http` + `/api/v1/health` (PG + Redis readiness) |
| **Error Handling** | Normalized `AppError` hierarchy; zero stack traces in production | Global Express error middleware |
| **Performance Targets** | REST p95 `< 150ms`; WS question broadcast `< 100ms`; 200+ concurrent room players | Indexed PG queries, Redis pipelining, k6 benchmark in Phase 9 |
