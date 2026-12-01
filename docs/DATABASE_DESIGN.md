# QuizPulse — Database Design Specification

> **Version:** 1.0.0  
> **Phase:** Phase 1 — Architecture & Planning (`QP-003`)  
> **Database Engine:** PostgreSQL `18.3` via Prisma ORM  
> **Entity Count:** `21` normalized tables + `11` enums

---

## 1. Design Conventions

- **Primary Keys:** `UUID v4` (`String @id @default(uuid())`) across all entities for unguessable public identifiers and horizontal safety.
- **Timestamps:** UTC `DateTime @default(now())` (`createdAt`) and `@updatedAt` (`updatedAt`).
- **Soft vs. Hard Deletion:**
  - `Quiz`, `User`, `Category` support lifecycle status (`ARCHIVED` / `SUSPENDED` / `isActive`) to preserve historical `Attempt`, `SessionAnswer`, `XpTransaction`, and `AuditLog` integrity.
  - Child structural entities (`Question`, `QuestionOption`, `RefreshToken`, `AttemptAnswer`, `Notification`) cascade cleanly where parent deletion is valid (`DRAFT` quiz cleanup, user token revocation).
  - Financial/gamification and audit records (`XpTransaction`, `AuditLog`) are **append-only / immutable** (`onDelete: Restrict` or nullable `actorId` with `SetNull` while preserving `actorSnapshot`).

---

## 2. Enums

| Enum Name | Values | Usage |
| --- | --- | --- |
| `Role` | `STUDENT`, `INSTRUCTOR`, `ADMIN` | `User.role` |
| `UserStatus` | `ACTIVE`, `SUSPENDED` | `User.status` |
| `Difficulty` | `EASY`, `MEDIUM`, `HARD` | `Quiz.difficulty`, `QuestionBankItem.difficulty` |
| `QuizStatus` | `DRAFT`, `PUBLISHED`, `ARCHIVED` | `Quiz.status` |
| `QuestionType` | `MCQ`, `TRUE_FALSE`, `MULTI_SELECT` | `Question.type`, `QuestionBankItem.type` |
| `AttemptStatus` | `IN_PROGRESS`, `SUBMITTED`, `EXPIRED`, `ABANDONED` | `Attempt.status` |
| `LiveSessionStatus` | `LOBBY`, `IN_PROGRESS`, `PAUSED`, `COMPLETED`, `CANCELLED` | `LiveSession.status` |
| `XpSourceType` | `ATTEMPT_COMPLETION`, `LIVE_SESSION`, `ACHIEVEMENT_BONUS`, `STREAK_BONUS`, `ADMIN_ADJUSTMENT` | `XpTransaction.sourceType` |
| `NotificationType` | `QUIZ_PUBLISHED`, `ACHIEVEMENT_UNLOCKED`, `SESSION_INVITE`, `REPORT_RESOLVED`, `SYSTEM_ANNOUNCEMENT` | `Notification.type` |
| `ReportTargetType` | `QUIZ`, `QUESTION`, `USER` | `ContentReport.targetType` |
| `ReportStatus` | `OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED` | `ContentReport.status` |

---

## 3. Normalized Table Definitions (21 Entities)

### 3.1 Identity, Auth & Preferences

