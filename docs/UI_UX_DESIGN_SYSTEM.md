# QuizPulse — UI/UX Design System

> **Version:** 1.0.0  
> **Phase:** Phase 2 — UI/UX Design (`QP-005`)  
> **Visual Direction:** *Electric Scholar* — high-clarity academic SaaS meets energetic real-time game show precision.

---

## 1. Design Tokens

### 1.1 Color Palette
| Token | Role | Light Mode | Dark / Focus Mode |
| --- | --- | --- | --- |
| `--color-primary` | Brand actions, primary CTAs, active tabs | `#6366F1` (Indigo 500) | `#818CF8` |
| `--color-primary-hover` | Primary button hover | `#4F46E5` (Indigo 600) | `#6366F1` |
| `--color-secondary` | Live multiplayer & timer accents | `#06B6D4` (Cyan 500) | `#22D3EE` |
| `--color-accent-xp` | XP bars, streaks, gold podium | `#F59E0B` (Amber 500) | `#FBBF24` |
| `--color-success` | Correct answers, published status | `#10B981` (Emerald 500) | `#34D399` |
| `--color-danger` | Wrong answers, timer critical, destructive | `#EF4444` (Red 500) | `#F87171` |
| `--color-bg` | Page canvas | `#F8FAFC` (Slate 50) | `#0B1120` |
| `--color-surface` | Cards, quiz player container | `#FFFFFF` | `#111827` |
| `--color-surface-muted` | Subtle container backgrounds | `#F1F5F9` (Slate 100) | `#1E293B` |
| `--color-border` | Card hairlines & dividers | `#E2E8F0` (Slate 200) | `#334155` |
| `--color-text` | Primary copy & headings | `#0F172A` (Slate 900) | `#F8FAFC` |
| `--color-text-muted` | Metadata, helper text | `#475569` (Slate 600) | `#94A3B8` |

### 1.2 Live Multiplayer Answer Tile Colors (High-Contrast Accessible)
| Option Slot | Shape Symbol | Fill Tint | Border / Badge |
| --- | --- | --- | --- |
| **Option A** | Triangle | `#EEF2FF` | `#4F46E5` |
| **Option B** | Diamond | `#ECFEFF` | `#0891B2` |
| **Option C** | Circle | `#FFFBEB` | `#D97706` |
| **Option D** | Square | `#ECFDF5` | `#059669` |

### 1.3 Typography Scale
- **Display / Headings (`Plus Jakarta Sans`):**
  - `display-lg`: `36px / 44px` (`700`, `-0.025em`) — Landing hero, Live PIN display
  - `headline-lg`: `28px / 36px` (`700`, `-0.02em`) — Page headers
  - `headline-md`: `20px / 28px` (`600`, `-0.015em`) — Section & card headers
  - `headline-sm`: `16px / 24px` (`600`, `-0.01em`) — Question prompt subheaders
- **Body & UI (`Inter`):**
  - `body-lg`: `16px / 24px` (`400`) — Quiz prompts & option text
  - `body-md`: `14px / 20px` (`400`) — Standard SaaS controls, forms, tables
  - `body-sm`: `12px / 16px` (`500`) — Helper metadata, badges, timestamps
- **Monospace (`JetBrains Mono`):**
  - Used exclusively for **6-digit room PINs**, **countdown timers**, **XP deltas**, and **API/Audit IDs** (`tabular-nums`).

### 1.4 Shape, Spacing & Elevation
- **Spacing Scale:** `4px` base grid (`4`, `8`, `12`, `16`, `24`, `32`, `48`, `64`).
- **Border Radius:**
  - Inputs / small buttons / badges: `8px` (`rounded-lg`)
  - Cards / question containers / modals: `12px` (`rounded-xl`)
  - Answer tiles / pills / avatars: `16px` / `9999px`
- **Elevation:** Crisp `1px solid var(--color-border)` borders paired with subtle `0 1px 2px rgba(15, 23, 42, 0.04)` cards; interactive quiz tiles elevate on hover with `0 8px 20px -4px rgba(99, 102, 241, 0.14)`.

---

