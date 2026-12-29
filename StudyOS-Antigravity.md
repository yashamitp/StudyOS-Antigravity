# StudyOS • Antigravity master build prompt

Act as the lead product engineer and take responsibility for implementation, visual fidelity, accessibility, database integrity, tests and the self-hosted release package. Build the working StudyOS application in the open workspace. This document is your implementation brief. Begin by inspecting the project and the visual references. Then write code, launch the app, exercise it, compare the rendered screens and fix defects. A design proposal or a static frontend alone is incomplete.

## 1. Product and priorities

StudyOS is a personal learning workspace for someone learning DevOps alongside a job with rotating shifts. Answer four questions quickly. What can I do in the time available? What do I need to revise? Can I perform the task myself? What have I actually improved?

The most important workflow is to plan a realistic session, open it from the dashboard, practise a skill, capture evidence and notes, finish the session, schedule a review, then see accurate progress. Keep separate records for material consumed, demonstrated practical ability and recall over time. A watched video alone cannot complete a hands-on competency.

The desktop designs are approved. Reproduce them faithfully in light and dark mode. Do not redesign the application, invent another brand or replace the illustrations. When a feature needs additional space, use contextual actions, tabs on secondary screens, drawers, dialogs or new routes. Preserve every approved default view.

The core must run on a self-hosted Ubuntu VPS without a paid service or AI key. A new user starts with a private empty workspace and can opt into a DevOps starter path. Use the supplied example history only in development, visual tests and an explicitly selected demo.

## 2. Start with the actual files

Find the folder named `studyos-reference` beside this prompt. If the archive is still compressed, unpack it to a separate reference directory. Keep these inputs unchanged. In an existing repository, inspect its instructions, package manager, Git status, current code, migrations and tests before editing. Preserve the user's work and local configuration. In a fresh directory, initialise the app at the root alongside the reference folder. Never initialise the app inside the reference folder.

Read the following inputs before scaffolding screens.