#### 1. `users` (`User`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `email` | `VARCHAR(255)` | `UNIQUE NOT NULL` | Normalized lowercase |
| `username` | `VARCHAR(50)` | `UNIQUE NOT NULL` | Alphanumeric + underscore |
| `passwordHash` | `TEXT` | `NOT NULL` | Argon2id digest |
| `displayName` | `VARCHAR(100)` | `NOT NULL` | |
| `role` | `Role` | `DEFAULT STUDENT` | `STUDENT | INSTRUCTOR | ADMIN` |
| `status` | `UserStatus` | `DEFAULT ACTIVE` | `ACTIVE | SUSPENDED` |
| `avatarUrl` | `TEXT` | `NULL` | Cloudinary uploaded avatar `secure_url` |
| `country` | `VARCHAR(80)` | `NULL` | User country/region |
| `age` | `INTEGER` | `NULL` | Validated `5..120` |
| `educationStatus` | `VARCHAR(60)` | `NULL` | `HIGH_SCHOOL | UNDERGRADUATE | GRADUATE | POSTGRADUATE | SELF_TAUGHT | PROFESSIONAL | EDUCATOR | OTHER` |
| `gender` | `VARCHAR(40)` | `NULL` | `MALE | FEMALE | NON_BINARY | PREFER_NOT_TO_SAY | OTHER` |
| `quote` | `VARCHAR(200)` | `NULL` | Personal scholar quote / motto |
| `bio` | `VARCHAR(300)` | `NULL` | |
| `preferences` | `JSONB` | `DEFAULT '{}'` | Theme, soundFX, emailOptIn |
| `totalXp` | `INTEGER` | `DEFAULT 0` | Cached aggregate synced in tx with `XpTransaction` |
| `level` | `INTEGER` | `DEFAULT 1` | Derived from `totalXp` |
| `lastLoginAt` | `TIMESTAMPTZ` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |
- **Indexes:** `idx_users_role_status (role, status)`, `idx_users_total_xp (totalXp DESC)`

#### 2. `refresh_tokens` (`RefreshToken`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `tokenHash` | `VARCHAR(128)` | `UNIQUE NOT NULL` | SHA-256 of opaque token |
| `familyId` | `UUID` | `NOT NULL` | Shared across rotated chain for reuse detection |
| `expiresAt` | `TIMESTAMPTZ` | `NOT NULL` | |
| `revokedAt` | `TIMESTAMPTZ` | `NULL` | Set on rotation or logout |
| `replacedById` | `UUID` | `NULL` | Next token ID in family |
| `userAgent` | `VARCHAR(255)` | `NULL` | |
| `ipAddress` | `VARCHAR(64)` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Indexes:** `idx_refresh_user (userId)`, `idx_refresh_family (familyId)`

#### 3. `password_reset_tokens` (`PasswordResetToken`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `tokenHash` | `VARCHAR(128)` | `UNIQUE NOT NULL` | SHA-256 of reset token |
| `expiresAt` | `TIMESTAMPTZ` | `NOT NULL` | 30-minute window |
| `usedAt` | `TIMESTAMPTZ` | `NULL` | Single-use marker |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Indexes:** `idx_reset_user (userId)`

---

### 3.2 Quiz Authoring & Reusable Question Bank

#### 4. `categories` (`Category`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `name` | `VARCHAR(80)` | `UNIQUE NOT NULL` | |
| `slug` | `VARCHAR(90)` | `UNIQUE NOT NULL` | URL-safe slug |
| `description` | `VARCHAR(255)` | `NULL` | |
| `icon` | `VARCHAR(50)` | `NULL` | Lucide icon name |
| `colorHex` | `VARCHAR(16)` | `NULL` | Badge accent |
| `isActive` | `BOOLEAN` | `DEFAULT true` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |

