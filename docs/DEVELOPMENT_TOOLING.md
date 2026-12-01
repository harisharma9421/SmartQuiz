# QuizPulse — Development Tooling & Environment Guide

> **Last Verified:** 2026-12-01  
> **Workspace:** `h:\My projects\System Design`  
> **MCP Config:** `C:\Users\haris\.gemini\config\mcp_config.json`

This document inventories the verified MCP servers, agent skills, system runtimes, and developer tooling available for building **QuizPulse**, along with exact capabilities, input requirements, limitations, and team workflow guidelines.

---

## 1. Environment Summary

### 1.1 Workspace State
- The workspace directory `h:\My projects\System Design` had no source files and was not initialized as a Git repository (`git status` returned `not a git repository`).
- No `package.json`, Prisma schema, Docker setup, or `.planning/` state existed prior to creating this tooling document.

### 1.2 Local Runtimes & Services (Verified)

| Tool / Service | Status | Version / Details | Notes |
| --- | --- | --- | --- |
| **Node.js** | Installed | `v22.14.0` (`C:\Program Files\nodejs\node.exe`) | Meets Vite, React, Express, Prisma, and Playwright requirements |
| **npm / npx** | Installed | `11.5.2` | Primary package manager available |
| **pnpm** | Not Found | — | Use `npm` unless `pnpm` is explicitly installed |
| **Git** | Installed | `2.56.1.windows.2` | Ready for `git init` and branching workflow |
| **GitHub CLI (`gh`)** | Not Found | — | Required for CLI-driven GitHub issues/PRs (see `permissioned-github` skill) |
| **PostgreSQL** | Installed & Running | `psql (PostgreSQL) 18.3`, listening on `localhost:5432` | Verified via `pg_isready -h localhost -p 5432` (`accepting connections`) |
| **Redis** | Not Found / Stopped | Port `6379` not listening | Required for Socket.IO adapter, BullMQ, caching, and live leaderboards |
| **Docker** | Not Found | — | No `docker` CLI or Docker Desktop binary found |
| **Python / uv / uvx** | Installed | Python `3.13.7`, `uv`/`uvx` `0.11.17` | Used by `colab-mcp` |
| **k6** | Not Found | — | Required later for Phase 9 performance/load testing |
| **Playwright Browsers** | Cached | Chromium `v1255`, Headless Shell, FFmpeg, Winldd | Installed under `C:\Users\haris\AppData\Local\ms-playwright` |

> **Sandbox Networking Note:** Antigravity executes terminal commands inside a sandbox by default, which blocks local TCP connections (`localhost:5432`, `localhost:6379`) and network access. Database migrations, server probes, and live integration tests require explicit elevated approval outside the sandbox when interacting with local ports or network services.

---

## 2. Configured MCP Servers

All MCP servers are configured globally in `C:\Users\haris\.gemini\config\mcp_config.json` (and mirrored in `C:\Users\haris\.gemini\antigravity\mcp_config.json`).

| Server | Transport | Auth Method | Status | Tool Count | QuizPulse Priority |
| --- | --- | --- | --- | --- | --- |
| `stitch` | Streamable HTTP (`https://stitch.googleapis.com/mcp`) | `X-Goog-Api-Key` header | Verified Live | 18 | **Essential** (UI/UX design & prototyping) |
| `playwright` | Stdio (`npx -y @playwright/mcp@latest`) | Local (None) | Verified Live | 25 | **Essential** (E2E & visual/DOM QA) |
| `context7` | Streamable HTTP (`https://mcp.context7.com/mcp`) | Bearer token (`Authorization`) | Verified Live | 2 | **Essential** (Up-to-date framework docs) |
| `gsd` | Stdio (`npx -y -p @opengsd/gsd-core gsd-mcp-server`) | Local (None) | Configured | 3 | **High** (Spec-driven phase/state tracking) |
| `huggingface` | Streamable HTTP (`https://huggingface.co/mcp`) | Bearer token (`HarrySharma2809`) | Verified Live | 4 | **Optional** (Not needed for core MVP) |
| `colab-mcp` | Stdio (`uvx git+https://github.com/googlecolab/colab-mcp`) | Browser session | Configured & Cached | 1 (+ dynamic) | **Optional** (Not needed for core MVP) |

