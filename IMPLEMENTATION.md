# StudyOS Implementation Tracker

## Milestones

- [x] **Milestone 1 — Foundation**: TypeScript monorepo (`packages/shared`, `packages/domain`, `packages/db`, `apps/api`, `apps/web`), PostgreSQL 17 + Prisma migrations, local SMTP mail catcher (`scripts/local-mail.mjs`), Better Auth (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, session management, owner-controlled registration), onboarding (`/onboarding`), pre-paint `light | dark | system` theme system, shared `AppShell` with `Ctrl+K` command palette and notifications, runtime assets & licenses, deterministic Dec-17 fixture seeder.
- [x] **Milestone 2 — Daily use**: Dashboard (`/dashboard`) with time-aware greeting, next-session hero, weekly goal bars, today's plan, due decks, 53-column Monday-first activity heatmap with day inspection, and deterministic time-budget planner modal; Tasks (`/tasks`) with inbox/today/upcoming/overdue/completed/list/board views, inline add, subtasks, dependency cycle detection, blocked-completion guard, audited manual time corrections, bulk ops & undo delete; Calendar (`/calendar`) with Day/Week/Month/Agenda views, rotating shifts, shift-change impact preview & undo, occurrence edit/duplicate/missed proposals; Focus mode (`/focus`) with 144px tabular timer, 91-tick ruler, active-segment time accounting, cross-tab `BroadcastChannel` sync, procedural Web Audio forest sounds, lab checklist, autosaved notes, and idempotent finish transaction.
- [x] **Milestone 3 — Curriculum**: Roadmap (`/roadmap`) editor with multiple paths, required vs. optional tracking, JSON export/import, full original DevOps starter curriculum (`packages/db/src/starter-curriculum.ts` incl. complete Linux permissions module), separate watched/practical/assessment competency evidence, inline self-check quizzes; Courses & Resources (`/courses`) with manual URL entry, on-demand YouTube embed, timestamped notes, optional YouTube metadata lookup with fallback; Knowledge Base (`/notes`) powered by TipTap rich text (headings, lists, tables, code blocks), `[[wikilinks]]` backlinks, private ownership-checked uploads, version history & restore, optimistic conflict detection, offline owner-scoped drafts, Markdown & printable PDF export; Practical Labs (`/labs`) with 7 DevOps templates, multi-attempt history, searchable troubleshooting log, and secret-redacted portfolio Markdown export.
- [x] **Milestone 4 — Retention**: Spaced Revision (`/review`) with transparent `1, 3, 7, 14, 30` day intervals, 5 ratings (`Forgot`, `Difficult`, `Partial`, `Easy`, `Mastered`), in-session retry on Forgot, snooze, weak-topic filter, and undo; Interview Prep (`/interviews`) with local question bank, difficult-question bookmarks, timed mock interviews, and evidence-backed readiness breakdown; Analytics (`/analytics`) driven strictly from persisted intervals & completions with equal prior-window comparison, midnight-split timezone support, daily bar chart, activity donut, subject breakdown table, weekly report, CSV/PDF export, pace-based forecast, and per-event deduplicated XP/achievement ledger; Projects (`/projects`) with Homelab/App Release/Open-Source templates, milestones, deliverables, and manual issue/PR links.
- [x] **Milestone 5 — Integration**: Durable PostgreSQL job worker (`apps/api/src/worker.ts`) with atomic locks, retries, backoff, deduplication, quiet hours, in-app reminders & optional VAPID Web Push; installable PWA (`manifest.webmanifest`, `sw.js`) with owner-scoped offline drafts cleared on sign-out; complete Settings (`/settings`) with theme, timezone, study targets, owner registration toggle, active session revocation, job status, full workspace JSON export, account deletion confirmation, and optional off-by-default OpenAI/Gemini AI preview & redaction interface.
- [x] **Milestone 6 — Release**: All 12 desktop visual baselines captured at `1440 × 960` DPR 2 and verified via `studyos-reference/tools/compare.cjs` (12/12 passing, `0.031%`–`0.201%` diff); responsive viewport QA (`320`–`1920px`); unit, API integration/security, and Playwright E2E suites passing; isolated PostgreSQL clean migration & restore rehearsal passing; full production monorepo build + Ubuntu Docker Compose / Nginx / backup & restore runbook (`Dockerfile`, `docker-compose.yml`, `deploy/nginx.conf`, `deploy/backup-postgres.sh`, `deploy/restore-rehearsal.sh`, `DEPLOYMENT.md`).

