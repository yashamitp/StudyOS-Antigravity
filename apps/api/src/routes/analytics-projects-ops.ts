import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import {
  addDaysToDateKey,
  formatShortDayMonth,
  getMondayDateKey,
  toLocalDateKey,
  type ActivityKind,
} from '@studyos/shared';
import {
  ACHIEVEMENTS,
  buildWeeklyReport,
  calculateLevelFromXp,
  computeAnalyticsWindow,
  computeCompletionForecast,
  computeStreaks,
  getPriorEqualWindow,
} from '@studyos/domain';
import { env, isAiProviderConfigured, redactSecrets } from '../env.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { sanitizeSafeUrl } from '../sanitize.js';

export const PROJECT_TEMPLATES = [
  {
    kind: 'HOMELAB',
    title: 'Proxmox + Nextcloud + Jellyfin + Cloudflare Tunnel',
    description: 'Manual homelab documentation template for hypervisor VMs, reverse proxy, media/cloud services, and encrypted backups.',
    milestones: [
      { title: 'Ubuntu VM baseline & SSH hardening', deliverable: 'Documented VM inventory and UFW rules' },
      { title: 'Nextcloud & Jellyfin Compose stack', deliverable: 'Compose YAML & verified storage mounts' },
      { title: 'Cloudflare Tunnel ingress & backup drill', deliverable: 'Zero open inbound ports + tested restore' },
    ],
  },
  {
    kind: 'APP_RELEASE',
    title: 'Containerised Web App CI/CD Release',
    description: 'Build, test, containerise, and deploy an application with automated rollback and health probes.',
    milestones: [
      { title: 'Multi-stage Dockerfile & Compose', deliverable: 'Non-root image with healthcheck' },
      { title: 'GitHub Actions test & build workflow', deliverable: 'Green PR pipeline with pinned actions' },
      { title: 'Production deployment & monitoring', deliverable: 'Nginx TLS + Prometheus metrics' },
    ],
  },
  {
    kind: 'OPEN_SOURCE',
    title: 'Open-Source DevOps Contribution',
    description: 'Reproduce an issue, author a tested fix or docs improvement, and land a clean pull request.',
    milestones: [
      { title: 'Fork, build & reproduce issue locally', deliverable: 'Failing test or reproduction steps' },
      { title: 'Implement fix & pass test suite', deliverable: 'Signed commits + passing CI' },
      { title: 'Open PR & address review feedback', deliverable: 'Merged or reviewed pull request' },
    ],
  },
] as const;