### Recommended MCPs Currently Missing
- **GitHub MCP** (or `gh` CLI): Not configured. Needed if the team wants agent-assisted issue/PR management directly against GitHub.
- **PostgreSQL MCP**: Not configured. Useful for read-only schema/query inspection during development, though `psql` 18.3 and Prisma CLI/Studio are available locally.
- **Figma / Vercel MCP**: Optional; Stitch MCP covers UI design generation and Docker/cloud deployment handles hosting.

---

## 3. Detailed MCP Server Reference

### 3.1 Stitch MCP (`stitch`)

* **Purpose:** Google Stitch AI UI design and prototyping platform. Generates design systems, multi-screen layouts, screen edits, variants, HTML/CSS code exports, and PNG screenshots.
* **Authentication:** Pre-configured in `mcp_config.json` using the `X-Goog-Api-Key` header. Verified live via `list_projects` (5 existing projects accessible).
* **Important Rule:** Stitch is strictly a **design-time** MCP integration. Never add Stitch or any MCP SDK as a runtime dependency in QuizPulse's React or Express codebase.

#### Available Tools (18)

| Category | Tool Name | Purpose & Required Inputs |
| --- | --- | --- |
| **Projects** | `list_projects` | List accessible projects (`filter`: `view=owned` or `view=shared`, `pageSize`, `pageToken`). |
| | `get_project` | Fetch project metadata and canvas `screenInstances` (`name`: `projects/{project}`). |
| | `create_project` | Create a new Stitch project container (`title`). |
| | `update_project` | Update `title`, `backgroundTheme`, `visibility` (`PUBLIC`/`PRIVATE`), or `screenInstances` layout/labels (`name`: `projects/{project}`, `updateMask`). |
| | `delete_project` | Permanently delete a project (`name`: `projects/{project}`). **Destructive — confirm before calling.** |
| **Design Systems** | `list_design_systems` | List design systems (`projectId` without `projects/` prefix, or omit for global assets). |
| | `create_design_system` | Create a token theme (`projectId`, `designSystem` with `displayName` and `theme`: `colorMode`, `headlineFont`, `bodyFont`, `roundness`, `customColor`, optional overrides, `spacing`, `typography`, `designMd`). **Must call `update_design_system` immediately afterward** to apply and display it in Stitch UI. |
| | `update_design_system` | Update/bind a design system (`name`: `assets/{asset_id}`, `projectId`, `designSystem`). |
| | `upload_design_md` | Upload a UTF-8 `DESIGN.md` as base64 (`projectId`, `designMdBase64`). **Must call `create_design_system_from_design_md` immediately afterward.** |
| | `create_design_system_from_design_md` | Materialize an uploaded `DESIGN.md` (`projectId`, `selectedScreenInstance`: `{ id, sourceScreen }`, optional `deviceType`). |
| | `apply_design_system` | Apply a design system asset (`assetId`) across chosen `selectedScreenInstances` (`{ id, sourceScreen }` from `get_project`) in `projectId`. |
| **Screens & Assets** | `generate_screen_from_text` | Generate a screen (`projectId`, `prompt`, optional `deviceType`, `modelId`, `designSystem`: `assets/{id}`). Leave `designSystem` blank on first screen or pass an existing asset ID for consistency. |
| | `edit_screens` | Prompt-driven edit of existing screens (`projectId`, `selectedScreenIds` without `screens/`, `prompt`, optional `deviceType`, `modelId`). |
| | `generate_variants` | Generate 1–5 variants (`projectId`, `selectedScreenIds`, `prompt`, `variantOptions`: `{ variantCount, creativeRange: REFINE|EXPLORE|REIMAGINE, aspects }`). |
| | `list_screens` | List all screens in a project (`projectId`). |
| | `get_screen` | Retrieve screen details, `html_code.name`, and `screenshot.name` (`name`: `projects/{project}/screens/{screen}`). |
| | `update_screen` | Update a screen's `htmlCodeBase64` or `screenshotBase64` (`name`: `projects/{project}/screens/{screen}`, `updateMask`). |
| | `download_file` | Download raw HTML or base64 PNG bytes (`name`: `projects/{project}/files/{file}` from `html_code.name` or `screenshot.name`). |

