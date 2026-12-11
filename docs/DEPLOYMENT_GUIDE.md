# QuizPulse — Production & Local Deployment Guide

> **Prepared By:** Abhay Bhise (Security, QA Sign-Off & Deployment Documentation)  
> **Architecture:** Modular Monolith (`server/` Express + Socket.IO + Prisma + PostgreSQL + Redis, `client/` React + Vite SPA)

---

## 1. Local Development Deployment

### Step 1: Clone & Install Dependencies
```bash
git clone https://github.com/harisharma9421/SmartQuiz.git
cd SmartQuiz
npm install
```

### Step 2: Configure Environment
Create `server/.env` using the template in [ENVIRONMENT_SETUP_CHECKLIST.md](./ENVIRONMENT_SETUP_CHECKLIST.md).

### Step 3: Initialize Database (PostgreSQL)
Ensure PostgreSQL is running on port `5432`, then generate the Prisma Client, apply migrations, and seed baseline data:
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### Step 4: Start Backend & Frontend
Run in two separate terminals from the repository root:
```bash
# Terminal 1 — Express + Socket.IO API (http://localhost:4000)
npm run dev:server

# Terminal 2 — Vite React Client (http://localhost:5173)
npm run dev:client
```

---

## 2. Production Build & Startup

### Step 1: Build Workspaces
```bash
npm ci
npm run prisma:generate
npm run build
```
- `server/` compiles TypeScript to `server/dist/` (`server/dist/server.js`).
- `client/` bundles the static React SPA into `client/dist/`.

### Step 2: Run Production Database Migrations
Always use `migrate deploy` (never `migrate dev`) in staging/production:
```bash
npx prisma migrate deploy --schema server/prisma/schema.prisma
```
*(Optional on first deploy only)*: Seed initial categories and admin account:
```bash
npm run prisma:seed
```

### Step 3: Start Backend Server
```bash
NODE_ENV=production npm run start --workspace=@quizpulse/server
```
Or via PM2 / process manager:
```bash
pm2 start server/dist/server.js --name quizpulse-api
```

### Step 4: Serve Frontend & Reverse Proxy (Nginx Example)
Serve `client/dist/` statically and proxy `/api` and `/socket.io` (with WebSocket upgrade headers) to `http://127.0.0.1:4000`:

```nginx
server {
    listen 443 ssl http2;
    server_name quizpulse.example.com;

    root /var/www/quizpulse/client/dist;
    index index.html;

    # SPA fallback routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # REST API + Swagger
    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Socket.IO Live Multiplayer WebSockets
    location /socket.io/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400s;
    }
}
```

---

## 3. Infrastructure & Scaling Notes

1. **PostgreSQL 18.3 (Source of Truth):**
   - Enable automated daily backups (`pg_dump` or managed snapshots).
   - Ensure connection pooling (e.g., PgBouncer) if running multiple API replicas.
2. **Redis (`REDIS_URL`):**
   - Required when scaling `server/` horizontally across multiple instances so `@socket.io/redis-adapter` broadcasts live room events across all workers.
   - In single-node deployments without Redis, QuizPulse automatically operates with an in-memory live room coordinator fallback.
3. **Security Hardening in Production:**
   - Set `NODE_ENV=production`, `COOKIE_SECURE=true`, and a 32+ character random `JWT_ACCESS_SECRET`.
   - Restrict `CORS_ORIGIN` to the exact production HTTPS origin(s).
   - Configure `EMAIL_USER` / `EMAIL_PASS` (or transactional SMTP relay) for Forgot Password recovery emails.
   - If behind Nginx/Cloudflare, configure Express `trust proxy` if deploying multi-hop rate limiting per client IP.

---

## 4. Post-Deployment Smoke Test Checklist

1. **Health Check:** `curl -i https://quizpulse.example.com/api/v1/health` → expects `200 OK` with `postgres: "up"` (and `redis: "up"` when Redis is provisioned).
2. **Public Catalog:** `GET /api/v1/quizzes` → returns `200 OK` with seeded public quizzes.
3. **Auth & RBAC:** Register or log in via `POST /api/v1/auth/login`, verify `GET /api/v1/auth/me` returns `200`, and verify `/api/v1/admin/users` rejects non-admin tokens with `403`.
4. **Live WebSocket:** Open `/join` in browser, verify Socket.IO handshake succeeds without CORS or 502 errors.
5. **Automated Regression:** Run `npm test` and `python e2e/run_selenium_tests.py` against the deployed/staging URL (`QUIZPULSE_URL=https://...`).