## 2. Responsive Breakpoints & Layout Shells

| Breakpoint | Width | Navigation Shell | Grid Columns |
| --- | --- | --- | --- |
| **Mobile** | `375px` (`< 768px`) | Top compact bar + bottom sticky tab bar (Student/Instructor) | `1` col (stacked answer tiles) |
| **Tablet** | `768px` (`768px–1279px`) | Collapsible icon rail + top header | `2` cols (`2x2` answer tiles) |
| **Desktop** | `1440px` (`>= 1280px`) | `240px` left sidebar + `64px` top bar (`max-w-7xl` content) | `3–4` cols cards / `2x2` tiles |

### Distraction-Free Quiz Player Rule
When taking a **Self-Paced Quiz** or **Live Multiplayer Game**, the global sidebar collapses completely to maximize cognitive focus:
- **Top HUD:** Quiz title, question progress (`4 / 15`), server-synced timer pill, and exit confirmation trigger.
- **Center Stage:** Question prompt + optional media + large accessible option tiles (keyboard shortcuts `1`–`4` supported).
- **Bottom Action Bar (Self-Paced):** Question navigator drawer + Previous / Flag / Next / Submit triggers.

---

## 3. Core Component Inventory (`apps/web/src/components/ui` & domain)
1. **Primitives (`shadcn/ui`):** `Button`, `Input`, `Label`, `Textarea`, `Select`, `Card`, `Badge`, `Dialog`, `DropdownMenu`, `Tabs`, `Table`, `Skeleton`, `Toast`, `Tooltip`, `Progress`, `Avatar`, `Switch`, `Checkbox`, `RadioGroup`, `Alert`.
2. **Domain Components:**
   - `AppShell` (Role-aware sidebar + top bar + Notification bell + XP/Level pill)
   - `QuizCard` (Category pill, difficulty badge, question count, time limit, CTA)
   - `CountdownTimer` (Server-deadline synced `tabular-nums`, amber `< 25%`, pulsing red `< 10%`)
   - `QuestionRenderer` (Handles `MCQ`, `TRUE_FALSE`, `MULTI_SELECT` uniformly without leaking keys)
   - `PinJoinWidget` (6-digit segmented numeric PIN input + nickname modal)
   - `LivePodium` (Animated 1st/2nd/3rd podium + full leaderboard table)
   - `XpProgressBar` (Current level, XP to next level, streak flame pill)
   - `StateBoundary` (`LoadingSkeleton`, `EmptyState` with CTA, `ErrorState` with retry)

---

## 4. Stitch Design Artifacts (`QP-005` / `QP-006`)

- **Stitch Project ID:** `18142431311778407337` (`projects/18142431311778407337`)
- **Stitch Design System Asset:** `assets/15772474855640218214` (*QuizPulse Electric Scholar Design System*)

| Screen ID | Title | Device | Stitch Screen ID | Exported HTML Reference |
| --- | --- | --- | --- | --- |
| `PUB-01` | Landing & Live PIN Join | `DESKTOP` | `07cde6224586481183e401c1b7892086` | `docs/design/stitch/PUB-01_landing.html` |
| `STU-01` | Student Dashboard | `DESKTOP` | `a6ce499ab37548a7abfb6837945e70f3` | `docs/design/stitch/STU-01_student_dashboard.html` |
| `STU-03` | Self-Paced Quiz Player | `DESKTOP` | `b8a0eeb02fb14b009e19b88da1cd8876` | `docs/design/stitch/STU-03_self_paced_player.html` |
| `LIVE-02` | Live Arena Match | `MOBILE` | `ba8e0e00f0ba40aeadebc3ef2013eb4b` | `docs/design/stitch/LIVE-02_mobile_arena.html` |
| `INS-04` | Instructor Split-Pane Quiz Editor | `DESKTOP` | `b57ec4598512464ea0f941b6ce566570` | `docs/design/stitch/INS-04_quiz_builder.html` |
| `ADM-01` | Admin Moderation & Analytics | `DESKTOP` | `950a0469738a49cc8025b3b95647af71` | `docs/design/stitch/ADM-01_admin_moderation.html` |