#### Limitations & Best Practices
- **Async Latency / Timeouts:** `generate_screen_from_text`, `edit_screens`, and `generate_variants` can take several minutes. **Do not immediately retry** on a timeout or connection error; poll `get_screen` every 30 seconds (up to 10 times) to retrieve completed output.
- **Identifier Format Gotcha:** `projectId`, `assetId`, and `selectedScreenIds` omit resource prefixes (`projects/`, `assets/`, `screens/`), while `name` fields and `designSystem` in `generate_screen_from_text` require the full path (`projects/{id}`, `assets/{id}`). `apply_design_system` expects the canvas `screenInstance.id` (from `get_project`), not the source screen ID.
- **Asset Retrieval:** Always use `download_file` rather than fetching `download_url` directly (direct URLs require auth and return a JSON wrapper).
- **Supported Device & Model Enums:** `deviceType` accepts `DESKTOP`, `MOBILE`, `TABLET`, `AGNOSTIC`. `modelId` accepts `GEMINI_3_8_FLASH` or `GEMINI_3_5_FLASH_LITE`.
- **Static Output:** Stitch produces static HTML/Tailwind-style markup and screenshots. Antigravity must refactor exported markup into modular React + TypeScript + `shadcn/ui` components, connect React Hook Form + Zod, wire TanStack Query / Zustand / Socket.IO, and enforce accessible states.

---

### 3.2 Playwright MCP (`playwright`)

* **Purpose:** Headless/headed browser automation and verification using accessibility snapshots, DOM inspection, network/console capture, and responsive/media testing.
* **Authentication:** None required (local Chromium binary cached). Verified live via `browser_tabs` and `browser_close`.

#### Available Tools (25)
- **Navigation & Tabs:** `browser_navigate`, `browser_navigate_back`, `browser_tabs`, `browser_close`
- **Inspection & Debugging:** `browser_snapshot` (preferred accessibility tree), `browser_find` (targeted snapshot search), `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`, `browser_network_request`
- **Interactions:** `browser_click`, `browser_type`, `browser_fill_form`, `browser_select_option`, `browser_hover`, `browser_drag`, `browser_drop`, `browser_press_key`, `browser_file_upload`, `browser_handle_dialog`, `browser_wait_for`
- **Viewport & Evaluation:** `browser_resize`, `browser_emulate_media`, `browser_evaluate`, `browser_run_code_unsafe`

#### Limitations & Best Practices
- Use `browser_snapshot` or `browser_find` instead of screenshots when locating UI controls to minimize token usage.
- Use `browser_resize` (mobile `375x812`, tablet `768x1024`, desktop `1440x900`) and `browser_emulate_media` to verify responsive design and theme contrast.
- Use `browser_console_messages` and `browser_network_requests` to catch uncaught React errors, failed REST calls, and WebSocket issues.
- Avoid `browser_run_code_unsafe` unless required (executes arbitrary JS in the MCP server process).
- On Windows, local dev servers launched inside Antigravity's sandbox are not reachable across separate commands or external browsers unless launched with `BypassSandbox: true`.
- Install `@playwright/test` in the repository for reproducible CI/regression E2E suites (`tests/e2e/`).

---

### 3.3 Context7 MCP (`context7`)

* **Purpose:** Fetches current, version-specific documentation and code examples for libraries, frameworks, and tools.
* **Authentication:** API key configured via `Authorization: Bearer ...` header. Verified live via `resolve-library-id` for `prisma`.

#### Available Tools (2)
1. `resolve-library-id` (`libraryName`, `query`): Resolves a package/product name to an exact Context7 ID (e.g., `/prisma/web`, `/llmstxt/prisma_io_llms-full_txt`).
2. `query-docs` (`libraryId`, `query`, optional `language`, `version`): Fetches focused documentation snippets for one specific technical topic.

#### Limitations & Usage Rules
- Always call `resolve-library-id` first unless the exact `/org/project` ID is already known.
- Keep each `query-docs` call scoped to one concrete concept (maximum 3 calls per question).
- Never pass API keys, passwords, or proprietary business logic inside `query`.
- Use proactively before configuring Prisma 6/7 migrations, Socket.IO Redis adapters, BullMQ queues, TanStack Query v5, Zod, Tailwind CSS v4/v3, Vitest, and `shadcn/ui`.

---

### 3.4 GSD Core MCP (`gsd`) & GSD Workflow System