#### 5. `quizzes` (`Quiz`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `creatorId` | `UUID` | FK -> `users.id` (`RESTRICT`) | Instructor/Admin owner |
| `categoryId` | `UUID` | FK -> `categories.id` (`RESTRICT`) | |
| `title` | `VARCHAR(160)` | `NOT NULL` | |
| `slug` | `VARCHAR(180)` | `UNIQUE NOT NULL` | |
| `description` | `TEXT` | `NULL` | |
| `coverImageUrl` | `TEXT` | `NULL` | |
| `difficulty` | `Difficulty` | `DEFAULT MEDIUM` | |
| `status` | `QuizStatus` | `DEFAULT DRAFT` | `DRAFT | PUBLISHED | ARCHIVED` |
| `isPublic` | `BOOLEAN` | `DEFAULT true` | Visible in discovery |
| `timeLimitSec` | `INTEGER` | `NULL` | Self-paced total limit (`null` = untimed) |
| `defaultQuestionTimeSec` | `INTEGER` | `DEFAULT 30` | Live & per-question fallback |
| `passingScorePct` | `INTEGER` | `DEFAULT 60` | `0..100` |
| `maxAttempts` | `INTEGER` | `NULL` | `null` = unlimited |
| `shuffleQuestions` | `BOOLEAN` | `DEFAULT false` | |
| `shuffleOptions` | `BOOLEAN` | `DEFAULT false` | |
| `showExplanations` | `BOOLEAN` | `DEFAULT true` | Shown post-submission only |
| `tags` | `TEXT[]` | `DEFAULT '{}'` | Search tags |
| `publishedAt` | `TIMESTAMPTZ` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |
- **Indexes:** `idx_quizzes_status_public (status, isPublic, categoryId)`, `idx_quizzes_creator (creatorId, status)`

#### 6. `questions` (`Question`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `quizId` | `UUID` | FK -> `quizzes.id` (`CASCADE`) | |
| `bankItemId` | `UUID` | FK -> `question_bank_items.id` (`SET NULL`) | Optional origin reference |
| `type` | `QuestionType` | `NOT NULL` | `MCQ | TRUE_FALSE | MULTI_SELECT` |
| `prompt` | `TEXT` | `NOT NULL` | |
| `explanation` | `TEXT` | `NULL` | |
| `mediaUrl` | `TEXT` | `NULL` | |
| `points` | `INTEGER` | `DEFAULT 100` | Positive integer |
| `timeLimitSec` | `INTEGER` | `NULL` | Overrides quiz default |
| `orderIndex` | `INTEGER` | `NOT NULL` | 0-based sequence |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |
- **Constraints:** `UNIQUE (quizId, orderIndex)` (deferrable or reindexed via service transaction)

#### 7. `question_options` (`QuestionOption`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `questionId` | `UUID` | FK -> `questions.id` (`CASCADE`) | |
| `label` | `TEXT` | `NOT NULL` | Option text |
| `isCorrect` | `BOOLEAN` | `DEFAULT false` | **Never serialized before submit/reveal** |
| `orderIndex` | `INTEGER` | `NOT NULL` | |
- **Indexes:** `idx_qopt_question (questionId, orderIndex)`

#### 8. `question_bank_items` (`QuestionBankItem`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `ownerId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `categoryId` | `UUID` | FK -> `categories.id` (`RESTRICT`) | |
| `type` | `QuestionType` | `NOT NULL` | |
| `difficulty` | `Difficulty` | `DEFAULT MEDIUM` | |
| `prompt` | `TEXT` | `NOT NULL` | |
| `explanation` | `TEXT` | `NULL` | |
| `mediaUrl` | `TEXT` | `NULL` | |
| `defaultPoints` | `INTEGER` | `DEFAULT 100` | |
| `defaultTimeLimitSec` | `INTEGER` | `DEFAULT 30` | |
| `tags` | `TEXT[]` | `DEFAULT '{}'` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |
- **Indexes:** `idx_qbank_owner_cat_diff (ownerId, categoryId, difficulty)`

#### 9. `question_bank_options` (`QuestionBankOption`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `bankItemId` | `UUID` | FK -> `question_bank_items.id` (`CASCADE`) | |
| `label` | `TEXT` | `NOT NULL` | |
| `isCorrect` | `BOOLEAN` | `DEFAULT false` | |
| `orderIndex` | `INTEGER` | `NOT NULL` | |
- **Indexes:** `idx_qbank_opt_item (bankItemId, orderIndex)`

---

### 3.3 Self-Paced Attempts & Scoring

