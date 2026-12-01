# QuizPulse — UI/UX Design System & Implemented Frontend Map

> **Version:** 1.0.0  
> **Visual Direction:** *Electric Scholar* — high-clarity academic SaaS meets real-time live quiz arena precision.  
> **Stitch Design System Reference:** Light Mode `assets/15772474855640218214` & Dark Mode `assets/11321731013785918167` inside Stitch project `18142431311778407337` (implemented via CSS custom properties in `client/src/index.css` and `client/tailwind.config.ts`).

---

## 1. Dual-Theme Design Tokens (`client/src/index.css` & `client/tailwind.config.ts`)

| Token | Role | Light Mode (`:root`) | Dark Mode (`.dark`) |
| --- | --- | --- | --- |
| `primary` / `primary-container` | Brand CTAs, active tabs, selected states | `#4648d4` / `#6063ee` | `#6366f1` / `#4338ca` |
| `secondary` / `secondary-container` | Live multiplayer & timer accents | `#00687a` / `#57dffe` | `#22d3ee` / `#0e7490` |
| `tertiary` / `tertiary-fixed` | XP badges, streaks, podium highlights | `#825100` / `#ffddb8` | `#f59e0b` / `#78350f` |
| `error` / `error-container` | Validation errors, critical timer, moderation | `#ba1a1a` / `#ffdad6` | `#f87171` / `#7f1d1d` |
| `surface` / `surface-container-lowest` | Page canvas & card containers | `#f8f9ff` / `#ffffff` | `#0f172a` / `#151f32` |
| `surface-container-low` / `surface-container` | Subtle wells, inputs, metric strips | `#eff4ff` / `#e6eeff` | `#0b1120` / `#1e293b` |
| `on-surface` / `on-surface-variant` | Primary ink & secondary copy | `#0d1c2e` / `#464554` | `#f8fafc` / `#94a3b8` |

### Typography
- **Display / Headings (`Space Grotesk`)**
- **Body / UI (`DM Sans`)**
- **Timers / PINs / XP (`IBM Plex Mono`, tabular-nums)**

---

## 2. Implemented React Pages (`client/src/pages/`)

Pages are organized into 7 domain folders (`public/`, `auth/`, `live/`, `student/`, `account/`, `instructor/`, `admin/`):

| Route | Component (`client/src/pages/...`) | Access | Purpose |
| --- | --- | --- | --- |
| `/` | `public/LandingPage.tsx` | Public | Hero, 6-box segmented PIN quick-join, live arenas ticker, category-filtered quiz grid |
| `/explore` | `public/ExplorePage.tsx` | Public | Searchable, filterable quiz catalog |
| `/quizzes/:id` | `public/QuizDetailPage.tsx` | Public | Quiz metadata, start self-paced drill, host live room, content reporting |
| `/leaderboards` | `public/LeaderboardsPage.tsx` | Public | Global & weekly XP rankings |
| `/join` | `live/JoinRoomPage.tsx` | Public | 6-digit PIN lookup + nickname entry |
| `/live/:pin` | `live/LiveArenaPage.tsx` | Public / Auth | Socket.IO live lobby, host control deck, geometric tile arena, leaderboard, podium |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | `auth/LoginPage.tsx`, `auth/RegisterPage.tsx`, `auth/ForgotPasswordPage.tsx`, `auth/ResetPasswordPage.tsx` | Guest | Auth & password recovery |
| `/dashboard` | `student/StudentDashboardPage.tsx` | Auth | XP progress, streak card, 30-day accuracy ring, active attempt resume/discard, recommended quizzes |
| `/attempts` | `student/AttemptsHistoryPage.tsx` | Auth | Attempt history & resume/review actions |
| `/play/:attemptId` | `student/SelfPacedPlayerPage.tsx` | Auth | Distraction-free exam arena, server-synced timer, 2x2 options, question matrix, submit modal |
| `/attempts/:attemptId/review` | `student/AttemptReviewPage.tsx` | Auth | Score summary, XP earned, per-question correctness & explanations |
| `/achievements` | `student/AchievementsPage.tsx` | Auth | Badge showcase & XP transaction ledger |
| `/analytics` | `student/StudentAnalyticsPage.tsx` | Auth | 90-day category mastery breakdown |
| `/profile`, `/notifications` | `account/ProfilePage.tsx`, `account/NotificationsPage.tsx` | Auth | Profile/password settings & notification inbox |
| `/instructor`, `/instructor/quizzes`, `/instructor/quizzes/:id/edit`, `/instructor/quizzes/:id/analytics`, `/instructor/question-bank` | `instructor/InstructorDashboardPage.tsx`, `instructor/InstructorQuizzesPage.tsx`, `instructor/QuizBuilderPage.tsx`, `instructor/QuizAnalyticsPage.tsx`, `instructor/QuestionBankPage.tsx` | `INSTRUCTOR`, `ADMIN` | Quiz management, split-pane question builder, reusable bank, diagnostics |
| `/admin`, `/admin/users` | `admin/AdminConsolePage.tsx` | `ADMIN` | Platform KPIs, moderation queue, audit log timeline, users/roles, quiz moderation, categories |
