# StudyOS

A self-hosted personal learning workspace built for learning DevOps alongside a job with rotating shifts.

StudyOS answers four questions quickly:
1. **What can I do in the time available?** (Deterministic shift-aware daily planner)
2. **What do I need to revise?** (Transparent `1 / 3 / 7 / 14 / 30`-day spaced recall)
3. **Can I perform the task myself?** (Separate tracking for watched material, verified practical labs, and self-checks)
4. **What have I actually improved?** (Interval-based analytics, streaks, weekly reports, and CSV/PDF exports)

All core functionality runs locally or on a self-hosted Ubuntu VPS **without paid subscriptions or mandatory AI API keys**.

---

## Key Features

- **Authentication & Onboarding**: Email/password sign-in via Better Auth (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`), session management & revocation, owner-controlled registration policy, optional Google OAuth, and guided workspace setup (blank workspace or DevOps starter path starting at 0% progress).
- **Dashboard & Time-Budget Planner (`/dashboard`)**: Time-aware greeting, shift indicator, next-session hero, weekly goal bars, today's checklist, due revision decks, 53-column Monday-first activity heatmap with day inspection, and deterministic daily planner (15 / 30 / 60 / 90 min, 45 min low-energy, custom) with preview, apply, and undo.
- **Calendar & Rotating Shifts (`/calendar`)**: Day, Week, Month, and Agenda views with Morning / Evening / Night / Day-off shift templates, cross-midnight shift handling, pinned commitments, shift-change impact preview & undo, occurrence editing/duplication, and missed-session remaining-time proposals.
- **Tasks & Projects (`/tasks`, `/projects`)**: Shared task records across Inbox, Today, Upcoming, Overdue, Completed, List, and Board views with subtasks, dependency cycle detection, blocked-completion protection, audited manual time corrections, bulk actions, soft delete/restore, and project templates (Homelab, App Release, Open-Source).
- **Roadmap, Courses & Resources (`/roadmap`, `/courses`)**: Multiple editable learning paths, original DevOps starter curriculum (Linux, Networking, Shell, Git, Docker, Kubernetes, Terraform, Ansible, CI/CD, Argo CD, AWS/EKS, and optional career/AI sections), separate watched/practical/assessment competency evidence, inline self-checks, manual course/playlist tracking, on-demand YouTube embed, and per-video timestamped notes.
- **Focus Mode & Time Accounting (`/focus`)**: Distraction-free countdown, Pomodoro, and stopwatch timer with 91-tick progress ruler, DB-enforced single active session per user, active-segment time accounting (excludes paused time and overlaps), cross-tab sync, procedural Web Audio forest ambience, lab checklist, autosaved notes, and idempotent completion reflection.
- **Knowledge Base & Practical Labs (`/notes`, `/labs`)**: TipTap rich-text editor (headings, lists, tables, code blocks), `[[wikilinks]]` backlinks, private ownership-checked attachments, version history & restore, optimistic conflict handling, Markdown/PDF export, 7 DevOps lab templates, multi-attempt history, searchable troubleshooting log, and secret-redacted portfolio export.
- **Spaced Revision & Interview Prep (`/review`, `/interviews`)**: Flashcard decks, `1 / 3 / 7 / 14 / 30`-day intervals, 5 ratings (`Forgot`, `Difficult`, `Partial`, `Easy`, `Mastered`) with in-session retry on Forgot and undo, local DevOps question bank, timed mock interviews, and evidence-based readiness breakdown.
- **Analytics, Reports & Achievements (`/analytics`)**: Persisted interval aggregation with timezone-aware midnight splitting (`Asia/Kolkata`, DST zones), equal prior-window deltas, daily bar chart, activity breakdown donut, subject progress table, weekly report, CSV/PDF export, pace-based forecast, and deduplicated XP/achievement ledger.
- **Background Worker, PWA & Optional Integrations (`/settings`)**: Durable PostgreSQL job worker with retries/deduplication/quiet hours, installable PWA shell with owner-scoped offline drafts cleared on sign-out, full JSON workspace export, and optional off-by-default AI context preview with secret redaction.

---

## Architecture

TypeScript npm-workspaces monorepo with a single lockfile:

```text
├── apps/
│   ├── api/            # Fastify 5 + Better Auth + REST API + durable PostgreSQL worker
│   └── web/            # React 19 + Vite 6 + React Router 7 + TanStack Query + TipTap + Zustand
├── packages/
│   ├── shared/         # Zod contracts, DTOs, IANA timezone & date helpers
│   ├── domain/         # Pure planner, spaced repetition, time accounting, analytics, XP logic
│   └── db/             # Prisma schema, migrations, starter DevOps curriculum & test fixture seeder
├── deploy/             # Nginx config, PostgreSQL backup & isolated restore-rehearsal scripts
├── scripts/            # Local embedded PostgreSQL, local SMTP mail catcher, visual capture & restore scripts
├── tests/              # Playwright end-to-end browser verification suite
├── Dockerfile          # Multi-stage non-root API/worker + Nginx web image
└── docker-compose.yml  # Self-hosted Ubuntu deployment stack
```

---

## Local Development

### Prerequisites
- **Node.js 22 LTS** and **npm 10+**

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure local environment
cp .env.example .env
# Generate a random BETTER_AUTH_SECRET and place it in .env:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Terminal 1 — Start local PostgreSQL 17 (127.0.0.1:5432)
npm run dev:pg

# 4. Terminal 2 — Start local SMTP mail catcher (SMTP 1025, HTTP inbox 1080)
npm run dev:mail

# 5. Generate Prisma client and apply migrations
npm run db:generate
npm run db:migrate

# 6. Terminal 3 — Start API (3001), Web (5173), and background worker
npm run dev
```

- Open `http://localhost:5173/register` to create your first owner account.
- Local verification and password-reset emails are captured at `http://127.0.0.1:1080/messages`.

---

## Testing & Verification

```bash
npm run typecheck                  # TypeScript strict check across all workspaces
npm run test:unit                  # Pure domain logic unit tests (Vitest)
npm run test:integration           # API integration & cross-user security isolation tests
npm run test:e2e                   # Playwright browser E2E & responsive checks
npm run visual:check               # 12-screen desktop capture (1440×960 @ 2x) + pixelmatch diff
node scripts/rehearse-restore.mjs  # Clean migration + logical restore rehearsal in an isolated DB
npm run build                      # Full production build across all packages
```

Implementation milestones, visual comparison metrics, and test evidence are tracked in [IMPLEMENTATION.md](./IMPLEMENTATION.md).

---

## Self-Hosted Ubuntu Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete Ubuntu VPS guide, including:
- Docker Compose single-origin Nginx setup with internal-only PostgreSQL
- TLS reverse proxy configuration
- Automated PostgreSQL backups (`deploy/backup-postgres.sh`) and restore rehearsal (`deploy/restore-rehearsal.sh`)
- Optional integrations (`Google OAuth`, `SMTP`, `VAPID Web Push`, `OpenAI` / `Gemini`, `YouTube`, `GitHub`) and provider-disabled defaults

---

## Third-Party Assets & Licenses

Bundled local font and icon license notices (`Geist`, `Inter`, `DM Mono`, `Devicon`, `Lucide`, `React`) are retained in [`licenses/`](./licenses).
