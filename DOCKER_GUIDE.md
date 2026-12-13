# QuizPulse — Docker Architecture & Usage Guide (`DOCKER_GUIDE.md`)

## 1. Container Architecture
QuizPulse uses multi-stage Docker builds and internal networking:
- **`server/Dockerfile` (`@quizpulse/server`)**:
  - Builder stage (`node:22-alpine`): installs dependencies, runs `prisma generate`, compiles TypeScript to `server/dist/`.
  - Production stage (`node:22-alpine`): installs production-only dependencies (`npm ci --omit=dev`), runs as non-root `node` user, exposes port `4000`, and includes a `HEALTHCHECK` against `/api/v1/health`.
- **`client/Dockerfile` (`@quizpulse/client`)**:
  - Builder stage (`node:22-alpine`): builds the Vite React SPA (`client/dist/`).
  - Production stage (`nginxinc/nginx-unprivileged:1.27-alpine`): serves static files on port `8080` as a non-root user and proxies `/api/` and `/socket.io/` (WebSockets) to `backend:4000` via `client/nginx.conf`.
- **`docker-compose.yml`**:
  - `postgres` (`postgres:16-alpine`) & `redis` (`redis:7-alpine`) on internal bridge network `quizpulse_internal` (no public ports exposed in production).
  - Supports `prod` profile (optimized builds) and `dev` profile (hot-reload source mounts).

---

## 2. Quick Commands

### Verify Docker & Compose Configuration
```bash
docker --version
docker compose version
docker compose --profile prod config
```

### Run Production Profile
```bash
cp .env.example .env
# Edit .env and set a strong JWT_ACCESS_SECRET (32+ chars) and passwords
docker compose --profile prod build
docker compose --profile prod up -d
```

### Run Database Migrations & Seed in Docker
```bash
docker compose exec backend npm run prisma:migrate:deploy
docker compose exec backend npm run prisma:seed
```

### Run Development Profile (Hot Reload)
```bash
docker compose --profile dev up
```

### Stop & Inspect Logs
```bash
docker compose --profile prod ps
docker compose --profile prod logs -f
docker compose --profile prod down
```
