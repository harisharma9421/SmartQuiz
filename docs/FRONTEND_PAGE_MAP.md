# QuizPulse — Frontend Page Map (30 Screens)

> **Phase:** Phase 2 — UI/UX Design (`QP-005`)  
> **Routing Library:** React Router (`apps/web/src/app/router.tsx`)

---

## 1. Complete Route & Screen Inventory

| # | Screen ID | Route | Role Access | Primary Purpose & States |
| --- | --- | --- | --- | --- |
| 1 | `PUB-01` | `/` | Public | Marketing landing page, hero, live PIN quick-join bar, featured quizzes, value props |
| 2 | `PUB-02` | `/explore` | Public | Public quiz catalog with search, category filter, difficulty, sort, pagination, empty/loading states |
| 3 | `PUB-03` | `/quizzes/:id` | Public | Quiz detail overview: description, creator, tags, question count, passing score, "Start Quiz" / "Host Live" |
| 4 | `PUB-04` | `/join` | Public | 6-digit PIN entry & nickname join flow for live multiplayer rooms |
| 5 | `PUB-05` | `/leaderboards` | Public | Global & Weekly leaderboards with current user rank highlight |
| 6 | `AUTH-01` | `/login` | Guest | Email/username + password sign-in, validation, remember session, link to reset |
| 7 | `AUTH-02` | `/register` | Guest | Multi-role signup (`Student` or `Instructor`), live password strength meter |
| 8 | `AUTH-03` | `/forgot-password` | Guest | Password reset request screen with confirmation feedback |
| 9 | `AUTH-04` | `/reset-password` | Guest | Token-verified new password form |
| 10 | `STU-01` | `/dashboard` | `STUDENT` | Student home: XP level card, daily streak, active/recent attempts, recommended quizzes |
| 11 | `STU-02` | `/attempts` | `STUDENT` | Attempt history table (In Progress resume vs Submitted review, scores, XP earned) |
| 12 | `STU-03` | `/play/:attemptId` | `STUDENT` | Distraction-free self-paced quiz player, server-synced timer, question navigator, submit modal |
| 13 | `STU-04` | `/attempts/:attemptId/review` | `STUDENT` / Owner | Post-submit score summary, XP breakdown, per-question correctness & explanations |
| 14 | `STU-05` | `/achievements` | Auth | Badge gallery (unlocked with dates vs locked with criteria progress) & XP transaction ledger |
| 15 | `STU-06` | `/analytics` | `STUDENT` | Accuracy trend chart, category mastery bars, weak-area quiz recommendations |
| 16 | `LIVE-01` | `/live/:pin/lobby` | Public / Auth | Waiting lobby showing room PIN, participant chips, host Start button / player ready state |
| 17 | `LIVE-02` | `/live/:pin/play` | Player | Synchronized live question arena, countdown bar, 4-color shape answer tiles, lock confirmation |
| 18 | `LIVE-03` | `/live/:pin/host` | `INSTRUCTOR` / `ADMIN` | Host projector/control view: live response counter, reveal answer breakdown, Next/End controls |
| 19 | `LIVE-04` | `/live/:pin/podium` | Public / Auth | End-of-game animated top-3 podium, full player ranks, XP summary |
| 20 | `INS-01` | `/instructor` | `INSTRUCTOR` / `ADMIN` | Instructor overview: published quizzes, total attempts, avg pass rate, recent live sessions |
| 21 | `INS-02` | `/instructor/quizzes` | `INSTRUCTOR` / `ADMIN` | Manage quizzes (`Draft`, `Published`, `Archived`), quick actions (Edit, Host Live, Analytics, Archive) |
| 22 | `INS-03` | `/instructor/quizzes/new` | `INSTRUCTOR` / `ADMIN` | Quiz metadata & settings wizard (time limits, shuffle, passing score, tags) |
| 23 | `INS-04` | `/instructor/quizzes/:id/edit` | `INSTRUCTOR` / `ADMIN` | Split-pane Question Builder: drag/button reorder, `MCQ`/`TF`/`MULTI_SELECT` editor, Bank import drawer |
| 24 | `INS-05` | `/instructor/question-bank` | `INSTRUCTOR` / `ADMIN` | Searchable reusable question bank, filter by category/difficulty/type, create/edit bank items |
| 25 | `INS-06` | `/instructor/quizzes/:id/analytics` | `INSTRUCTOR` / `ADMIN` | Score distribution, completion rate, per-question miss rate diagnostics |
| 26 | `USR-01` | `/profile` | Auth | Account profile editor, preferences (dark mode, sound FX), password change |
| 27 | `USR-02` | `/notifications` | Auth | Full notification center with unread filter and mark-all-read |
| 28 | `ADM-01` | `/admin` | `ADMIN` | Platform KPI overview (DAU/WAU, quiz completions, live rooms, open report count) |
| 29 | `ADM-02` | `/admin/users` | `ADMIN` | User directory, role assignment, suspend/activate with mandatory audit reason modal |
| 30 | `ADM-03` | `/admin/moderation` | `ADMIN` | Tabs for Content Reports queue, Quiz moderation, Categories CRUD, and Audit Log viewer |

---

## 2. State Matrix Requirement (All Screens)
Every dynamic screen implements four deterministic UI states:
1. **Loading:** Structural `Skeleton` matching card/table geometry (no blank flashes).
2. **Empty:** Domain illustration/icon, plain-language explanation, and primary recovery CTA (e.g., "Browse Public Quizzes" or "Create First Question").
3. **Error:** Non-destructive inline alert banner with human-readable message and "Retry" trigger.
4. **Populated:** Responsive mobile (`375px`), tablet (`768px`), and desktop (`1440px`) layouts.