export async function registerAnalyticsProjectsOpsRoutes(app: FastifyInstance) {
  // =========================================================================
  // ANALYTICS, WEEKLY REPORTS & ACHIEVEMENTS
  // =========================================================================
  app.get('/api/analytics', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const tz = settings.timeZone;
    const todayKey = toLocalDateKey(now, tz);
    const q = req.query as {
      startDate?: string;
      endDate?: string;
      days?: string;
      subjectId?: string;
      kind?: string;
    };

    const endDate = q.endDate || todayKey;
    const daySpan = Math.max(1, Math.min(365, Number(q.days || 28)));
    const startDate = q.startDate || addDaysToDateKey(endDate, -(daySpan - 1));
    const prior = getPriorEqualWindow(startDate, endDate);

    const [
      currentEvents,
      priorEvents,
      allEvents,
      currentTopics,
      priorTopics,
      currentLabs,
      priorLabs,
      subjects,
      missedCount,
      ratings,
      openTopicEstimate,
    ] = await Promise.all([
      prisma.activityEvent.findMany({
        where: {
          userId: user.id,
          dateKey: { gte: startDate, lte: endDate },
          ...(q.subjectId ? { subjectId: q.subjectId } : {}),
          ...(q.kind ? { kind: q.kind } : {}),
        },
      }),
      prisma.activityEvent.findMany({
        where: {
          userId: user.id,
          dateKey: { gte: prior.startDate, lte: prior.endDate },
          ...(q.subjectId ? { subjectId: q.subjectId } : {}),
          ...(q.kind ? { kind: q.kind } : {}),
        },
      }),
      prisma.activityEvent.findMany({
        where: { userId: user.id },
        select: { dateKey: true, minutes: true },
      }),
      prisma.topic.findMany({
        where: { userId: user.id, completedAt: { not: null }, ...(q.subjectId ? { subjectId: q.subjectId } : {}) },
        select: { id: true, subjectId: true, completedAt: true },
      }),
      prisma.topic.findMany({
        where: { userId: user.id, completedAt: { not: null }, ...(q.subjectId ? { subjectId: q.subjectId } : {}) },
        select: { id: true, completedAt: true },
      }),
      prisma.practicalLab.findMany({
        where: { userId: user.id, status: 'VERIFIED', verifiedAt: { not: null }, ...(q.subjectId ? { subjectId: q.subjectId } : {}) },
        select: { id: true, subjectId: true, verifiedAt: true },
      }),
      prisma.practicalLab.findMany({
        where: { userId: user.id, status: 'VERIFIED', verifiedAt: { not: null }, ...(q.subjectId ? { subjectId: q.subjectId } : {}) },
        select: { id: true, verifiedAt: true },
      }),
      prisma.subject.findMany({ where: { userId: user.id }, select: { id: true, title: true, icon: true } }),
      prisma.scheduledOccurrence.count({
        where: { userId: user.id, dateKey: { gte: startDate, lte: endDate }, status: 'MISSED' },
      }),
      prisma.cardRatingEvent.findMany({
        where: { userId: user.id, undoneAt: null, reviewDate: { gte: startDate, lte: endDate } },
      }),
      prisma.topic.aggregate({
        where: { userId: user.id, completedAt: null, archived: false, isOptional: false },
        _sum: { estimatedMinutes: true },
      }),
    ]);

    const curDayMap = new Map<string, number>();
    const curKindMap: Partial<Record<ActivityKind, number>> = {};
    for (const ev of currentEvents) {
      curDayMap.set(ev.dateKey, (curDayMap.get(ev.dateKey) ?? 0) + ev.minutes);
      const k = ev.kind as ActivityKind;
      curKindMap[k] = (curKindMap[k] ?? 0) + ev.minutes;
    }

    const priorDayMap = new Map<string, number>();
    const priorKindMap: Partial<Record<ActivityKind, number>> = {};
    for (const ev of priorEvents) {
      priorDayMap.set(ev.dateKey, (priorDayMap.get(ev.dateKey) ?? 0) + ev.minutes);
      const k = ev.kind as ActivityKind;
      priorKindMap[k] = (priorKindMap[k] ?? 0) + ev.minutes;
    }

    const curSummary = computeAnalyticsWindow({ startDate, endDate, minutesByDay: curDayMap, minutesByActivity: curKindMap });
    const priorSummary = computeAnalyticsWindow({
      startDate: prior.startDate,
      endDate: prior.endDate,
      minutesByDay: priorDayMap,
      minutesByActivity: priorKindMap,
    });

    // Count topics & labs completed in current vs prior local date windows
    const topicsInCur = currentTopics.filter((t) => {
      const dk = toLocalDateKey(t.completedAt!, tz);
      return dk >= startDate && dk <= endDate;
    });
    const topicsInPrior = priorTopics.filter((t) => {
      const dk = toLocalDateKey(t.completedAt!, tz);
      return dk >= prior.startDate && dk <= prior.endDate;
    });
    const labsInCur = currentLabs.filter((l) => {
      const dk = toLocalDateKey(l.verifiedAt!, tz);
      return dk >= startDate && dk <= endDate;
    });
    const labsInPrior = priorLabs.filter((l) => {
      const dk = toLocalDateKey(l.verifiedAt!, tz);
      return dk >= prior.startDate && dk <= prior.endDate;
    });

    // Progress by subject table
    const subjectMeta = new Map(subjects.map((s) => [s.id, s]));
    const subRows = new Map<
      string,
      {
        subjectId: string | null;
        subject: string;
        icon: string;
        minutes: number;
        topicsCompleted: number;
        labsCompleted: number;
        lastStudiedDate: string;
      }
    >();

    for (const ev of currentEvents) {
      const key = ev.subjectName || subjectMeta.get(ev.subjectId ?? '')?.title || 'General';
      const icon = subjectMeta.get(ev.subjectId ?? '')?.icon || 'linux';
      const existing = subRows.get(key);
      if (existing) {
        existing.minutes += ev.minutes;
        if (ev.dateKey > existing.lastStudiedDate) existing.lastStudiedDate = ev.dateKey;
      } else {
        subRows.set(key, {
          subjectId: ev.subjectId,
          subject: key,
          icon,
          minutes: ev.minutes,
          topicsCompleted: 0,
          labsCompleted: 0,
          lastStudiedDate: ev.dateKey,
        });
      }
    }

    for (const t of topicsInCur) {
      const meta = subjectMeta.get(t.subjectId);
      if (meta && subRows.has(meta.title)) {
        subRows.get(meta.title)!.topicsCompleted += 1;
      }
    }
    for (const l of labsInCur) {
      const meta = l.subjectId ? subjectMeta.get(l.subjectId) : undefined;
      if (meta && subRows.has(meta.title)) {
        subRows.get(meta.title)!.labsCompleted += 1;
      }
    }

    const totalSubMinutes = Array.from(subRows.values()).reduce((s, r) => s + r.minutes, 0);
    const bySubject = Array.from(subRows.values())
      .sort((a, b) => b.minutes - a.minutes)
      .map((r) => ({
        ...r,
        sharePercent: totalSubMinutes > 0 ? (r.minutes / totalSubMinutes) * 100 : null,
        lastStudiedLabel: r.lastStudiedDate === todayKey ? 'Today' : formatShortDayMonth(r.lastStudiedDate),
      }));

    // Streaks
    const allDayMap = new Map<string, number>();
    for (const e of allEvents) {
      allDayMap.set(e.dateKey, (allDayMap.get(e.dateKey) ?? 0) + e.minutes);
    }
    const streaks = computeStreaks(allDayMap, todayKey);

    const retentionRate =
      ratings.length > 0
        ? Math.round((ratings.filter((r) => r.rating !== 'FORGOT' && r.rating !== 'DIFFICULT').length / ratings.length) * 100)
        : null;

    const forecast = computeCompletionForecast({
      todayKey,
      remainingMinutes: openTopicEstimate._sum.estimatedMinutes ?? 0,
      recentWindowMinutes: curSummary.totalMinutes,
      recentWindowDays: curSummary.dayCount,
    });

    return {
      range: { startDate, endDate, dayCount: curSummary.dayCount, priorStart: prior.startDate, priorEnd: prior.endDate },
      summary: {
        totalMinutes: curSummary.totalMinutes,
        deltaMinutes: curSummary.totalMinutes - priorSummary.totalMinutes,
        activeDays: curSummary.activeDays,
        deltaActiveDays: curSummary.activeDays - priorSummary.activeDays,
        topicsCompleted: topicsInCur.length,
        deltaTopicsCompleted: topicsInCur.length - topicsInPrior.length,
        labsCompleted: labsInCur.length,
        deltaLabsCompleted: labsInCur.length - labsInPrior.length,
        allDayAverageMinutes: curSummary.allDayAverageMinutes,
        activeDayAverageMinutes: curSummary.activeDayAverageMinutes,
        practicalSharePercent: curSummary.practicalSharePercent,
        retentionRatePercent: retentionRate,
        missedSessions: missedCount,
        currentStreak: streaks.currentStreak,
        longestStreak: streaks.longestStreak,
      },
      dailySeries: curSummary.dailySeries,
      byActivity: curSummary.byActivity,
      bySubject,
      forecast,
    };
  });

  app.get('/api/analytics/weekly-report', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const mondayKey = getMondayDateKey(todayKey);
    const sundayKey = addDaysToDateKey(mondayKey, 6);

    const [events, carryoverTasks, overdueCards] = await Promise.all([
      prisma.activityEvent.findMany({ where: { userId: user.id, dateKey: { gte: mondayKey, lte: sundayKey } } }),
      prisma.task.count({
        where: { userId: user.id, deletedAt: null, status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { lt: todayKey } },
      }),
      prisma.reviewCard.count({ where: { userId: user.id, dueDate: { lte: todayKey } } }),
    ]);

    const achievedMinutes = events.reduce((s, e) => s + e.minutes, 0);
    const labsCompleted = events.filter((e) => e.kind === 'LAB').length;

    return buildWeeklyReport({
      weekStart: mondayKey,
      weekEnd: sundayKey,
      targetMinutes: settings.weeklyGoalMinutes,
      achievedMinutes,
      carryoverTasks,
      overdueReviews: overdueCards,
      labsCompleted,
    });
  });

  app.get('/api/analytics/export.csv', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const q = req.query as { startDate?: string; endDate?: string };
    const endDate = q.endDate || todayKey;
    const startDate = q.startDate || addDaysToDateKey(endDate, -27);

    const events = await prisma.activityEvent.findMany({
      where: { userId: user.id, dateKey: { gte: startDate, lte: endDate } },
      orderBy: [{ dateKey: 'asc' }, { createdAt: 'asc' }],
    });

    const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      'date,activity_kind,minutes,subject,summary',
      ...events.map((e) => [esc(e.dateKey), esc(e.kind), e.minutes, esc(e.subjectName), esc(e.summary)].join(',')),
    ];
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="studyos-analytics-${startDate}-to-${endDate}.csv"`);
    return lines.join('\n') + '\n';
  });

  app.get('/api/achievements', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const [unlocked, ledger] = await Promise.all([
      prisma.userAchievement.findMany({ where: { userId: user.id }, orderBy: { unlockedAt: 'desc' } }),
      prisma.xpLedgerEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    const totalXp = ledger.reduce((s, e) => s + e.deltaXp, 0);
    const unlockedMap = new Map(unlocked.map((u) => [u.code, u.unlockedAt]));
    return {
      totalXp,
      ...calculateLevelFromXp(totalXp),
      achievements: ACHIEVEMENTS.map((def) => ({
        ...def,
        unlocked: unlockedMap.has(def.code),
        unlockedAt: unlockedMap.get(def.code) ?? null,
      })),
      ledger,
    };
  });

  // =========================================================================
  // PROJECTS
  // =========================================================================
  app.get('/api/projects/templates', { preHandler: requireAuth }, async () => {
    return { templates: PROJECT_TEMPLATES };
  });

  app.get('/api/projects', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const projects = await prisma.project.findMany({
      where: { userId: user.id, status: { not: 'ARCHIVED' } },
      include: {
        milestones: { orderBy: { sortOrder: 'asc' } },
        issueLinks: { orderBy: { createdAt: 'desc' } },
        tasks: { where: { deletedAt: null }, select: { id: true, title: true, status: true, kind: true, estimatedMinutes: true } },
        documents: { where: { archived: false }, select: { id: true, title: true, updatedAt: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return {
      projects: projects.map((p) => {
        const totalM = p.milestones.length;
        const doneM = p.milestones.filter((m) => m.completed).length;
        const totalT = p.tasks.length;
        const doneT = p.tasks.filter((t) => t.status === 'DONE').length;
        const denom = totalM + totalT;
        return {
          ...p,
          progressPercent: denom > 0 ? Math.round(((doneM + doneT) / denom) * 100) : 0,
        };
      }),
    };
  });

  app.post('/api/projects', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      title?: string;
      description?: string;
      templateKind?: string;
      repoUrl?: string;
      deadlineDate?: string;
    };
    const tpl = PROJECT_TEMPLATES.find((t) => t.kind === body.templateKind);
    const project = await prisma.project.create({
      data: {
        userId: user.id,
        title: body.title || tpl?.title || 'New project',
        description: body.description ?? tpl?.description ?? null,
        templateKind: body.templateKind ?? null,
        repoUrl: sanitizeSafeUrl(body.repoUrl),
        deadlineDate: body.deadlineDate ?? null,
        milestones: tpl
          ? {
              create: tpl.milestones.map((m, idx) => ({
                userId: user.id,
                title: m.title,
                deliverable: m.deliverable,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: { milestones: true, issueLinks: true },
    });
    return reply.status(201).send({ project });
  });

  app.patch('/api/projects/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.project.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title?: string; description?: string; repoUrl?: string; status?: string; deadlineDate?: string | null };
    const updated = await prisma.project.update({
      where: { id: existing.id },
      data: {
        title: body.title ?? existing.title,
        description: body.description !== undefined ? body.description : existing.description,
        repoUrl: body.repoUrl !== undefined ? sanitizeSafeUrl(body.repoUrl) : existing.repoUrl,
        status: body.status ?? existing.status,
        deadlineDate: body.deadlineDate !== undefined ? body.deadlineDate : existing.deadlineDate,
      },
    });
    return { project: updated };
  });

  app.post('/api/projects/:id/milestones', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const project = await prisma.project.findFirst({ where: { id, userId: user.id } });
    if (!project) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title: string; deliverable?: string; dueDate?: string };
    const count = await prisma.projectMilestone.count({ where: { projectId: project.id } });
    const milestone = await prisma.projectMilestone.create({
      data: {
        projectId: project.id,
        userId: user.id,
        title: body.title,
        deliverable: body.deliverable ?? null,
        dueDate: body.dueDate ?? null,
        sortOrder: count,
      },
    });
    return reply.status(201).send({ milestone });
  });

  app.patch('/api/milestones/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.projectMilestone.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { completed?: boolean; title?: string; deliverable?: string };
    const updated = await prisma.projectMilestone.update({
      where: { id: existing.id },
      data: {
        completed: body.completed !== undefined ? body.completed : existing.completed,
        title: body.title ?? existing.title,
        deliverable: body.deliverable ?? existing.deliverable,
      },
    });
    return { milestone: updated };
  });

  app.post('/api/projects/:id/issues', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const project = await prisma.project.findFirst({ where: { id, userId: user.id } });
    if (!project) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { kind?: string; title: string; url?: string; state?: string; notes?: string };
    const issue = await prisma.projectIssueLink.create({
      data: {
        projectId: project.id,
        userId: user.id,
        kind: body.kind ?? 'ISSUE',
        title: body.title,
        url: sanitizeSafeUrl(body.url),
        state: body.state ?? 'OPEN',
        notes: body.notes ?? null,
      },
    });
    return reply.status(201).send({ issue });
  });

  // =========================================================================
  // NOTIFICATIONS, PUSH, GLOBAL SEARCH, SETTINGS, EXPORT/IMPORT, OPTIONAL AI
  // =========================================================================
  app.get('/api/notifications', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id, dismissedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { notifications };
  });

  app.post('/api/notifications/:id/read', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.notification.update({ where: { id: existing.id }, data: { readAt: new Date() } });
    return { ok: true };
  });

  app.post('/api/notifications/:id/dismiss', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.notification.update({ where: { id: existing.id }, data: { dismissedAt: new Date() } });
    return { ok: true };
  });

  app.post('/api/notifications/read-all', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  });

  app.post('/api/push/subscribe', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { endpoint: string; keys: { p256dh: string; auth: string } };
    if (!body?.endpoint || !body?.keys?.p256dh || !body?.keys?.auth) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR' });
    }
    const sub = await prisma.deviceSubscription.upsert({
      where: { endpoint: body.endpoint },
      update: { userId: user.id, p256dh: body.keys.p256dh, auth: body.keys.auth, userAgent: req.headers['user-agent'] ?? null },
      create: { userId: user.id, endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth, userAgent: req.headers['user-agent'] ?? null },
    });
    await prisma.userSettings.update({ where: { userId: user.id }, data: { webPushEnabled: true } });
    return reply.status(201).send({ subscription: sub });
  });

  app.delete('/api/push/subscribe', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const body = (req.body as { endpoint?: string }) || {};
    if (body.endpoint) {
      await prisma.deviceSubscription.deleteMany({ where: { userId: user.id, endpoint: body.endpoint } });
    } else {
      await prisma.deviceSubscription.deleteMany({ where: { userId: user.id } });
    }
    await prisma.userSettings.update({ where: { userId: user.id }, data: { webPushEnabled: false } });
    return { ok: true };
  });

  app.get('/api/search', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = ((req.query as { q?: string }).q || '').trim();
    if (!q) return { tasks: [], topics: [], notes: [], labs: [], projects: [], decks: [] };

    const [tasks, topics, notes, labs, projects, decks] = await Promise.all([
      prisma.task.findMany({ where: { userId: user.id, deletedAt: null, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, status: true, kind: true } }),
      prisma.topic.findMany({ where: { userId: user.id, archived: false, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, subjectId: true } }),
      prisma.document.findMany({ where: { userId: user.id, archived: false, OR: [{ title: { contains: q, mode: 'insensitive' } }, { contentMd: { contains: q, mode: 'insensitive' } }] }, take: 6, select: { id: true, title: true, folder: true } }),
      prisma.practicalLab.findMany({ where: { userId: user.id, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, status: true } }),
      prisma.project.findMany({ where: { userId: user.id, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, status: true } }),
      prisma.reviewDeck.findMany({ where: { userId: user.id, title: { contains: q, mode: 'insensitive' } }, take: 6, select: { id: true, title: true, subjectName: true } }),
    ]);
    return { tasks, topics, notes, labs, projects, decks };
  });

  app.patch('/api/settings', { preHandler: requireAuth }, async (req) => {
    const { user, settings } = req.authCtx!;
    const body = req.body as Partial<{
      displayName: string;
      workspaceName: string;
      theme: string;
      timeZone: string;
      weekStartDay: number;
      weekdayTargetMinutes: number;
      sundayTargetMinutes: number;
      lightDayMinutes: number;
      weeklyGoalMinutes: number;
      pomodoroWorkMinutes: number;
      pomodoroBreakMinutes: number;
      autoRescheduleMissed: boolean;
      reviewIntervals: number[];
      reminderEnabled: boolean;
      quietHoursStart: string;
      quietHoursEnd: string;
      reducedMotion: boolean;
      allowRegistration: boolean;
      aiEnabled: boolean;
    }>;

    if (body.displayName && body.displayName.trim()) {
      await prisma.user.update({ where: { id: user.id }, data: { name: body.displayName.trim() } });
    }

    const updated = await prisma.userSettings.update({
      where: { userId: user.id },
      data: {
        workspaceName: body.workspaceName ?? settings.workspaceName,
        theme: body.theme ?? settings.theme,
        timeZone: body.timeZone ?? settings.timeZone,
        weekStartDay: body.weekStartDay ?? settings.weekStartDay,
        weekdayTargetMinutes: body.weekdayTargetMinutes ?? settings.weekdayTargetMinutes,
        sundayTargetMinutes: body.sundayTargetMinutes ?? settings.sundayTargetMinutes,
        lightDayMinutes: body.lightDayMinutes ?? settings.lightDayMinutes,
        weeklyGoalMinutes: body.weeklyGoalMinutes ?? settings.weeklyGoalMinutes,
        pomodoroWorkMinutes: body.pomodoroWorkMinutes ?? settings.pomodoroWorkMinutes,
        pomodoroBreakMinutes: body.pomodoroBreakMinutes ?? settings.pomodoroBreakMinutes,
        autoRescheduleMissed: body.autoRescheduleMissed ?? settings.autoRescheduleMissed,
        reviewIntervalsJson: body.reviewIntervals ? JSON.stringify(body.reviewIntervals) : settings.reviewIntervalsJson,
        reminderEnabled: body.reminderEnabled ?? settings.reminderEnabled,
        quietHoursStart: body.quietHoursStart ?? settings.quietHoursStart,
        quietHoursEnd: body.quietHoursEnd ?? settings.quietHoursEnd,
        reducedMotion: body.reducedMotion ?? settings.reducedMotion,
        // Only OWNER can change workspace registration policy
        allowRegistration: user.role === 'OWNER' && body.allowRegistration !== undefined ? body.allowRegistration : settings.allowRegistration,
        aiEnabled: body.aiEnabled ?? settings.aiEnabled,
      },
    });
    return { settings: updated };
  });

  app.get('/api/settings/jobs', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const jobs = await prisma.backgroundJob.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { jobs };
  });

  // Full private user workspace export (JSON)
  app.get('/api/export/workspace', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const [settings, roadmaps, tasks, occurrences, notes, labs, projects, decks, activityEvents] = await Promise.all([
      prisma.userSettings.findUnique({ where: { userId: user.id } }),
      prisma.roadmap.findMany({ where: { userId: user.id }, include: { subjects: { include: { topics: { include: { steps: true } } } } } }),
      prisma.task.findMany({ where: { userId: user.id, deletedAt: null }, include: { subtasks: true } }),
      prisma.scheduledOccurrence.findMany({ where: { userId: user.id } }),
      prisma.document.findMany({ where: { userId: user.id, archived: false } }),
      prisma.practicalLab.findMany({ where: { userId: user.id }, include: { attempts: true } }),
      prisma.project.findMany({ where: { userId: user.id }, include: { milestones: true, issueLinks: true } }),
      prisma.reviewDeck.findMany({ where: { userId: user.id }, include: { cards: true } }),
      prisma.activityEvent.findMany({ where: { userId: user.id } }),
    ]);

    reply.header('Content-Disposition', 'attachment; filename="studyos-workspace-export.json"');
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      ownerEmail: user.email,
      settings,
      roadmaps,
      tasks,
      occurrences,
      notes,
      labs,
      projects,
      decks,
      activityEvents,
    };
  });

  app.delete('/api/account', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { confirmEmail?: string };
    if (!body?.confirmEmail || body.confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
      return reply.status(400).send({ code: 'CONFIRMATION_REQUIRED', message: 'Enter your exact email address to confirm account deletion.' });
    }
    await prisma.user.delete({ where: { id: user.id } });
    return { ok: true, deleted: true };
  });

  // Optional AI Provider Interface (defaults OFF; preview redacted payload; never auto-commits)
  app.post('/api/ai/preview-context', { preHandler: requireAuth }, async (req) => {
    const body = req.body as { task?: string; contextText?: string };
    const redacted = redactSecrets(body?.contextText || '');
    return {
      providerConfigured: isAiProviderConfigured(),
      provider: env.AI_PROVIDER,
      redactedPayloadPreview: redacted,
      willAutoCommit: false,
      notice: isAiProviderConfigured()
        ? 'Review the redacted context above before sending. StudyOS will present any proposal as a diff for your approval.'
        : 'AI assistance is disabled or no API key is configured. All core StudyOS features (planner, spaced review, analytics, notes, labs) operate without AI.',
    };
  });

  app.post('/api/ai/assist', { preHandler: requireAuth }, async (req, reply) => {
    const { settings } = req.authCtx!;
    if (!settings.aiEnabled || !isAiProviderConfigured()) {
      return reply.status(503).send({
        code: 'AI_UNAVAILABLE',
        message: 'Optional AI assistance is disabled or not configured. Use the deterministic planner and local study bank instead.',
      });
    }
    const body = req.body as { mode: string; contextText: string; approvedSend: boolean };
    if (!body?.approvedSend) {
      return reply.status(400).send({ code: 'APPROVAL_REQUIRED', message: 'You must preview and explicitly approve sending context.' });
    }
    const sanitizedContext = redactSecrets(body.contextText || '').slice(0, 4000);
    // Call configured provider with strict timeout; always return untrusted proposal requiring user review
    try {
      let proposalText = '';
      if (env.AI_PROVIDER === 'openai') {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
          body: JSON.stringify({
            model: env.OPENAI_MODEL,
            messages: [
              { role: 'system', content: 'You are a DevOps study assistant. Return concise suggestions only. Never emit destructive commands.' },
              { role: 'user', content: `[Mode: ${body.mode}]\n${sanitizedContext}` },
            ],
            max_tokens: 600,
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`Provider returned ${res.status}`);
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        proposalText = json.choices?.[0]?.message?.content ?? '';
      } else if (env.AI_PROVIDER === 'gemini') {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `DevOps study assistant [Mode: ${body.mode}]:\n${sanitizedContext}` }] }],
            }),
            signal: AbortSignal.timeout(15000),
          }
        );
        if (!res.ok) throw new Error(`Provider returned ${res.status}`);
        const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        proposalText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      }
      return {
        untrustedProposal: true,
        applied: false,
        proposalText,
        sentPayload: sanitizedContext,
      };
    } catch (err) {
      return reply.status(502).send({
        code: 'AI_PROVIDER_ERROR',
        message: `AI provider request failed: ${(err as Error).message}. Core StudyOS tools remain unaffected.`,
      });
    }
  });
}