| Input inside studyos-reference | What to take from it |
|---|---|
| screens/01-Dashboard-{Light,Dark}.png | Dashboard composition, review queue and heatmap |
| screens/02-Calendar-{Light,Dark}.png | Time grid, shift row, event density and colour mapping |
| screens/03-Roadmap-{Light,Dark}.png | Learning path, topic checklist and resources |
| screens/04-Focus-Mode-{Light,Dark}.png | Immersive timer, lab steps, notes and artwork placement |
| screens/05-Analytics-{Light,Dark}.png | Metrics, graphs and subject table |
| screens/06-Login-{Light,Dark}.png | Sign-in with all optional providers enabled |
| html/*.html, html/ui.css, html/pages.css | Original inspectable desktop layouts and exact CSS for pages 01–05 |
| assets/tokens.css | Copy the variables, local font declarations and theme selectors |
| assets/ | Original day and night PNG illustrations, wordmark symbol, sample avatar, subject icons and fonts |
| login/StudyOSLogin.tsx, login/login.css | Reusable responsive form, typed callbacks and theme bindings |
| login/preview.html | Offline example with theme switching. Preview handlers never authenticate |
| fixtures/december-17.json | Reproducible example data and fixed local times for comparisons |
| tools/compare.cjs | Local golden-image comparison utility |

Braces above indicate two actual files per row. Inspect all twelve individually. If any are missing, report the exact missing inputs, continue independent work and leave those visual checks unverified. Do not pretend a match or generate replacements.

Use the PNGs as the visual authority, the HTML and CSS as construction references, and this document for behaviour. Convert the markup into accessible, reusable, data-driven React components. Keep tables, text, controls, calendar events, timer marks and charts real and interactive. Never use an entire screenshot as a page background, import the reference HTML as an iframe, overlay invisible buttons on an image or ship the fixture screens as production pages. Copy only required runtime assets into the application. Retain the relevant license notices. Exclude the reference kit, test data and visual artifacts from production builds and container contexts.

## 3. Visual contract

Capture desktop references at **1440 × 960 CSS pixels, device scale factor 2**, producing **2880 × 1920 PNGs**. Browser zoom is 100%. Do not style the application as a 2880 CSS pixel canvas. Measure positions in the supplied HTML. Design for normal document scrolling at shorter heights.

| Element | Desktop specification |
|---|---|
| App shell | 228 px sidebar with a 1 px divider, remaining 1212 px main, 64 px header. Main content starts 42 px inside the main and 30 px below the header |
| Navigation | Original orange books symbol, StudyOS wordmark, section captions, 40 px rows, 18 px icons, pale selected row, settings and account at the foot |
| Header | Panel toggle, divider and breadcrumb on the left. Compact search with Ctrl K, theme and notifications on the right |
| Type | Bundled Geist for display and headings, Inter for interface text, DM Mono for code and compact labels. Use the bundled variable weights and exact letter spacing |
| Sizing | Page title 35 px, section heading 19 px, body 14 px. Standard buttons 36 px high with 7 px radius. Card radius 13 px, hairline border, very subtle light shadow |
| Dashboard | Two columns of 716 and 392 px. Gaps 20 px. Row heights 222, 278 and 206 px at the reference size |
| Calendar | 75 px time axis, seven equal days, 108 px per hour, shift row above the schedule and totals below. Reference scroll shows 5–10 PM |
| Roadmap | Left track 476 px, gap 42 px, right panel 610 px. Current subject and current lab use the exact selected states |
| Focus | 68 px top bar, 922 px timer area and 518 px notes panel. Large 144 px tabular timer and tick ruler. Hide regular navigation |
| Analytics | Four metrics in one strip. Graphs span 714 and 394 px columns. Full-width subject table underneath |
| Login | Split at 51.5%, original scene on the left, centred 386 px form on the right, 46 px controls. Follow the supplied component on narrow screens |

Preserve all colours in `assets/tokens.css`. Light ground is #ffffff, light sidebar #f7f7f5, text #1e1f1d and primary #da4c18. Dark ground is #151719, dark surface #1c1e20, text #f3f2ed and primary #ff7842. Keep lab orange, review blue, lesson ochre and notes green across Calendar, Dashboard and Analytics. Preserve the exact custom logo colour and the art masks. Do not apply a global invert filter. Do not add purple gradients, neon glows, glass panels, decorative emoji, motivational banners, extra widgets, redundant badges or a floating AI bubble.

The theme preference supports light, dark and system. Resolve it before the first paint, persist the last choice locally and in the user profile, sync it across tabs, and select Lookout-Day.png or Lookout-Night.png immediately. Share the theme with login, charts, menus, modals, empty states, toasts and the rich text editor. Apply the dark class to the document root. Prevent framework resets and component-library defaults from changing the reference typography or spacing.

Use restrained 120–180 ms transitions for direct feedback. Honour reduced motion. Avoid animated counters that delay access to information. Preserve keyboard access, visible focus, explicit labels, logical tab order, escape-to-close, focus restoration, high contrast and meaningful non-colour cues. Check contrast and document any necessary minimal correction that deviates from the approved images.

On smaller devices, keep the same hierarchy and visual language. Collapse the sidebar into an accessible drawer, stack cards, offer an agenda view, open a topic as a detail view and put Focus notes in a sheet or tab. Keep time and controls accessible while typing. Allow local horizontal scrolling for dense tables and the heatmap. Avoid horizontal page overflow and do not shrink the whole desktop canvas. Test at 320, 390, 768, 1024, 1366, 1440 and 1920 px widths, including a 1366 × 768 laptop.

## 4. Architecture and execution

For a new repo, use a TypeScript monorepo with a single lockfile, strict checking and a supported Node.js LTS. Select compatible stable dependency versions and record the actual versions. Keep existing conventions when they satisfy these requirements.

- Build `apps/web` with React, Vite, TypeScript, React Router, Tailwind and CSS variables. Use shadcn/ui or Radix primitives where helpful. Style the components to match the supplied CSS. Use Lucide, TanStack Query for server state, Zustand for temporary UI state, React Hook Form and Zod for forms.
- Use FullCalendar's standard views or a custom accessible time grid, dnd-kit for task reordering, TipTap for notes, Recharts or accessible SVG for charts, and optional Motion for small transitions. Avoid dependencies that require payment for core features.
- Build `apps/api` with Fastify, TypeScript, shared Zod contracts, Prisma, PostgreSQL and Better Auth. Set up a durable worker for reminders, rescheduling, exports and scheduled reports. A PostgreSQL job queue is sufficient for the initial VPS. Use retries, deduplication, locking and visible failed-job status.
- Put reusable UI, domain logic, date arithmetic, API contracts, database code and test helpers in clearly named packages. Keep scheduling, review calculations and analytics independent of React and AI providers.
- Serve the web app and API on one origin through Nginx. Supply Docker Compose, health checks, migrations, persistent volumes, a local mail catcher for development and a production environment example without secrets. Support a local Windows development workflow and an Ubuntu deployment.
- Keep a short `IMPLEMENTATION.md` with milestones, decisions, checkboxes, evidence, known limitations and the next runnable command. Start executing the first milestone immediately. Continue across milestones without waiting for routine approvals. If interrupted, resume from the last verified step.

## 5. Authentication and onboarding

1. Implement /login, /register, /forgot-password, /reset-password, email verification, sign-out and recovery states. Use the provided StudyOSLogin component, preserve the relative CSS and asset paths when copying it, import tokens once, and reset the body's default margin. Replace the preview callbacks with real authentication. The login route has no app sidebar.
2. Connect onSignIn to Better Auth email/password sign-in. Convert provider error results into rejected promises so the supplied form displays a safe error. Confirm a server session before routing to a safe internal return destination, onboarding or the dashboard. The checkbox controls session lifetime. Never save passwords or bearer tokens in browser storage. Support password-manager autofill, show/hide, Enter, loading, duplicate-submit prevention and retry.
3. Connect onGoogle only when Google OAuth is configured. Connect resetHref and registerHref to working routes. Keep the reference test environment capable of showing all controls. With optional services unavailable, explain the missing capability in settings and avoid dead links. Support local email registration and password recovery testing without external Google or SMTP credentials. Use expiring single-use reset tokens and generic recovery responses.
4. Use trusted origins, CSRF protections, appropriate secure HTTP-only cookie settings, session rotation and revocation, rate limits, request validation and redacted logs. Prevent cross-user reads and writes on every API, file download and background job. No hardcoded accounts, secrets or production test bypasses. Provide an owner-controlled registration setting.
5. Ask for name, timezone, preferred days, study target, shift templates, reminder preferences and a first roadmap. Make each default editable. Suggest Asia/Kolkata, Monday as week start, 90 minutes Monday–Saturday and 120 on Sunday, totalling 11 hours. Offer a 30–45 minute light day. The user can start blank or import the sample curriculum. Keep all progress at zero on first use.

## 6. Navigation and the first working journey

Keep the visible sidebar exactly as drawn. Workspace contains Dashboard, Calendar, Tasks and Analytics. Learning contains Roadmap, Focus mode and Review. Library contains Notes, Labs and Projects. Keep Settings and the account switcher at the bottom. Derive count badges from current records.

Support deep links, back/forward navigation and a Ctrl K or Cmd K command palette with search and quick actions. Make additional modules discoverable without changing the approved sidebar. Put Courses and Resources under Roadmap and its topic links, Interview prep under Review, achievements and weekly reports under Analytics, and AI assistance in the command palette and relevant detail menus. A profile menu can expose all secondary routes. Keep every module reachable without a keyboard.

The first end-to-end test must allow a new user to create a Linux topic, schedule a 45-minute lab, open it from the dashboard, pause and resume after refresh, save a note and evidence, finish it exactly once, see the completed task and logged time, and open the scheduled review. Build this connected flow early and keep it passing while adding features.

## 7. Build the following modules

### A. Dashboard and daily planning

- Render a time-aware greeting, local date, current shift, editable time budget and Add task. The next-session banner shows the actual next eligible item with objective, estimated minutes and a start or resume action. Reopening a running session must not create another one.
- Show time already studied against the weekly goal, seven weekday bars, today's task list, completion counts, task actions, upcoming revision decks and a 53-column, Monday-first activity heatmap. Link each element to its detail view. Show exact minutes, topics and labs when a day is inspected.
- The time-budget button opens a planner with 15, 30, 60, 90 minutes and custom duration. Allow a 45-minute low-energy plan. Preview the proposed activities, durations, breaks and reasons before applying them. Show quick access to overdue work, unfinished practicals, upcoming exams and the weekly report through the existing controls.
- Handle first run, an entirely free day, a full schedule, all tasks complete, failed requests and an overdue queue. Keep the same basic layout. Show useful calls to action instead of pretend statistics.

### B. Calendar and rotating shifts

- Provide day, week, month and agenda views with Today, previous, next, date picker, filters, a local current-time marker, shift labels, study totals and a schedule action. Support create-by-selection, drag, resize, edit, duplicate, recurring series, exceptions, undo and a keyboard-accessible edit form.
- Let users define working periods, protected rest, study windows and exceptions. Initial study-window suggestions are 8–9:30 PM after a morning shift, 9–10:30 AM before an evening shift, 4–5 PM around a night shift and a configurable 2–3 hours on a day off. Never overwrite a personally edited window. Handle shifts across midnight, rotations by date range, a week off, travel, custom breaks and certification deadlines.
- The planner must work without AI. Subtract existing commitments, breaks, sleep and pinned sessions from available windows. Exclude completed or blocked tasks. Prioritise overdue reviews, hard deadlines, in-progress topics and practical work, then remaining tasks by priority, age and duration with deterministic tie-breaking. Respect minimum block size. Split only work marked splittable. Never overbook a day to satisfy a weekly target.
- For a missed session, keep the occurrence and its actual time. Propose moving only its remaining work. Offer automatic rescheduling as a setting. Keep fixed events, already completed work, dependency order and deadlines intact. Show a conflict or an unscheduled queue when no valid slot exists. Re-running the same plan must not duplicate tasks or calendar entries.
- Acceptance example — 30 minutes available, a 10-minute review, an indivisible 45-minute lab and an eligible 20-minute reading. Schedule the review and reading. Leave the lab pending with a reason. When the user later frees a 60-minute window, offer the lab there.

### C. Tasks and projects

- Implement inbox, today, upcoming, overdue, completed, list, board and calendar views over shared task records. Support inline creation, full editing, sorting, search, saved filters, drag and drop, bulk moves, archive, safe deletion, restore and undo.
- Include task title, description, status, priority, subject, topic, project, activity type, notes, attachments, environment, subtasks, recurrence, dependencies, due date, estimate and derived actual minutes. Detect dependency cycles and prevent silent completion of blocked tasks. Store actual time using linked sessions or explicit audited corrections.
- A project has milestones, deliverables, linked tasks, technical notes, defects, deadlines, repositories and progress. Support optional read-only GitHub issue and pull request links or sync with minimal permissions. Keep manual links usable without a token. Offer example project templates for a homelab, an app release and an open-source contribution. Do not prepopulate a real account with invented project history.

### D. Roadmaps, courses and resources

- Support multiple editable learning paths. Each can contain ordered subjects, sections, topics, prerequisites and steps. Enable adding, reordering, archiving, exporting and importing a validated roadmap. The progress bar uses completed topics divided by active required topics. Optional work must be clearly identified. Keep optional content reachable.
- Ship a selectable DevOps path that starts with foundations. Cover Linux, networking, shell scripting, Git and GitHub, Docker, Kubernetes, Terraform, Ansible, Jenkins, GitLab CI/CD, GitHub Actions, Argo CD, AWS and production Kubernetes/EKS. Offer later sections on AI agents, portfolio, résumé and interviews. Beginner content must precede advanced topics. The ten-subject snapshot in the reference is a test fixture, separate from this editable full path.
- Include usable, original starter content. For each subject give an introduction, a measurable outcome, a worked example, a safe practice exercise, expected result, troubleshooting hint, short self-test with explanations and a review prompt. Make the Linux permissions module a complete example. Keep version-specific references verifiable. Mark estimates honestly. No placeholder syllabus full of empty headings.
- A topic can have a lecture, links, notes, time estimate, difficulty, a lab, interview questions, self-check and review history. Track watching, practical evidence and assessment separately. Require all configured required steps for completion. Allow manual evidence review and correct mistakes without duplicating rewards.
- Save YouTube videos and playlists, courses, documentation, articles and bookmarks. Allow manual URL entry and import without paid services. For automatic playlist metadata, use an authorised provider integration if configured with clear fallback on quota failures. Store per-video timestamps, last position, total and remaining duration, notes tied to a timestamp, course progress and resume links. Support unavailable videos, private resources and manual completion. Embed only supported sources on demand.

### E. Focus mode and time accounting

- Provide custom countdown, Pomodoro with configurable breaks, and stopwatch. Match the reference 45-minute lab with 27:00 remaining and the elapsed ruler. For lessons allow an embedded player beside notes. When a lab is active, show its own checklist and environment. Support hiding the panel, full screen, pausing, resuming, ending, exiting, muting app reminders and quick capture of a question.
- Implement optional ambient forest sound with volume and mute using locally stored, appropriately licensed audio or original procedural nature sounds. Play only after user interaction and stop on exit. The bell-off control affects StudyOS notifications. Avoid claiming control over other apps or the operating system.
- Persist start, pause, resume, break and finish events. Derive elapsed time from timestamps and accumulated active intervals. Do not count paused time, breaks, overlapping tabs or retries. Enforce one running session per user at database level. Coordinate tabs, handle sleeping computers and offline retries, and reconcile with server time. If a session is left open abnormally long, ask the user to confirm the actual finish time.
- Auto-save notes and checklist changes. Show saving, saved, offline and retry states truthfully. An exit action must preserve work and clearly distinguish leaving the view, pausing, stopping and discarding. Ask for confirmation before discarding a recorded session.
- On completion collect what was learned, lab result, blockers, confidence, evidence, next steps and revision preference. Finalise active time, linked task progress, review scheduling and earned activity in an idempotent transaction. Retrying after a timeout must return the same outcome.

### F. Knowledge base and practical labs

- Build a searchable note editor with folders, tags, Markdown import/export, formatted text, lists, tables, highlighted code with language and copy, screenshots, attachments, internal links, backlinks, bookmarks, version history, restore and PDF export. Keep draft recovery, autosave, conflicted-edit handling, keyboard shortcuts and links to tasks, topics, timestamps, labs and sessions.
- Each practical lab includes objective, prerequisites, environment, expected result, diagrams, checklist, commands as text, outputs, observed errors, reasoning, fix, verification, screenshots, repository, time spent and lessons learned. Track planned, running, blocked, failed and verified attempts. Retain history when a lab is retried. Add a searchable troubleshooting log and optional private portfolio export with a redaction preview.
- Include templates for an isolated Ubuntu VM, Linux permissions, Docker Compose, an Nginx proxy, backup and restore, Prometheus/Grafana and a local Kubernetes lab. Let the user record Proxmox, Nextcloud, Jellyfin and Cloudflare projects manually. Never execute pasted commands, request infrastructure passwords or touch live homelab services from a lab note.
- Validate uploads, enforce ownership and limits, use generated object keys and private storage. Sanitize rich text, links, imported files and exported HTML. Never execute code blocks or turn arbitrary pasted URLs into server-side network requests.

### G. Revision, flashcards and interviews

- Support deck creation, notes-to-card conversion, front/back recall, due queues, review history, snooze, weak-topic filtering and five ratings. Start with a review due one local day after completion. Use a transparent interval sequence of 1, 3, 7, 14 and 30 days.
- Implement editable defaults. Forgot resets to the one-day step and offers an in-session retry. Difficult moves back one step. Partial holds the current step. Easy advances one step. Mastered advances two steps. Cap at the last step and keep a 30-day maintenance review. Calculate next dates from the actual review day, log every rating, prevent duplicate submissions and allow undo of the most recent rating.
- Add MCQs, flashcards, written answers, interview scenarios, practical troubleshooting questions, timed mock interviews and a saved difficult-question list. Include explanations, rubrics, score history, confidence and accuracy by subject. Provide a readiness breakdown with the evidence and sample size behind it. Never present a fictitious employment probability. All essential practice must work with a local question bank.

### H. Analytics, weekly reports and achievements

- Drive both charts and exports from the same persisted intervals, completions, review attempts and lab results. Allow arbitrary date ranges, prior-period comparison and subject, project, shift and task-type filters. Use the user's local timezone for day boundaries and split active intervals crossing midnight.
- Show daily through yearly totals, weekly target progress, planned versus actual minutes, active days, completion rate, study time by subject and activity, theory/practical split, completed labs, retention, streak, longest streak, peak study windows, missed sessions and weak areas. Allow drill-down to underlying records. Provide a completion forecast only when a pace and remaining estimate exist, and show the assumptions.
- Define an active day as at least one minute of recorded learning. Use consecutive local days for the streak, letting yesterday's streak stand until today ends. Date windows for trends must contain equal numbers of days. Show a dash for unavailable denominators. Show active-day averages and all-day averages with clear labels. Compute proportions before rounding.
- Generate a weekly report with target, achieved, remaining, carryover and a short actionable recommendation based on actual constraints. Support CSV and printable PDF. Test that summary, graph, table and exports reconcile. The supplied 28-day sample has 34 hours total, 24 active days, 12 topics, 14 labs and 17 hours of lab work.
- Add understated optional XP, levels, personal records and achievement history. Include first session, 7-day and 30-day streaks, Linux fundamentals, 10 resolved errors, 20 completed labs and 100 hours. Use a per-event ledger so repeats cannot farm rewards. Correct reversals. Keep badges out of the approved default screens.

### I. Reminders, PWA, preferences and optional AI

- Implement in-app notifications, due and overdue reminders, upcoming deadlines, weekly reports, dismiss/read actions and deep links. Support opt-in web push with a service worker, self-hosted VAPID configuration, revocable device subscriptions, quiet hours and timezone-aware scheduling. Use persistent jobs and deduplicate retries. Fall back to in-app notifications when permission is denied or delivery is unavailable.
- Provide installable PWA assets, app-shell caching, explicit offline indicators, safe draft recovery and a retry queue for suitable edits. Never cache authenticated API responses in a shared cache. Scope offline data to its owner, reconcile conflicts, and clear private data on sign-out. Use optimistic updates only with rollback and visible error recovery.
- Settings cover profile, registration policy for authorised owners, account sessions, light/dark/system, timezone, shifts, targets, breaks, availability, reviews, reminders, accessibility, optional integrations, data export, import and account deletion with confirmation.
- Add an optional server-side OpenAI/Gemini provider interface for a short study plan, shift-based replanning, quizzes from selected notes, weak-area explanations, mock interviews, terminal-error explanations and homelab assignments. Default to off. Allow explicit context selection, show what will be sent, minimise private data, redact secrets, enforce budget limits and timeouts, and handle unavailable providers gracefully.
- Treat external documents and generated suggestions as untrusted content. AI may propose changes. A user reviews the exact schedule or task diff before committing. No autonomous command execution or access to live infrastructure. The deterministic planner, review scheduler, analytics, notes and core reports must pass their tests with every AI integration disabled.

## 8. Data model and API guarantees

Model the following relationships in normalised tables with migrations, explicit foreign keys, sensible uniqueness rules and indexes. Adapt names to the ORM. Avoid disconnected per-page copies.

| Area | Records and relationships |
|---|---|
| Identity | User, auth account, verification, session, workspace, settings, timezone, shift template, dated shift, availability exception |
| Learning | Roadmap, subject, section, topic, dependency, checklist step, completion evidence, course, lesson, timestamp, resource and bookmark |
| Planning | Task, subtask, recurrence rule, scheduled occurrence, project, milestone, issue link, deadline and tag |
| Time | Focus session, active segment, pause, manual correction, reflection, planned occurrence and unique completion event |
| Knowledge | Document, version, backlink, attachment, lab, attempt, checklist result and troubleshooting record |
| Practice | Deck, card, card schedule, rating event, question, quiz, mock interview, attempt, answer and scoring rubric |
| Operations | Notification, device subscription, job, idempotency key, activity event, XP ledger, achievement, export and optional integration settings |

Store instants in UTC and calendar rules with an IANA timezone and local wall time. Use date-only values for date-only deadlines. Never derive a user's day by truncating a UTC string. Test Asia/Kolkata and a daylight-saving timezone. Ensure that moving an occurrence does not create a new task. Index frequently queried owner/status/date combinations. Reject cross-owner relations, including attachment references. Use transactions and optimistic version checks where races can overwrite work.

Document typed endpoints for auth, dashboard, planning previews and application, occurrences, tasks, paths, courses, sessions, notes, uploads, labs, reviews, interviews, projects, analytics, exports, settings and notifications. Include pagination, validation, stable error codes, distinct loading/empty/error states, ownership checks and idempotent saves. Example actions include POST /api/plans/preview, POST /api/plans/apply, POST /api/sessions/:id/finish and POST /api/cards/:id/rate. An old plan version must return a conflict with a useful refresh action. A retried finish must never double study minutes, evidence, XP or reviews.

## 9. Verification and exact visual matching

Build dedicated test fixtures through the normal service or repository APIs, with the authentication test harness isolated from the production build. Use the real application components and routes during screenshot tests. No hardcoded display totals in production. Tiny fields absent from the fixture can be read from the corresponding HTML. Persist the same sample data across pages.

1. Install Playwright, pngjs and pixelmatch as development dependencies and provide scripts for the test database, deterministic seed, visual capture and comparison. Pin the browser revision for repeatable renders. Keep test credentials ephemeral.
2. Use the fixture's local clock, Thursday 17 December 2026, 7:45 PM in Asia/Kolkata. Use 8:18 PM for the separate active focus example that started at 8 PM. The comparison state shows the calendar scrolled to 5 PM, Linux topic 10 selected, 20 Nov through 17 Dec on Analytics, an expanded sidebar, an empty login form and all optional login controls present. Reset state between scenarios. Freeze the clock and avoid animation, blinking carets, live notifications and network variability in the test harness only. Preserve the visible orange sample note cursor.
3. Wait for fonts, local images, chart rendering and data readiness. Capture the viewport in Chromium at 1440 × 960, DPR 2, light and dark. Save all twelve PNGs under `artifacts/actual/` with the exact names from `studyos-reference/screens/`. Never resize, crop, mask or copy the expected images to force a match.
4. Run `node studyos-reference/tools/compare.cjs artifacts/actual artifacts/diff` from the project root. The supplied utility creates a difference image for each page and a summary. Target zero differences. A 0.5% pixel limit per file is a ceiling for rendering noise, with pixelmatch threshold 0.1 and anti-alias handling. Report every non-zero result. The ceiling does not permit obvious local defects. Inspect side-by-side crops for icons, fonts, artwork edges, gridlines, labels, focus timer and spacing. Target at most 1–2 CSS pixels of positional discrepancy on key elements. Fix root causes and repeat. Never raise tolerance, replace baselines or hide failures.
5. Check both themes at additional responsive widths, 200% zoom, long task names, keyboard-only use, empty states, overflowing data, provider-disabled login, expired sessions, network failure and offline recovery. Do not declare visual parity on an untested screen.

Add unit tests for planner constraints, interval accounting, streaks, recurrence exceptions, grading, review dates, forecasts and duplicate submission. Use an isolated PostgreSQL database for integration tests covering migrations, ownership, auth, concurrent edits, jobs, uploads, restores and reports. Use browser tests for the main journey, sign-out, invalid login, password recovery via the local mail catcher, theme persistence, keyboard navigation, drag/reschedule, cross-midnight shifts, refresh during a timer and note autosave. Test invalid or expired Google callbacks with a local substitute. Clearly distinguish mocked integration checks from live OAuth.

Explicit acceptance scenarios include the following.

- Register two users. User B cannot list, search, download, alter, export or guess access to User A's notes, sessions, activity, plans or uploaded evidence.
- Change Thursday from morning shift to night shift. Preview the impact, keep the pinned exam, move only flexible work, then undo. Confirm no duplicate occurrences or reminders.
- Start a 45-minute lab. After 18 active minutes the remaining time is 27:00. Pause for five minutes, refresh and resume in another tab. Finish after a further 27 active minutes. Verify 45 minutes logged, one completion, one review schedule and one XP event.
- Finish a video without submitting its mandatory practical. Verify the video is watched while the skill still needs evidence. Complete and verify the lab, pass the self-check and confirm the correct topic progress.
- Confirm the reference day begins with two of four tasks complete, 5 hours logged against 11 hours planned this week and a six-day streak. The longer analytics range totals 2,040 minutes. A brand-new real account has no fabricated history.
- Disconnect AI, Google, GitHub and automatic YouTube metadata. A user can still sign in with email, manage a roadmap, add manual resources, study, review, run reports and export their data.

## 10. Build milestones and release

Complete the milestones in order. Keep the app runnable after each. Record commands run, coverage, screenshots, remaining defects and the next concrete task. Do not treat the first milestone as the full deliverable.

| Milestone | Exit criteria |
|---|---|
| 1. Foundation | Baseline inspection, local database, migrations, authentication, usable login, onboarding, theme, shared shell, assets and deterministic fixtures |
| 2. Daily use | Dashboard, tasks, shifts, calendar, planner and the connected Linux lab journey with persistent notes, time and first review |
| 3. Curriculum | Roadmap editor, starter content, courses, player, resource library, focus controls, complete knowledge base and lab history |
| 4. Retention | Spaced review, question bank, interviews, analytics, reports, achievement ledger, projects and exports |
| 5. Integration | Reminders, PWA, offline handling, optional integrations, AI safeguards and complete settings |
| 6. Release | All twelve baseline captures, responsive QA, accessibility, regression and isolation tests, production build, restore rehearsal and runbook |

Provide a reproducible local launch, including exact commands to install dependencies, start PostgreSQL and development mail, migrate, seed only a test environment, run web/API/worker, test, capture screenshots and build. Include `.env.example` with clearly separated required and optional variables. Document Google OAuth callback URLs, SMTP configuration, optional API keys, VAPID setup and provider-disabled behaviour. Never embed a real secret in source, logs, fixtures, screenshots, client bundles or example files.

Prepare Ubuntu deployment with Docker Compose, non-root processes where supported, internal-only database ports, private persistent uploads, health probes, bounded logs, worker restart behaviour and a documented Nginx reverse-proxy example compatible with an existing proxy. Document a TLS setup, backup schedule, retention, full restore into a separate database, upgrade and rollback. Test a clean installation and restore locally when supported. Do not change an existing server, public DNS, firewall, external account or production database without specific authorisation. Do not push code or publish a release merely to demonstrate progress.

When delivering, provide a compact status table mapping each feature to its route, persisted data and test evidence. Give the exact verified startup commands, local URL, how to create the first account, screenshot and diff locations, visual percentages for each theme, and what requires external credentials. Separate verified, partial, blocked and untested work. If an integration needs a key, complete every independent module and report the precise setup still required. If a run ends early, leave an accurate checkpoint that the next run can resume without rebuilding completed work.

**Begin now.** Read the twelve screen references and inspect their CSS. Establish the baseline, implement the first working vertical slice, then continue through the remaining milestones. Preserve the visual identity throughout.
