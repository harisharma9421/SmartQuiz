# QuizPulse — API & Socket.IO Contract Specification

> **Version:** 1.0.0  
> **Phase:** Phase 1 — Architecture & Planning (`QP-004`)  
> **Base REST Prefix:** `/api/v1`  
> **Swagger UI Endpoint:** `/api/docs`  
> **Socket.IO Namespace:** `/live`

---

## 1. Conventions & Standard Envelopes

### 1.1 Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 142,
    "totalPages": 8
  }
}
```

### 1.2 Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload",
    "details": [{ "path": "email", "message": "Invalid email address" }],
    "requestId": "req_01J..."
  }
}
```

### 1.3 Standard Error Codes
| HTTP | `error.code` | Description |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Zod schema validation failed |
| `401` | `UNAUTHORIZED` | Missing, expired, or reused JWT/refresh token |
| `403` | `FORBIDDEN` | Insufficient role (`STUDENT`/`INSTRUCTOR`/`ADMIN`) or non-owner access |
| `404` | `NOT_FOUND` | Requested entity does not exist |
| `409` | `CONFLICT` / `ATTEMPT_EXPIRED` / `DUPLICATE_SUBMISSION` | State conflict or idempotency rejection |
| `429` | `RATE_LIMITED` | Too many requests from client IP/account |
| `500` | `INTERNAL_ERROR` | Unexpected unhandled server error |

---

## 2. REST API Endpoints (`/api/v1`)

### 2.1 Health & Observability
| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns service status, PostgreSQL readiness, Redis readiness, uptime |

### 2.2 Auth (`auth`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | `{ email, username, password, displayName, role?: "STUDENT"|"INSTRUCTOR" }` | Rejects `ADMIN` self-registration |
| `POST` | `/auth/login` | Public | `{ emailOrUsername, password }` | Sets HttpOnly `qp_refresh` cookie + returns `{ accessToken, user }` |
| `POST` | `/auth/refresh` | Cookie / Body | `{ refreshToken? }` | Rotates token family; detects reuse |
| `POST` | `/auth/logout` | Auth | `{ refreshToken? }` | Revokes active refresh token family |
| `POST` | `/auth/forgot-password` | Public | `{ email }` | Always returns `200` (anti-enumeration) |
| `POST` | `/auth/reset-password` | Public | `{ token, newPassword }` | Consumes `PasswordResetToken` |
| `GET` | `/auth/me` | Auth | — | Returns authenticated profile & streak summary |

### 2.3 Users & Roles (`users`, `roles`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/users/username-availability` | Public / Optional Auth | `?username=&fullName=&country=` | Checks uniqueness via Prefix Trie + HashSet + single-batch PostgreSQL B-Tree lookup; returns up to 5 suggestions when taken |
| `GET` | `/users/me/profile` | Auth | — | Full private profile + preferences |
| `POST` | `/users/me/avatar/signature` | Auth | — | Generates server-signed Cloudinary Upload API SHA-1 signature (`CLOUDINARY_*`) |
| `PATCH` | `/users/me/profile` | Auth | `{ displayName?, username?, country?, age?, educationStatus?, gender?, quote?, bio?, avatarUrl?, preferences? }` | Returns `409` with `usernameSuggestion` details if username is taken |
| `PATCH` | `/users/me/password` | Auth | `{ currentPassword, newPassword }` | Revokes old refresh tokens |
| `GET` | `/users/:username` | Public | — | Public profile, metadata, level, quote, badges (no email) |

### 2.4 Categories (`quizzes` / `admin`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/categories` | Public | `?includeInactive=false` | Active categories ordered by name |
| `POST` | `/admin/categories` | `ADMIN` | `{ name, slug?, description?, icon?, colorHex? }` | Audited |
| `PATCH` | `/admin/categories/:id` | `ADMIN` | `{ name?, description?, icon?, colorHex?, isActive? }` | Audited |

