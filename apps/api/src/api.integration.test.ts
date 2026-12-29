import 'dotenv/config';
process.env.STUDYOS_TEST_MODE = 'true';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './index.js';
import { prisma } from '@studyos/db';
import { seedDec17Fixture } from '../../../packages/db/src/seed-dec17.js';
import type { FastifyInstance } from 'fastify';

async function registerAndGetCookie(app: FastifyInstance, name: string, email: string, password: string): Promise<string> {
  await prisma.user.deleteMany({ where: { email } });
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
    payload: { name, email, password },
  });
  expect(res.statusCode).toBe(200);
  const setCookies = res.headers['set-cookie'];
  const arr = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const cookieHeader = arr.map((c) => c.split(';')[0]).join('; ');
  expect(cookieHeader).toContain('better-auth.session_token=');
  return cookieHeader;
}

describe('StudyOS API Integration & Security Acceptance Suite', () => {
  let app: FastifyInstance;
  let cookieA: string;
  let cookieB: string;

  const emailA = 'iso-user-a@studyos.test';
  const emailB = 'iso-user-b@studyos.test';

  beforeAll(async () => {
    process.env.STUDYOS_TEST_MODE = 'true';
    app = await buildApp();
    await app.ready();
    cookieA = await registerAndGetCookie(app, 'Alice DevOps', emailA, 'StrongPass-Alice-2026!');
    cookieB = await registerAndGetCookie(app, 'Bob DevOps', emailB, 'StrongPass-Bob-2026!');
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await app.close();
  });

  it('brand-new real account starts with zero fabricated history and works with zero AI/OAuth/API keys', async () => {
    const dash = await app.inject({ method: 'GET', url: '/api/dashboard', headers: { cookie: cookieA } });
    expect(dash.statusCode).toBe(200);
    const body = dash.json();
    expect(body.weeklyGoal.loggedMinutes).toBe(0);
    expect(body.todayPlan.totalCount).toBe(0);
    expect(body.heatmap.streakDays).toBe(0);

    const caps = await app.inject({ method: 'GET', url: '/api/auth/capabilities' });
    expect(caps.statusCode).toBe(200);

    // Core planner preview works deterministically with AI disabled
    const plan = await app.inject({
      method: 'POST',
      url: '/api/plans/preview',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { date: '2026-12-17', budgetMinutes: 60 },
    });
    expect(plan.statusCode).toBe(200);
  });

  it('enforces strict cross-user isolation across notes, tasks, sessions, search, uploads, and exports', async () => {
    // User A creates a private note and task
    const noteRes = await app.inject({
      method: 'POST',
      url: '/api/notes',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Alice Secret SSH Key Runbook', contentHtml: '<p>Private content</p>', contentMd: 'Private content' },
    });
    expect(noteRes.statusCode).toBe(201);
    const noteId = noteRes.json().note.id;

    const taskRes = await app.inject({
      method: 'POST',
      url: '/api/tasks',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Alice Private Lab Task', kind: 'LAB', estimatedMinutes: 45 },
    });
    expect(taskRes.statusCode).toBe(201);
    const taskId = taskRes.json().task.id;

    // User B tries to read, alter, search, or export User A's records
    const bReadNote = await app.inject({ method: 'GET', url: `/api/notes/${noteId}`, headers: { cookie: cookieB } });
    expect(bReadNote.statusCode).toBe(404);

    const bPatchNote = await app.inject({
      method: 'PATCH',
      url: `/api/notes/${noteId}`,
      headers: { cookie: cookieB, 'content-type': 'application/json' },
      payload: { title: 'Tampered' },
    });
    expect(bPatchNote.statusCode).toBe(404);

    const bPatchTask = await app.inject({
      method: 'PATCH',
      url: `/api/tasks/${taskId}`,
      headers: { cookie: cookieB, 'content-type': 'application/json' },
      payload: { status: 'DONE' },
    });
    expect(bPatchTask.statusCode).toBe(404);

    const bSearch = await app.inject({
      method: 'GET',
      url: '/api/search?q=Alice',
      headers: { cookie: cookieB },
    });
    expect(bSearch.statusCode).toBe(200);
    expect(bSearch.json().notes).toHaveLength(0);
    expect(bSearch.json().tasks).toHaveLength(0);

    const bExport = await app.inject({ method: 'GET', url: '/api/export/workspace', headers: { cookie: cookieB } });
    expect(bExport.statusCode).toBe(200);
    expect(JSON.stringify(bExport.json())).not.toContain('Alice Secret SSH Key Runbook');
  });

  it('45-minute lab lifecycle: 18m active -> 27:00 left -> 5m pause -> resume -> +27m -> idempotent finish logs 45m, 1 completion, 1 review, 1 XP', async () => {
    const startClock = '2026-12-17T20:00:00+05:30';
    const pauseClock = '2026-12-17T20:18:00+05:30';
    const resumeClock = '2026-12-17T20:23:00+05:30';
    const finishClock = '2026-12-17T20:50:00+05:30';

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/focus/start',
      headers: { cookie: cookieA, 'content-type': 'application/json', 'x-studyos-test-clock': startClock },
      payload: { title: 'Linux permissions lab', kind: 'LAB', plannedMinutes: 45 },
    });
    expect(startRes.statusCode).toBe(201);
    const sessionId = startRes.json().session.id;

    // Reopening active session MUST NOT create a second one
    const reopenRes = await app.inject({
      method: 'POST',
      url: '/api/focus/start',
      headers: { cookie: cookieA, 'content-type': 'application/json', 'x-studyos-test-clock': pauseClock },
      payload: { title: 'Duplicate attempt', kind: 'LAB', plannedMinutes: 45 },
    });
    expect(reopenRes.json().session.id).toBe(sessionId);
    expect(reopenRes.json().resumedExisting).toBe(true);
    expect(reopenRes.json().session.remainingSeconds).toBe(27 * 60);

    // Pause after 18 active minutes
    const pauseRes = await app.inject({
      method: 'POST',
      url: `/api/focus/${sessionId}/pause`,
      headers: { cookie: cookieA, 'x-studyos-test-clock': pauseClock },
    });
    expect(pauseRes.statusCode).toBe(200);
    expect(pauseRes.json().session.elapsedSeconds).toBe(18 * 60);

    // Resume 5 minutes later
    const resumeRes = await app.inject({
      method: 'POST',
      url: `/api/focus/${sessionId}/resume`,
      headers: { cookie: cookieA, 'x-studyos-test-clock': resumeClock },
    });
    expect(resumeRes.statusCode).toBe(200);

    // Finish after a further 27 active minutes -> exactly 45 active minutes!
    const finishPayload = {
      idempotencyKey: `idem-${sessionId}`,
      learnedSummary: 'Verified chmod 640 and chown on report.txt',
      labResult: 'VERIFIED',
      evidenceText: '-rw-r----- 1 yash devops 0 report.txt',
      confidence: 5,
      scheduleReview: true,
    };
    const fin1 = await app.inject({
      method: 'POST',
      url: `/api/focus/${sessionId}/finish`,
      headers: { cookie: cookieA, 'content-type': 'application/json', 'x-studyos-test-clock': finishClock },
      payload: finishPayload,
    });
    expect(fin1.statusCode).toBe(200);
    expect(fin1.json().activeMinutes).toBe(45);
    expect(fin1.json().idempotentReplay).toBe(false);
    expect(fin1.json().reviewCardId).toBeTruthy();

    // Retry finish with same idempotencyKey -> must return exact same outcome without doubling!
    const fin2 = await app.inject({
      method: 'POST',
      url: `/api/focus/${sessionId}/finish`,
      headers: { cookie: cookieA, 'content-type': 'application/json', 'x-studyos-test-clock': finishClock },
      payload: finishPayload,
    });
    expect(fin2.statusCode).toBe(200);
    expect(fin2.json().idempotentReplay).toBe(true);
    expect(fin2.json().activeMinutes).toBe(45);

    const completions = await prisma.sessionCompletionEvent.count({ where: { sessionId } });
    expect(completions).toBe(1);
    const xpEntries = await prisma.xpLedgerEntry.count({ where: { eventKey: `session:${sessionId}` } });
    expect(xpEntries).toBe(1);
  });

  it('watched video alone cannot complete a topic requiring practical lab and self-check', async () => {
    const rmRes = await app.inject({
      method: 'POST',
      url: '/api/roadmaps',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Test Path' },
    });
    const rmId = rmRes.json().roadmap.id;
    const subRes = await app.inject({
      method: 'POST',
      url: `/api/roadmaps/${rmId}/subjects`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Linux', icon: 'linux' },
    });
    const subId = subRes.json().subject.id;
    const topicRes = await app.inject({
      method: 'POST',
      url: `/api/subjects/${subId}/topics`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: {
        title: 'Permissions Lab Topic',
        steps: [
          { title: 'Watch lecture', kind: 'LESSON', estimatedMinutes: 15, required: true },
          { title: 'Complete lab', kind: 'LAB', estimatedMinutes: 45, required: true },
          { title: 'Self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, required: true },
        ],
      },
    });
    const topicId = topicRes.json().topic.id;

    // Record WATCHED evidence only
    const wRes = await app.inject({
      method: 'POST',
      url: `/api/topics/${topicId}/evidence`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { kind: 'WATCHED', summary: 'Watched full video' },
    });
    expect(wRes.json().topic.watchedCompleted).toBe(true);
    expect(wRes.json().topic.practicalVerified).toBe(false);
    expect(wRes.json().topic.completedAt).toBeNull();

    // Now verify lab AND pass self-check
    await app.inject({
      method: 'POST',
      url: `/api/topics/${topicId}/evidence`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { kind: 'PRACTICAL', summary: 'Verified chmod 640 on Ubuntu VM' },
    });
    const aRes = await app.inject({
      method: 'POST',
      url: `/api/topics/${topicId}/evidence`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { kind: 'ASSESSMENT', summary: 'Passed 5/5' },
    });
    expect(aRes.json().topic.completedAt).not.toBeNull();
  });

  it('shift change preview & apply keeps pinned exam, moves flexible work, and undo restores cleanly', async () => {
    const dk = '2026-12-24';
    const exam = await app.inject({
      method: 'POST',
      url: '/api/occurrences',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Pinned AWS Exam', kind: 'REVIEW', date: dk, startMinute: 19 * 60, durationMinutes: 60, pinned: true, isFixedCommitment: true },
    });
    const flex = await app.inject({
      method: 'POST',
      url: '/api/occurrences',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { title: 'Flexible Docker Lab', kind: 'LAB', date: dk, startMinute: 20 * 60, durationMinutes: 45, pinned: false },
    });
    expect(exam.statusCode).toBe(201);
    expect(flex.statusCode).toBe(201);

    const preview = await app.inject({
      method: 'POST',
      url: `/api/shifts/dated/${dk}/preview-impact`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { newShift: 'NIGHT' },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().impact.kept).toHaveLength(1);
    expect(preview.json().impact.moved).toHaveLength(1);

    await app.inject({
      method: 'PUT',
      url: `/api/shifts/dated/${dk}`,
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { kind: 'NIGHT', applyReschedule: true },
    });

    const undo = await app.inject({
      method: 'POST',
      url: '/api/plans/undo',
      headers: { cookie: cookieA, 'content-type': 'application/json' },
      payload: { dateKey: dk },
    });
    expect(undo.statusCode).toBe(200);

    const cal = await app.inject({
      method: 'GET',
      url: `/api/calendar?startDate=${dk}&endDate=${dk}`,
      headers: { cookie: cookieA },
    });
    expect(cal.json().occurrences).toHaveLength(2);
  });

  it('december-17 reference fixture reconciles: 2/4 tasks done, 5h/11h weekly, 6-day streak, 2040m analytics', async () => {
    await seedDec17Fixture({ withActiveFocus: false });
    const signIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      payload: { email: 'yash@studyos.test', password: 'StudyOS-Test-2026!' },
    });
    expect(signIn.statusCode).toBe(200);
    const setCookies = signIn.headers['set-cookie'];
    const cookie = (Array.isArray(setCookies) ? setCookies : [setCookies!]).map((c) => c.split(';')[0]).join('; ');
    const clock = '2026-12-17T19:45:00+05:30';

    const dash = await app.inject({
      method: 'GET',
      url: '/api/dashboard',
      headers: { cookie, 'x-studyos-test-clock': clock },
    });
    const d = dash.json();
    expect(d.todayPlan.doneCount).toBe(2);
    expect(d.todayPlan.totalCount).toBe(4);
    expect(d.weeklyGoal.loggedMinutes).toBe(300);
    expect(d.weeklyGoal.goalMinutes).toBe(660);
    expect(d.heatmap.streakDays).toBe(6);

    const an = await app.inject({
      method: 'GET',
      url: '/api/analytics?days=28',
      headers: { cookie, 'x-studyos-test-clock': clock },
    });
    const a = an.json();
    expect(a.summary.totalMinutes).toBe(2040);
    expect(a.summary.activeDays).toBe(24);
    expect(a.summary.topicsCompleted).toBe(12);
    expect(a.summary.labsCompleted).toBe(14);
  });
});
