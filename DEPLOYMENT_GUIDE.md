# QuizPulse — Production Deployment Guide (`DEPLOYMENT_GUIDE.md`)

## 1. Recommended Production Topology
- **Compute:** Linux VPS (Ubuntu 24.04, 2+ vCPU, 2+ GB RAM) running Docker Compose `--profile prod`, or managed containers (Render / Railway / Fly.io).
- **Reverse Proxy & HTTPS:** Caddy or host Nginx in front of `localhost:8080` providing automatic Let's Encrypt TLS certificates.
- **Database:** Self-hosted `postgres:16-alpine` with named volume `pgdata`, or managed PostgreSQL (RDS / Neon / Supabase) via `DATABASE_URL`.

---

## 2. Exact Operational Commands

### 1. Local Development
```bash
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev:server   # Terminal 1
npm run dev:client   # Terminal 2
```

### 2. Running Tests & Lint
```bash
npm run lint
npm run test
```

### 3. Building Docker Images
```bash
docker compose --profile prod build
```

### 4. Starting Containers
```bash
docker compose --profile prod up -d
```

### 5. Stopping Containers
```bash
docker compose --profile prod down
```

### 6. Viewing Logs
```bash
docker compose --profile prod logs -f backend frontend
```

### 7. Restarting Services
```bash
docker compose --profile prod restart backend frontend
```

### 8. Updating the Application (Zero-Reset Rollout)
```bash
git pull origin main
docker compose --profile prod build
docker compose --profile prod up -d
docker compose exec backend npm run prisma:migrate:deploy
```

### 9. Database Backup
```bash
docker compose exec -T postgres pg_dump -U quizpulse -d quizpulse -Fc > quizpulse_$(date +%Y%m%d).dump
```

### 10. Database Restore
```bash
cat quizpulse_YYYYMMDD.dump | docker compose exec -T postgres pg_restore -U quizpulse -d quizpulse --clean --if-exists
```

### 11. Production Reverse Proxy Example (Caddyfile)
```caddy
quizpulse.example.com {
    reverse_proxy 127.0.0.1:8080
}
```
Caddy automatically provisions and renews TLS certificates and forwards WebSocket upgrades (`/socket.io/`).

### 12. Rollback Strategy
Tag production images before deploying (`docker tag quizpulse-backend:latest quizpulse-backend:prev`) and revert with `git checkout <tag>` + `docker compose --profile prod up -d` if health checks fail.