### 2.5 Quizzes & Questions (`quizzes`, `questions`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/quizzes` | Public / Optional Auth | `?q=&category=&difficulty=&sort=popular|newest&page=1&limit=12` | Lists `PUBLISHED` + `isPublic` quizzes |
| `GET` | `/quizzes/mine` | `INSTRUCTOR`, `ADMIN` | `?status=&page=1&limit=20` | Instructor's own quizzes |
| `POST` | `/quizzes` | `INSTRUCTOR`, `ADMIN` | `{ title, categoryId, description?, difficulty?, timeLimitSec?, ... }` | Creates `DRAFT` |
| `GET` | `/quizzes/:id` | Public / Owner | — | Published details (without answer keys!) or owner preview |
| `PATCH` | `/quizzes/:id` | Owner / `ADMIN` | Partial quiz settings | |
| `POST` | `/quizzes/:id/publish` | Owner / `ADMIN` | — | Validates >= 1 question with >= 1 correct option |
| `POST` | `/quizzes/:id/archive` | Owner / `ADMIN` | — | Transitions to `ARCHIVED` |
| `DELETE` | `/quizzes/:id` | Owner / `ADMIN` | — | Allowed only if no attempts/sessions exist (else archive) |
| `GET` | `/quizzes/:quizId/questions` | Owner / `ADMIN` | — | Full question editor view (includes `isCorrect`) |
| `POST` | `/quizzes/:quizId/questions` | Owner / `ADMIN` | `{ type, prompt, points, timeLimitSec?, explanation?, options[] }` | Validates option rules by `QuestionType` |
| `PATCH` | `/quizzes/:quizId/questions/:questionId` | Owner / `ADMIN` | Partial question + options replacement | |
| `DELETE` | `/quizzes/:quizId/questions/:questionId` | Owner / `ADMIN` | — | Reindexes remaining questions |
| `PUT` | `/quizzes/:quizId/questions/reorder` | Owner / `ADMIN` | `{ orderedIds: UUID[] }` | Transactional reorder |

### 2.6 Question Bank (`question-bank`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/question-bank` | `INSTRUCTOR`, `ADMIN` | `?q=&categoryId=&difficulty=&type=&page=1` | Owned bank items |
| `POST` | `/question-bank` | `INSTRUCTOR`, `ADMIN` | `{ categoryId, type, difficulty, prompt, options[], ... }` | |
| `PATCH` | `/question-bank/:id` | Owner / `ADMIN` | Partial item + options | |
| `DELETE` | `/question-bank/:id` | Owner / `ADMIN` | — | Sets `bankItemId = NULL` on cloned quiz questions |
| `POST` | `/quizzes/:quizId/questions/import-bank` | Owner / `ADMIN` | `{ bankItemIds: UUID[] }` | Deep-clones bank items into quiz |

### 2.7 Self-Paced Quiz Engine (`attempts`, `scoring`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/quizzes/:quizId/attempts` | Auth | — | Starts or resumes active `IN_PROGRESS` attempt; **omits `isCorrect` & `explanation`** |
| `GET` | `/attempts/mine` | Auth | `?status=&page=1` | User's attempt history |
| `GET` | `/attempts/:attemptId` | Owner / `ADMIN` | — | Resume active attempt (without answer keys) |
| `PUT` | `/attempts/:attemptId/answers` | Owner | `{ questionId, selectedOptionIds[], timeSpentSec }` | Idempotent per question; validates server deadline |
| `POST` | `/attempts/:attemptId/submit` | Owner | — | Transactional scoring, XP grant, streak & badge evaluation |
| `POST` | `/attempts/:attemptId/abandon` | Owner | — | Discards an active `IN_PROGRESS` attempt (`ABANDONED`) |
| `GET` | `/attempts/:attemptId/review` | Owner / Quiz Owner / `ADMIN` | — | Allowed only when `status in (SUBMITTED, EXPIRED)`; returns explanations & keys |

### 2.8 Live Multiplayer Sessions (`sessions`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/sessions/active` | Public | — | Lists active public lobby/in-progress rooms |
| `POST` | `/sessions` | `INSTRUCTOR`, `ADMIN` | `{ quizId, maxParticipants? }` | Generates unique 6-digit PIN + initializes room |
| `GET` | `/sessions/pin/:pin` | Public | — | Validates room exists & joinable (returns quiz title & status only) |
| `GET` | `/sessions/:sessionId` | Host / Participant / `ADMIN` | — | Session summary / post-game podium |
| `GET` | `/sessions/mine` | `INSTRUCTOR`, `ADMIN` | `?page=1` | Host's live session history |

### 2.9 Gamification & Leaderboards (`gamification`, `leaderboard`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/gamification/me` | Auth | — | XP, level, next-level progress, streak, unlocked & locked achievements |
| `GET` | `/gamification/xp-history` | Auth | `?page=1&limit=20` | Paginated `XpTransaction` ledger |
| `GET` | `/achievements` | Public | — | Full catalog of active badges |
| `GET` | `/leaderboards/global` | Public | `?limit=50` | Top global XP users + current user rank if authed |
| `GET` | `/leaderboards/weekly` | Public | `?week=current&limit=50` | Rolling weekly Redis ZSET leaderboard |

