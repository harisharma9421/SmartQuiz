# QuizPulse — UI/UX Design System & Implemented Frontend Map

> **Version:** 1.0.0  
> **Visual Direction:** *Electric Scholar* — high-clarity academic SaaS meets real-time live quiz arena precision.  
> **Stitch Design System Reference:** `projects/18142431311778407337` / `assets/15772474855640218214` (design-time reference; implemented cleanly in React + Tailwind inside `client/`).

---

## 1. Design Tokens (`client/tailwind.config.ts`)

| Token | Role | Value |
| --- | --- | --- |
| `primary` / `primary-container` | Brand CTAs, active tabs, selected states | `#4648d4` / `#6063ee` |
| `secondary` / `secondary-container` | Live multiplayer & timer accents | `#00687a` / `#57dffe` |
| `tertiary` / `tertiary-fixed` | XP badges, streaks, podium highlights | `#825100` / `#ffddb8` |
| `error` / `error-container` | Validation errors, critical timer, moderation | `#ba1a1a` / `#ffdad6` |
| `surface` / `surface-container-lowest` | Page canvas & card containers | `#f8f9ff` / `#ffffff` |
| `surface-container-low` / `surface-container` | Subtle wells, inputs, metric strips | `#eff4ff` / `#e6eeff` |
| `on-surface` / `on-surface-variant` | Primary ink & secondary copy | `#0d1c2e` / `#464554` |

### Typography
- **Display / Headings (`Plus Jakarta Sans`)**
- **Body / UI (`Inter`)**
- **Timers / PINs / XP (`JetBrains Mono`)**

---

## 2. Implemented React Pages (`client/src/pages/`)

| Route | Component | Access | Purpose |
| --- | --- | --- | --- |
| `/` | `LandingPage.tsx` | Public | Hero, 6-box segmented PIN quick-join, live arenas ticker, category-filtered quiz grid |
| `/explore` | `ExplorePage.tsx` | Public | Searchable, filterable quiz catalog |
| `/quizzes/:id` | `QuizDetailPage.tsx` | Public | Quiz metadata, start self-paced drill, host live room, content reporting |
| `/join` | `JoinRoomPage.tsx` | Public | 6-digit PIN lookup + nickname entry |
| `/live/:pin` | `LiveArenaPage.tsx` | Public / Auth | Socket.IO live lobby, host control deck, geometric tile arena, leaderboard, podium |
| `/leaderboards` | `LeaderboardsPage.tsx` | Public | Global & weekly XP rankings |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | `LoginPage.tsx`, `RegisterPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx` | Guest | Auth & password recovery |
| `/dashboard` | `StudentDashboardPage.tsx` | Auth | XP progress, streak card, 30-day accuracy ring, active attempt resume/discard, recommended quizzes |
| `/attempts` | `AttemptsHistoryPage.tsx` | Auth | Attempt history & resume/review actions |
| `/play/:attemptId` | `SelfPacedPlayerPage.tsx` | Auth | Distraction-free exam arena, server-synced timer, 2x2 options, question matrix, submit modal |
| `/attempts/:attemptId/review` | `AttemptReviewPage.tsx` | Auth | Score summary, XP earned, per-question correctness & explanations |
| `/achievements` | `AchievementsPage.tsx` | Auth | Badge showcase & XP transaction ledger |
| `/analytics` | `StudentAnalyticsPage.tsx` | Auth | 90-day category mastery breakdown |
| `/profile`, `/notifications` | `ProfilePage.tsx`, `NotificationsPage.tsx` | Auth | Profile/password settings & notification inbox |
| `/instructor`, `/instructor/quizzes`, `/instructor/quizzes/:id/edit`, `/instructor/quizzes/:id/analytics`, `/instructor/question-bank` | `InstructorDashboardPage.tsx`, `InstructorQuizzesPage.tsx`, `QuizBuilderPage.tsx`, `QuizAnalyticsPage.tsx`, `QuestionBankPage.tsx` | `INSTRUCTOR`, `ADMIN` | Quiz management, split-pane question builder, reusable bank, diagnostics |
| `/admin`, `/admin/users` | `AdminConsolePage.tsx` | `ADMIN` | Platform KPIs, moderation queue, audit log timeline, users/roles, quiz moderation, categories |
