# QuizPulse — Database Architecture & Operations (`DATABASE_ARCHITECTURE.md`)

## 1. Database Technology
- **Engine:** PostgreSQL 16 (configured via `DATABASE_URL`)
- **ORM:** Prisma ORM (`@prisma/client` / `prisma` v6, schema at `server/prisma/schema.prisma`)
- **Singleton & Connection Management:** `server/src/lib/prisma.ts` maintains a global singleton in non-production to prevent connection exhaustion during hot reloads, exposes `pingDatabase()` for `/api/v1/health`, and cleanly disconnects on `SIGTERM`/`SIGINT` in `server/src/server.ts`.

---

## 2. Connection Pooling
For production PostgreSQL deployments, configure connection pooling directly via `DATABASE_URL` query parameters (or PgBouncer):
```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/quizpulse?schema=public&connection_limit=20&pool_timeout=10
```

---

## 3. Core Data Model & Relationships
- **Identity & Auth:**
  - `User` (`users`) — stores `role` (`STUDENT | INSTRUCTOR | ADMIN | SUPER_ADMIN`), `status` (`ACTIVE | PENDING | APPROVED | REJECTED | SUSPENDED`), approval metadata (`approvedById`, `approvedAt`, `rejectedAt`, `statusReason`), XP/level, and profile metadata.
  - `RefreshToken` (`refresh_tokens`) — hashed refresh tokens with `familyId` for rotation & reuse revocation.
  - `PasswordResetToken` (`password_reset_tokens`) — hashed 30-minute reset tokens.
- **Content & Quiz Engine:**
  - `Category`, `Quiz`, `Question`, `QuestionOption`, `QuestionBankItem`.
- **Gameplay, Gamification & Governance:**
  - `Attempt`, `AttemptAnswer`, `LiveSession`, `SessionParticipant`.
  - `XpTransaction`, `Achievement`, `UserAchievement`, `UserStreak`, `Notification`.
  - `ContentReport`, `AuditLog`.

---

## 4. Key Indexes
- `users`: `@@index([role, status])`, `@@index([totalXp(sort: Desc)])`, `@@index([status, totalXp(sort: Desc), createdAt(sort: Asc)])` for fast global/role filtering and leaderboard pagination.
- Foreign keys and unique constraints (`email`, `username`, `tokenHash`, `slug`, `pinCode`) enforce referential integrity and prevent duplicate accounts or double-credited XP.

---

## 5. Version-Controlled Migrations
Migrations are stored under `server/prisma/migrations/`:
1. `20261201100744_init`
2. `20261201104910_add_profile_fields`
3. `20261202120000_optimize_leaderboard_attempts_indexes`
4. `20261213164500_add_super_admin_and_approval_status`

**Development:**
```bash
npm run prisma:migrate
```
**Production / CI (non-destructive apply):**
```bash
npm run prisma:migrate:deploy
```

---

## 6. Backup & Restoration Commands

### Backup (Docker Compose PostgreSQL)
```bash
docker compose exec -T postgres pg_dump -U quizpulse -d quizpulse -Fc > backup_$(date +%Y%m%d_%H%M%S).dump
```

### Backup (Direct / Managed PostgreSQL)
```bash
pg_dump "$DATABASE_URL" -Fc -f quizpulse_backup.dump
```

### Restore (Docker Compose PostgreSQL)
```bash
cat quizpulse_backup.dump | docker compose exec -T postgres pg_restore -U quizpulse -d quizpulse --clean --if-exists
```

### Restore (Direct PostgreSQL)
```bash
pg_restore --dbname="$DATABASE_URL" --clean --if-exists quizpulse_backup.dump
```