### 2.10 Analytics (`analytics`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/analytics/student/overview` | Auth | `?days=30` | Accuracy trend, category breakdown, weak areas |
| `GET` | `/analytics/instructor/quizzes/:quizId` | Quiz Owner / `ADMIN` | — | Attempt volume, avg score, pass rate, per-question miss rate |
| `GET` | `/analytics/admin/overview` | `ADMIN` | `?days=30` | DAU/WAU, completions, active rooms, open reports |

### 2.11 Notifications (`notifications`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/notifications` | Auth | `?unreadOnly=false&page=1` | Inbox + `unreadCount` |
| `PATCH` | `/notifications/:id/read` | Owner | — | Marks single notification read |
| `POST` | `/notifications/read-all` | Auth | — | Marks all user notifications read |

### 2.12 Moderation & Admin (`admin`)
| Method | Path | Auth | Body / Query | Notes |
| --- | --- | --- | --- | --- |
| `POST` | `/reports` | Auth | `{ targetType, targetQuizId?, targetUserId?, reason, details? }` | Submit abuse/content report |
| `GET` | `/admin/users` | `ADMIN` | `?q=&role=&status=&page=1` | User search & moderation table |
| `PATCH` | `/admin/users/:id/status` | `ADMIN` | `{ status: "ACTIVE"|"SUSPENDED", reason }` | Audited; revokes tokens on suspend |
| `PATCH` | `/admin/users/:id/role` | `ADMIN` | `{ role: "STUDENT"|"INSTRUCTOR"|"ADMIN", reason }` | Audited |
| `GET` | `/admin/quizzes` | `ADMIN` | `?status=&q=&page=1` | Platform quiz moderation |
| `PATCH` | `/admin/quizzes/:id/status` | `ADMIN` | `{ status: "PUBLISHED"|"ARCHIVED", reason }` | Audited |
| `GET` | `/admin/reports` | `ADMIN` | `?status=OPEN&page=1` | Moderation queue |
| `PATCH` | `/admin/reports/:id` | `ADMIN` | `{ status: "UNDER_REVIEW"|"RESOLVED"|"DISMISSED", resolutionNote }` | Audited + notifies reporter |
| `GET` | `/admin/audit-logs` | `ADMIN` | `?actorId=&action=&entityType=&page=1` | Immutable audit trail |

---

## 3. Socket.IO Live Multiplayer Contract (Namespace `/live`)

### 3.1 Handshake & Auth
- Connection query/auth: `auth: { token?: string, pin: string }`
- Server verifies `pin` exists in active rooms; verifies JWT if present (`userId`, `role`).

### 3.2 Client -> Server Events
| Event | Payload | Sender | Validation & Behavior |
| --- | --- | --- | --- |
| `room:join` | `{ pin, nickname }` | Player / Host | Registers participant in Redis & DB; emits `room:state` + broadcasts `room:player_joined` |
| `room:sync` | `{ pin }` | Player / Host | Reconnect recovery: returns authoritative current state & remaining `ms` |
| `host:start` | `{ pin }` | Host only | Transitions `LOBBY -> IN_PROGRESS`, broadcasts Question `0` |
| `host:next` | `{ pin }` | Host only | Advances from `LEADERBOARD` to next question or `COMPLETED` |
| `host:end` | `{ pin }` | Host only | Ends session early, persists results & XP |
| `player:answer` | `{ pin, questionId, selectedOptionIds }` | Player | Redis `SET NX` lock + server timestamp check (`<= questionEndsAt`); computes score |

### 3.3 Server -> Client Events
| Event | Payload | Recipients |
| --- | --- | --- |
| `room:state` | `{ sessionId, pin, status, participants[], currentQuestion?, remainingMs, hasAnsweredCurrent }` | Joining / reconnecting socket |
| `room:player_joined` | `{ participant: { id, nickname, score }, count }` | Room |
| `room:player_left` | `{ participantId, count }` | Room |
| `question:start` | `{ index, total, question: { id, type, prompt, mediaUrl, points, options: [{ id, label }] }, startedAt, endsAt }` | Room (**no `isCorrect`**) |
| `answer:ack` | `{ questionId, accepted: true, responseTimeMs }` | Answering socket only |
| `question:reveal` | `{ questionId, correctOptionIds[], explanation?, optionCounts, yourResult?: { isCorrect, pointsAwarded, streak } }` | Room / per-socket result |
| `leaderboard:update` | `{ topPlayers: [{ participantId, nickname, score, rank, streak }], totalPlayers }` | Room |
| `session:ended` | `{ sessionId, podium: [...], xpEarnedByUser? }` | Room |
| `room:error` | `{ code, message }` | Requesting socket |
