# QuizPulse — Known Issues & Environment Blockers

> **Last Updated:** 2026-12-01  
> **Scope:** Discovered during Phase 0 Environment Audit (`h:\My projects\System Design`).

---

## Active Environment Blockers

| ID | Issue / Blocker | Severity | Impacted Phases | Status | Recommended Resolution |
| --- | --- | --- | --- | --- | --- |
| `BLK-001` | **Redis is not installed or running** (`redis-server`/`redis-cli` not found; TCP port `6379` closed) | **High** | Phase 3, 6, 7, 8, 9 | Open | Install Docker Desktop and run a Redis 7 container, or install Memurai / WSL2 Redis locally. |
| `BLK-002` | **Docker is not installed** (`docker` CLI and Docker Desktop absent) | **Medium** | Phase 3 (convenience), Phase 10 | Open | Install Docker Desktop for Windows to support local Redis/Postgres containers and Phase 10 production containerization. |
| `BLK-003` | **GitHub CLI (`gh`) & GitHub MCP missing; repo not initialized** | **Medium** | Team Collaboration / CI | Open | Run `git init`, create a GitHub repository, and install `gh` CLI (plus optionally GitHub MCP) for issue/PR workflows. |
| `BLK-004` | **PostgreSQL 18.3 credentials & `quizpulse` DB not yet provisioned** (`localhost:5432` is running and accepting connections) | **Medium** | Phase 3+ | Open | Confirm local PostgreSQL superuser/dev role credentials and create the `quizpulse` database via `psql` or Prisma. |
| `BLK-005` | **`k6` load testing CLI not installed** | **Low** | Phase 9 | Open | Install `k6` prior to Phase 9 multiplayer/API performance benchmarking. |
| `BLK-006` | **`PostgreSQL MCP` and `Figma MCP` not configured** | **Low** | Optional | Open | `psql` 18.3 + Prisma CLI cover DB tasks; Stitch MCP covers UI design. Add PostgreSQL MCP only if direct agent SQL inspection is desired later. |

---

## Platform & Tooling Constraints Observed

- **Antigravity Windows Sandbox Restriction:** Commands running inside the default sandbox cannot connect to `localhost:5432` (PostgreSQL) or `localhost:6379` (Redis) and cannot reach external npm/git endpoints. Live DB migrations, seed scripts, and local server probes must be executed outside the sandbox with explicit approval (`BypassSandbox: true`).
- **Stitch MCP Async Generation:** `generate_screen_from_text`, `edit_screens`, and `generate_variants` may take multiple minutes and time out over HTTP; poll `get_screen` rather than blindly re-issuing generation calls.