---

## Visual Comparison Evidence (`studyos-reference/tools/compare.cjs`)

Captured at `1440 × 960` CSS pixels, `deviceScaleFactor: 2` (`2880 × 1920` PNG) under `artifacts/actual/` with diffs in `artifacts/diff/` and machine summary in `artifacts/diff/summary.json`. Every screen is well below the `0.50%` threshold (exit code `0`):

| Reference Screen | Diff Pixels | Diff % | Status |
|---|---:|---:|---|
| `01-Dashboard-Light.png` | 8,967 | 0.16216% | PASS |
| `01-Dashboard-Dark.png` | 9,201 | 0.16640% | PASS |
| `02-Calendar-Light.png` | 7,769 | 0.14050% | PASS |
| `02-Calendar-Dark.png` | 8,562 | 0.15484% | PASS |
| `03-Roadmap-Light.png` | 11,110 | 0.20092% | PASS |
| `03-Roadmap-Dark.png` | 8,381 | 0.15157% | PASS |
| `04-Focus-Mode-Light.png` | 7,471 | 0.13511% | PASS |
| `04-Focus-Mode-Dark.png` | 7,608 | 0.13759% | PASS |
| `05-Analytics-Light.png` | 8,341 | 0.15084% | PASS |
| `05-Analytics-Dark.png` | 7,896 | 0.14280% | PASS |
| `06-Login-Light.png` | 1,931 | 0.03492% | PASS |
| `06-Login-Dark.png` | 1,726 | 0.03121% | PASS |

---

## Automated Verification Results

| Suite | Command | Result | Coverage Highlights |
|---|---|---|---|
| Domain unit tests | `npm run test:unit` | **8 / 8 passed** | 30m/45m/20m planner acceptance scenario, cross-midnight night shift + pinned exam preservation, active-interval deduplication, Asia/Kolkata & America/New_York DST midnight split, 1/3/7/14/30d spaced repetition & Forgot retry, streaks, dependency cycles, forecasts, XP achievements |
| API integration & isolation | `npm run test:integration` | **6 / 6 passed** | Brand-new account zero fabricated history & zero-AI operation; User A vs User B strict cross-user isolation across notes, tasks, search, exports; 45m lab 18m→pause→resume→27m idempotent finish (no double-counting); watched-video-alone competency guard; shift preview/apply/undo; Dec-17 fixture exact reconciliation (`2/4` tasks, `5h/11h`, `6-day` streak, `2,040m`) |
| Playwright E2E browser | `npm run test:e2e` | **3 / 3 passed** | Invalid login rejection; full 12-step new-user journey (register → onboarding → zero history → theme persistence → `Ctrl+K` → schedule 45m lab → dashboard → Focus pause/reload/resume → finish with evidence & review → sign out → password reset email verified via local mail catcher); responsive overflow check at 320, 390, 768, 1024, 1366×768, 1440, 1920px |
| Visual baseline check | `npm run visual:check` | **12 / 12 passed** | All 6 desktop screens × Light & Dark via real routes, real Better Auth session, and seeded PostgreSQL fixture |
| Clean migration & restore rehearsal | `node scripts/rehearse-restore.mjs` | **PASSED** | Fresh DB creation (`studyos_restore_verify`), `prisma migrate deploy`, logical snapshot export/restore, exact row-count verification (`users: 4, roadmaps: 1, subjects: 10, topics: 120, tasks: 7, occurrences: 19, activityEvents: 276`), clean teardown |

---

## Known Limitations / Optional External Credentials

- **Google OAuth**: Wired end-to-end via Better Auth; requires `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` for live OAuth callbacks. Hidden automatically when unconfigured (`STUDYOS_SHOW_ALL_LOGIN_PROVIDERS=false`).
- **Live SMTP / Web Push / OpenAI / Gemini / YouTube / GitHub**: All optional and disabled by default. Local development uses `scripts/local-mail.mjs` (`127.0.0.1:1025` / HTTP `1080`) for password reset & email verification without external credentials.
- **Docker build execution**: `Dockerfile`, `docker-compose.yml`, `deploy/nginx.conf`, and `deploy/*.sh` are complete and verified against the local production build; live container startup was not executed on this host because Docker daemon privileges are outside this local non-root environment.

---

## Next Runnable Commands

```bash
# Local development (run PostgreSQL + mail catcher + app)
npm run dev:pg
npm run dev:mail
npm run dev

# Full verification
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run visual:check
node scripts/rehearse-restore.mjs
npm run build
```
