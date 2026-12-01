# QuizPulse — Requirements Baseline

## Functional Requirements (FR)

### FR-01: Authentication, Authorization & User Management
- Registration (Student / Instructor self-registration; Admin provisioned via seed/admin promotion), Login, Logout, Refresh Token Rotation with reuse detection, Forgot/Reset Password flow.
- Argon2id password hashing, short-lived JWT access token (`15m`), HttpOnly/secure refresh cookie + bearer support.
- RBAC enforcement (`STUDENT`, `INSTRUCTOR`, `ADMIN`) across REST endpoints and Socket.IO namespaces/events.
- Profile management (display name, bio, avatar URL, theme/sound preferences, password change).

### FR-02: Categories, Quizzes & Reusable Question Bank
- Hierarchical or flat quiz Categories managed by Admins.
- Instructor Quiz CRUD: title, description, category, difficulty, cover image, time limit, per-question timer default, shuffle questions/options flags, show-explanations toggle, passing score, `DRAFT | PUBLISHED | ARCHIVED` lifecycle.
- Quiz Questions (`MCQ`, `TRUE_FALSE`, `MULTI_SELECT`) with ordered options, points, time limit override, explanation, and media URL.
- Reusable Question Bank items owned by instructors with tagging, difficulty, search/filtering, and one-click import/clone into quizzes.

### FR-03: Self-Paced Quiz Engine
- Start attempt (validates published status, max attempts if set, creates `Attempt` with server `expiresAt`).
- Never leaks `isCorrect` or `correctOptionIds` in start/resume payloads.
- Idempotent per-question answer submission (`AttemptAnswer` unique `(attemptId, questionId)`).
- Server-authoritative timer verification; automatic expiration handling on submit/resume.
- Page refresh / session recovery (`GET /attempts/:id/active` or `/resume`).
- Detailed post-submission review with score breakdown, streaks, explanations, and XP earned.

### FR-04: Live Multiplayer Sessions (Socket.IO + Redis)
- Host creates live room from a published quiz -> unique 6-digit PIN generated and stored in PostgreSQL + Redis.
- Participants join by PIN + nickname (authenticated or guest-named under student flow), enter real-time lobby.
- Host controls: `START`, `NEXT_QUESTION`, `PAUSE/SKIP` (optional), `END_SESSION`.
- Synchronized question broadcast with server UTC `questionStartedAt` & `questionEndsAt`.
- Single-submission idempotency lock per `(sessionId, questionId, participantId)`.
- Live speed + streak + correctness scoring and intermediate podium/leaderboard updates in Redis ZSET, persisted to PostgreSQL on session end.
- Reconnection recovery resyncs participant to current phase/question and remaining server time.

### FR-05: Gamification & Leaderboards
- Immutable `XpTransaction` ledger with idempotency key (prevents duplicate XP for the same attempt/session/achievement).
- Level formula computed deterministically from total XP.
- Achievement/Badge engine evaluated on quiz completion, high scores, live wins, and streaks.
- Daily streak tracking (`UserStreak`) anchored in UTC/user timezone logic.
- Global all-time leaderboard and weekly rolling leaderboard (Redis ZSET backed by PostgreSQL).

### FR-06: Analytics, Notifications & Admin Moderation
- Student analytics: accuracy over time, category strengths/weaknesses, recent activity.
- Instructor analytics: per-quiz completion rate, average score, question difficulty/miss-rate breakdown.
- Platform analytics (Admin): DAU/WAU, quiz completions, live sessions, category distribution.
- In-app notifications + BullMQ async notification & post-quiz processing queue.
- Abuse/content reporting (`ContentReport`), user suspension/role update, quiz moderation, and immutable `AuditLog`.

## Non-Functional Requirements (NFR)
- **NFR-01 Security:** Zero pre-submission answer leakage; strict Zod validation on all inputs; rate limiting on auth & join-PIN endpoints; Helmet security headers; CORS allowlist; password & token hashing.
- **NFR-02 Consistency & Concurrency:** Prisma `$transaction` for attempt finalization + XP grant; Redis `SET NX PX` / DB unique constraints for idempotency.
- **NFR-03 Performance:** REST p95 < 150ms for core reads; Socket.IO question broadcast fan-out < 100ms; k6 benchmark verified in Phase 9.
- **NFR-04 Responsiveness & Accessibility:** Mobile (`375px`), Tablet (`768px`), Desktop (`1440px`) layouts; semantic landmarks, keyboard navigation, ARIA states, visible loading/empty/error states.
- **NFR-05 Maintainability:** Strict TypeScript (`strict: true`), modular monolith boundaries, Swagger/OpenAPI docs, structured Pino logs.