#### 10. `attempts` (`Attempt`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `quizId` | `UUID` | FK -> `quizzes.id` (`RESTRICT`) | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `status` | `AttemptStatus` | `DEFAULT IN_PROGRESS` | |
| `questionOrder` | `UUID[]` | `NOT NULL` | Frozen order for deterministic recovery |
| `optionOrders` | `JSONB` | `DEFAULT '{}'` | Map `{ questionId: [optionId...] }` |
| `score` | `INTEGER` | `DEFAULT 0` | |
| `maxScore` | `INTEGER` | `NOT NULL` | Sum of question points at start |
| `correctCount` | `INTEGER` | `DEFAULT 0` | |
| `totalQuestions` | `INTEGER` | `NOT NULL` | |
| `accuracyPct` | `DECIMAL(5,2)` | `DEFAULT 0` | |
| `passed` | `BOOLEAN` | `DEFAULT false` | |
| `xpAwarded` | `INTEGER` | `DEFAULT 0` | |
| `startedAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `expiresAt` | `TIMESTAMPTZ` | `NULL` | Server authoritative deadline |
| `submittedAt` | `TIMESTAMPTZ` | `NULL` | |
| `durationSec` | `INTEGER` | `NULL` | |
- **Indexes:** `idx_attempts_user_quiz (userId, quizId, status)`, `idx_attempts_quiz_submitted (quizId, submittedAt DESC)`

#### 11. `attempt_answers` (`AttemptAnswer`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `attemptId` | `UUID` | FK -> `attempts.id` (`CASCADE`) | |
| `questionId` | `UUID` | FK -> `questions.id` (`RESTRICT`) | |
| `selectedOptionIds` | `UUID[]` | `NOT NULL` | Player chosen option UUIDs |
| `isCorrect` | `BOOLEAN` | `NOT NULL` | Evaluated server-side |
| `pointsAwarded` | `INTEGER` | `NOT NULL` | |
| `timeSpentSec` | `INTEGER` | `DEFAULT 0` | |
| `answeredAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Constraints:** `UNIQUE (attemptId, questionId)` (idempotency & upsert guarantee)

---

### 3.4 Live Multiplayer Sessions

#### 12. `live_sessions` (`LiveSession`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `quizId` | `UUID` | FK -> `quizzes.id` (`RESTRICT`) | |
| `hostId` | `UUID` | FK -> `users.id` (`RESTRICT`) | |
| `pinCode` | `CHAR(6)` | `NOT NULL` | Active room lookup; partial unique index on active rooms |
| `status` | `LiveSessionStatus` | `DEFAULT LOBBY` | |
| `currentQuestionIndex` | `INTEGER` | `DEFAULT -1` | `-1` in lobby |
| `questionStartedAt` | `TIMESTAMPTZ` | `NULL` | |
| `questionEndsAt` | `TIMESTAMPTZ` | `NULL` | |
| `maxParticipants` | `INTEGER` | `DEFAULT 100` | |
| `startedAt` | `TIMESTAMPTZ` | `NULL` | |
| `endedAt` | `TIMESTAMPTZ` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Indexes:** `idx_sessions_pin_status (pinCode, status)`, `idx_sessions_host (hostId, createdAt DESC)`

