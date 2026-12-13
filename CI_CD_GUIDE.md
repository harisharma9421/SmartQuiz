# QuizPulse — CI/CD Pipeline Guide (`CI_CD_GUIDE.md`)

All GitHub Actions workflows live under `.github/workflows/` and run on `push` / `pull_request` to `main` and `develop`, as well as manual `workflow_dispatch`.

---

## Workflows

1. **`backend-ci.yml`**
   - Checks out code, sets up Node.js 22 with `npm` cache, runs `npm ci`.
   - Generates Prisma Client (`npm run prisma:generate`).
   - Runs backend lint/typecheck (`npm run lint --workspace=@quizpulse/server`).
   - Executes all Vitest unit & integration tests (`npm run test --workspace=@quizpulse/server`).
   - Verifies production build (`npm run build --workspace=@quizpulse/server`).

2. **`frontend-ci.yml`**
   - Sets up Node.js 22 with `npm` cache and `npm ci`.
   - Runs frontend lint/typecheck (`npm run lint --workspace=@quizpulse/client`).
   - Executes React component & integration tests (`npm run test --workspace=@quizpulse/client`).
   - Builds the Vite production bundle (`npm run build --workspace=@quizpulse/client`).

3. **`database-ci.yml`**
   - Spins up an isolated `postgres:16-alpine` service container with health checks.
   - Runs `prisma validate`, `npm run prisma:migrate:deploy`, and `npm run prisma:seed` using isolated CI credentials (never touches production data).

4. **`security.yml`**
   - Runs `npm audit --audit-level=high` for dependency vulnerabilities.
   - Runs `gitleaks/gitleaks-action@v2` across Git history to detect accidentally committed secrets.