* **Purpose:** Provides programmatic state access and command routing for the GSD (`open-gsd/gsd-core` v1.24.0) spec-driven workflow (`explore -> plan -> execute -> verify -> ship`).
* **Authentication:** None (local stdio process).

#### Available Tools (3)
- `gsd_invoke_command` (`family`, `subcommand`, optional `args`): Routes GSD CLI subcommands.
- `gsd_read_state` (`path`): Reads an absolute file path under `.planning/`.
- `gsd_write_state` (`path`, `content`): Writes an absolute file path under `.planning/`.

#### Limitations
- Requires a `.planning/` directory initialized in the project workspace before state reads/writes apply.
- Antigravity does not expose statusline context-percentage metrics, so GSD's automatic context-monitor hook is inactive.

---

### 3.5 Optional Configured MCPs (`huggingface`, `colab-mcp`)

- **Hugging Face (`huggingface`):** Verified authenticated as `HarrySharma2809` (`hf_whoami`, `hub_repo_search`, `hub_repo_details`, `hf_fs`). Not required for QuizPulse MVP unless adding open-source NLP/quiz-generation datasets or inference later.
- **Colab MCP (`colab-mcp`):** Cached via `uvx` (`open_colab_browser_connection`). Unlocks remote Colab notebook editing if connected to an active Colab session; not needed for QuizPulse application development.

---

## 4. Available Agent Skills & Subagents

### 4.1 Installed GSD Core Skills (72)
Installed in `C:\Users\haris\.gemini\config\skills\` with global context in `C:\Users\haris\.gemini\GEMINI.md`:
- **Project Lifecycle:** `gsd-new-project`, `gsd-onboard`, `gsd-progress`, `gsd-next`, `gsd-pause-work`, `gsd-resume-work`, `gsd-stats`
- **Planning & Design:** `gsd-explore`, `gsd-spec-phase`, `gsd-discuss-phase`, `gsd-ui-phase`, `gsd-plan-phase`, `gsd-mvp-phase`, `gsd-sketch`, `gsd-spike`
- **Execution & Parallelism:** `gsd-execute-phase`, `gsd-quick`, `gsd-quick-batch`, `gsd-workstreams`, `gsd-workspace`
- **Quality & Verification:** `gsd-verify-work`, `gsd-ui-review`, `gsd-code-review`, `gsd-secure-phase`, `gsd-add-tests`, `gsd-validate-phase`, `gsd-audit-fix`, `gsd-audit-uat`, `gsd-debug`
- **Release & Docs:** `gsd-docs-update`, `gsd-pr-branch`, `gsd-ship`, `gsd-complete-milestone`, `gsd-milestone-summary`

### 4.2 Built-in Antigravity Skills (16)
Installed in `C:\Users\haris\.gemini\antigravity\builtin\skills\`:
- `agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `ui-plugin-navigation`.

### 4.3 Specialized Subagents
Key subagents available for QuizPulse delegation include `research`, `browser`, `gsd-planner`, `gsd-plan-checker`, `gsd-executor`, `gsd-ui-researcher`, `gsd-ui-checker`, `gsd-ui-auditor`, `gsd-behavior-verifier`, `gsd-dom-verifier`, `gsd-code-reviewer`, `gsd-security-auditor`, and `gsd-verifier`.

---

## 5. Team MCP Workflow Guidelines

1. **Before Coding Any Library Integration:** Query `context7` (`resolve-library-id` -> `query-docs`) for exact current APIs (Prisma, Socket.IO, BullMQ, Express, Zod, React Router, TanStack Query, shadcn/ui).
2. **Before Coding Any UI Route:** Create/update the Stitch project & design system first (`create_project`, `create_design_system` + `update_design_system`), generate screens (`generate_screen_from_text`), iterate (`edit_screens` / `generate_variants`), download HTML & PNG (`download_file`), review states, and only then implement clean React + Tailwind + `shadcn/ui` components.
3. **Never Leak Secrets or Mix Dev Tools into Prod:** Keep API keys (`stitch`, `context7`, `huggingface`) strictly in `~/.gemini/config/mcp_config.json` and runtime secrets in untracked `.env` files. Never install MCP servers into QuizPulse `package.json`.
4. **Verification Gate:** Every UI feature must pass Vitest unit/component tests, Supertest API/Socket integration tests, and live browser verification via Playwright before marking tasks `COMPLETED` in `docs/PROJECT_PROGRESS.md`.