#### 13. `session_participants` (`SessionParticipant`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `sessionId` | `UUID` | FK -> `live_sessions.id` (`CASCADE`) | |
| `userId` | `UUID` | FK -> `users.id` (`SET NULL`) | Nullable if guest participant allowed |
| `nickname` | `VARCHAR(40)` | `NOT NULL` | |
| `score` | `INTEGER` | `DEFAULT 0` | Synced from Redis on end |
| `correctCount` | `INTEGER` | `DEFAULT 0` | |
| `currentStreak` | `INTEGER` | `DEFAULT 0` | |
| `maxStreak` | `INTEGER` | `DEFAULT 0` | |
| `rank` | `INTEGER` | `NULL` | Final podium rank |
| `isConnected` | `BOOLEAN` | `DEFAULT true` | |
| `joinedAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `leftAt` | `TIMESTAMPTZ` | `NULL` | |
- **Constraints:** `UNIQUE (sessionId, nickname)`, partial unique `(sessionId, userId)` when `userId IS NOT NULL`

#### 14. `session_answers` (`SessionAnswer`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `sessionId` | `UUID` | FK -> `live_sessions.id` (`CASCADE`) | |
| `participantId` | `UUID` | FK -> `session_participants.id` (`CASCADE`) | |
| `questionId` | `UUID` | FK -> `questions.id` (`RESTRICT`) | |
| `selectedOptionIds` | `UUID[]` | `NOT NULL` | |
| `isCorrect` | `BOOLEAN` | `NOT NULL` | |
| `pointsAwarded` | `INTEGER` | `NOT NULL` | Speed + streak evaluated |
| `responseTimeMs` | `INTEGER` | `NOT NULL` | Server-measured delta |
| `answeredAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Constraints:** `UNIQUE (sessionId, participantId, questionId)` (hard DB guard against duplicate live answers)

---

### 3.5 Gamification, Notifications & Moderation

#### 15. `xp_transactions` (`XpTransaction`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `sourceType` | `XpSourceType` | `NOT NULL` | |
| `sourceId` | `UUID` | `NULL` | `attemptId`, `sessionId`, or `achievementId` |
| `idempotencyKey` | `VARCHAR(160)` | `UNIQUE NOT NULL` | Prevents duplicate XP credit |
| `amount` | `INTEGER` | `NOT NULL` | |
| `description` | `VARCHAR(255)` | `NOT NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | Immutable ledger |
- **Indexes:** `idx_xp_user_created (userId, createdAt DESC)`

#### 16. `achievements` (`Achievement`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `code` | `VARCHAR(60)` | `UNIQUE NOT NULL` | e.g. `FIRST_QUIZ`, `STREAK_7`, `PERFECT_SCORE` |
| `name` | `VARCHAR(100)` | `NOT NULL` | |
| `description` | `VARCHAR(255)` | `NOT NULL` | |
| `icon` | `VARCHAR(60)` | `NOT NULL` | |
| `xpReward` | `INTEGER` | `DEFAULT 50` | |
| `criteria` | `JSONB` | `NOT NULL` | Declarative evaluation rule |
| `isActive` | `BOOLEAN` | `DEFAULT true` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |

#### 17. `user_achievements` (`UserAchievement`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `achievementId` | `UUID` | FK -> `achievements.id` (`CASCADE`) | |
| `unlockedAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Constraints:** `UNIQUE (userId, achievementId)`

#### 18. `user_streaks` (`UserStreak`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | `UNIQUE` FK -> `users.id` (`CASCADE`) | 1:1 with user |
| `currentStreak` | `INTEGER` | `DEFAULT 0` | Consecutive active days |
| `longestStreak` | `INTEGER` | `DEFAULT 0` | |
| `lastActivityDate` | `DATE` | `NULL` | UTC calendar date |
| `updatedAt` | `TIMESTAMPTZ` | `@updatedAt` | |

#### 19. `notifications` (`Notification`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `userId` | `UUID` | FK -> `users.id` (`CASCADE`) | |
| `type` | `NotificationType` | `NOT NULL` | |
| `title` | `VARCHAR(140)` | `NOT NULL` | |
| `body` | `TEXT` | `NOT NULL` | |
| `actionUrl` | `VARCHAR(255)` | `NULL` | |
| `metadata` | `JSONB` | `DEFAULT '{}'` | |
| `isRead` | `BOOLEAN` | `DEFAULT false` | |
| `readAt` | `TIMESTAMPTZ` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
- **Indexes:** `idx_notif_user_unread (userId, isRead, createdAt DESC)`

