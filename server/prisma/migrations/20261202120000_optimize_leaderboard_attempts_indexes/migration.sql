-- CreateIndex
CREATE INDEX IF NOT EXISTS "users_status_totalXp_createdAt_idx" ON "users"("status", "totalXp" DESC, "createdAt" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "quizzes_status_isPublic_publishedAt_idx" ON "quizzes"("status", "isPublic", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "quizzes_creatorId_status_updatedAt_idx" ON "quizzes"("creatorId", "status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "attempts_userId_quizId_status_startedAt_idx" ON "attempts"("userId", "quizId", "status", "startedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "attempts_userId_startedAt_idx" ON "attempts"("userId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "attempts_userId_status_submittedAt_idx" ON "attempts"("userId", "status", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "attempts_quizId_status_submittedAt_idx" ON "attempts"("quizId", "status", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "attempt_answers_questionId_isCorrect_idx" ON "attempt_answers"("questionId", "isCorrect");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "xp_transactions_createdAt_userId_idx" ON "xp_transactions"("createdAt" DESC, "userId");
