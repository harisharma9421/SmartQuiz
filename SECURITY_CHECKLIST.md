# QuizPulse — Production Security Checklist (`SECURITY_CHECKLIST.md`)

- [x] **Secrets Management:** `.env` and `.env.*` excluded in `.gitignore` and `.dockerignore`; `.env.example` provides safe placeholders only.
- [x] **JWT & Refresh Token Rotation:** Short-lived JWT access tokens + HTTP-only `qp_refresh` cookies with family-based reuse revocation.
- [x] **Cookie Security:** Set `COOKIE_SECURE=true` and `NODE_ENV=production` over HTTPS.
- [x] **Password Hashing:** `argon2id` for all user, instructor, and Super Admin passwords.
- [x] **Instructor Approval & RBAC:** New instructors register as `PENDING`; `createAuthenticateMiddleware` and `createOptionalAuthenticateMiddleware` validate role + live account status on every request; `SUPER_ADMIN` cannot be registered publicly.
- [x] **Rate Limiting:** Auth endpoints limited (`40 / 15m`), with stricter `5 / 15m` rate limiting on `/api/v1/auth/forgot-password`.
- [x] **Security Headers:** `helmet` enabled, `x-powered-by` disabled, strict CORS origin from `CORS_ORIGIN`.
- [x] **Container Hardening:** Non-root users (`node` in backend, `nginx-unprivileged` in frontend), multi-stage builds, production-only dependencies, and internal Docker network isolation for `postgres` and `redis`.
- [x] **Automated Security CI:** `npm audit --audit-level=high` and `gitleaks` secret scanning configured in `.github/workflows/security.yml`.