#### 20. `content_reports` (`ContentReport`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `reporterId` | `UUID` | FK -> `users.id` (`SET NULL`) | |
| `targetType` | `ReportTargetType` | `NOT NULL` | `QUIZ | QUESTION | USER` |
| `targetQuizId` | `UUID` | FK -> `quizzes.id` (`SET NULL`) | Optional typed FK |
| `targetUserId` | `UUID` | FK -> `users.id` (`SET NULL`) | Optional typed FK |
| `reason` | `VARCHAR(100)` | `NOT NULL` | |
| `details` | `TEXT` | `NULL` | |
| `status` | `ReportStatus` | `DEFAULT OPEN` | |
| `resolvedById` | `UUID` | FK -> `users.id` (`SET NULL`) | |
| `resolutionNote` | `TEXT` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `resolvedAt` | `TIMESTAMPTZ` | `NULL` | |
- **Indexes:** `idx_reports_status (status, createdAt DESC)`

#### 21. `audit_logs` (`AuditLog`)
| Column | Type | Constraints / Default | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `actorId` | `UUID` | FK -> `users.id` (`SET NULL`) | Preserved even if user removed |
| `actorRole` | `Role` | `NULL` | Snapshot at time of action |
| `action` | `VARCHAR(100)` | `NOT NULL` | e.g. `USER_SUSPENDED`, `QUIZ_ARCHIVED` |
| `entityType` | `VARCHAR(60)` | `NOT NULL` | |
| `entityId` | `UUID` | `NULL` | |
| `metadata` | `JSONB` | `DEFAULT '{}'` | Diff / IP / reason |
| `ipAddress` | `VARCHAR(64)` | `NULL` | |
| `createdAt` | `TIMESTAMPTZ` | `DEFAULT now()` | Immutable append-only |
- **Indexes:** `idx_audit_actor_created (actorId, createdAt DESC)`, `idx_audit_entity (entityType, entityId)`

---

## 4. Critical Transaction Boundaries

1. **Attempt Submission (`submitAttempt`):** Single `prisma.$transaction`:
   - Lock/update `Attempt` (`status: 'IN_PROGRESS' -> 'SUBMITTED'`).
   - Insert `XpTransaction` (unique `idempotencyKey`).
   - Increment `User.totalXp` & recompute `User.level`.
   - Upsert `UserStreak` & insert newly unlocked `UserAchievement` rows + bonus `XpTransaction`s.
2. **Live Session Persistence (`finalizeLiveSession`):** Single `prisma.$transaction`:
   - Update `LiveSession` (`status -> 'COMPLETED'`, `endedAt`).
   - Bulk-update `SessionParticipant` scores/ranks/streaks + `createMany` `SessionAnswer` (`skipDuplicates: true`).
   - Credit `XpTransaction` per authenticated participant (`session:{sessionId}:participant:{participantId}`).
3. **Refresh Token Rotation:** Single `prisma.$transaction`:
   - Mark old `RefreshToken` revoked + create replacement token in same `familyId`.

---

## 5. Entity Relationship Overview

```mermaid
erDiagram
    User ||--o{ RefreshToken : "holds"
    User ||--o{ PasswordResetToken : "requests"
    User ||--o{ Quiz : "creates"
    User ||--o{ QuestionBankItem : "owns"
    Category ||--o{ Quiz : "classifies"
    Quiz ||--o{ Question : "contains"
    Question ||--o{ QuestionOption : "has"
    User ||--o{ Attempt : "takes"
    Quiz ||--o{ Attempt : "attempted_in"
    Attempt ||--o{ AttemptAnswer : "records"
    Quiz ||--o{ LiveSession : "hosted_as"
    LiveSession ||--o{ SessionParticipant : "admits"
    LiveSession ||--o{ SessionAnswer : "collects"
    User ||--o{ XpTransaction : "earns"
    User ||--o| UserStreak : "tracks"
    User ||--o{ UserAchievement : "unlocks"
    Achievement ||--o{ UserAchievement : "awarded_via"
    User ||--o{ Notification : "receives"
    User ||--o{ ContentReport : "files_or_resolves"
    User ||--o{ AuditLog : "performs"
```

