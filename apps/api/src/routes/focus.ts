import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import { FinishFocusSchema, StartFocusSchema, formatMinutes12h, toLocalDateKey } from '@studyos/shared';
import {
  computeActiveSeconds,
  evaluateUnlockedAchievements,
  initialScheduleAfterCompletion,
  isAbnormallyLongSession,
  splitIntervalByLocalDay,
  xpForFocusSession,
  ACHIEVEMENTS,
  computeStreaks,
} from '@studyos/domain';
import { requireAuth } from '../middleware/requireAuth.js';
import { sanitizeRichText } from '../sanitize.js';

export async function registerFocusRoutes(app: FastifyInstance) {
  async function enrichSession(sessionId: string, userId: string, now: Date, timeZone: string) {
    const session = await prisma.focusSession.findFirst({
      where: { id: sessionId, userId },
      include: {
        segments: { orderBy: { startedAt: 'asc' } },
        subject: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true } },
        lab: { select: { id: true, title: true, environment: true, objective: true } },
        task: { select: { id: true, title: true, description: true } },
      },
    });
    if (!session) return null;

    const activeSegments = session.segments.filter((s) => s.kind === 'ACTIVE');
    const elapsedSeconds = computeActiveSeconds(activeSegments, now);
    const plannedSeconds = session.plannedMinutes * 60;
    const remainingSeconds = Math.max(0, plannedSeconds - elapsedSeconds);
    const abnormallyLong = session.status === 'RUNNING' && isAbnormallyLongSession(activeSegments, now);

    // Find "Up next" scheduled occurrence after this one today
    const todayKey = toLocalDateKey(now, timeZone);
    const todayOccs = await prisma.scheduledOccurrence.findMany({
      where: { userId, dateKey: todayKey, status: 'PLANNED' },
      orderBy: { startMinute: 'asc' },
    });
    const upNextOcc = todayOccs.find((o) => o.id !== session.occurrenceId && o.taskId !== session.taskId);

    return {
      ...session,
      checklist: JSON.parse(session.checklistJson || '[]') as Array<{ id: string; label: string; done: boolean }>,
      elapsedSeconds,
      elapsedMinutes: Math.floor(elapsedSeconds / 60),
      remainingSeconds,
      abnormallyLong,
      serverNowIso: now.toISOString(),
      upNext: upNextOcc
        ? {
            id: upNextOcc.id,
            title: upNextOcc.title,
            timeLabel: formatMinutes12h(upNextOcc.startMinute),
            kind: upNextOcc.kind,
          }
        : null,
    };
  }

  app.get('/api/focus/active', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const active = await prisma.focusSession.findFirst({
      where: { userId: user.id, activeUserLock: user.id },
      select: { id: true },
    });
    if (!active) return { session: null, serverNowIso: now.toISOString() };
    const enriched = await enrichSession(active.id, user.id, now, settings.timeZone);
    return { session: enriched, serverNowIso: now.toISOString() };
  });

  app.post('/api/focus/start', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const parsed = StartFocusSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;

    // Reopening a running/paused session MUST NOT create another one
    const existing = await prisma.focusSession.findFirst({
      where: { userId: user.id, activeUserLock: user.id },
    });
    if (existing) {
      const enriched = await enrichSession(existing.id, user.id, now, settings.timeZone);
      return { session: enriched, resumedExisting: true };
    }

    // Resolve optional linked task / occurrence / topic / lab with strict ownership
    let title = input.title || 'Focus session';
    let kind = input.kind;
    let plannedMinutes = input.plannedMinutes;
    let environment = input.environment ?? 'Ubuntu VM';
    let subjectId: string | null = null;
    let topicId: string | null = input.topicId ?? null;
    let labId: string | null = input.labId ?? null;
    let checklistJson = '[]';

    if (input.occurrenceId) {
      const occ = await prisma.scheduledOccurrence.findFirst({ where: { id: input.occurrenceId, userId: user.id } });
      if (occ) {
        title = input.title || occ.title;
        kind = occ.kind as typeof kind;
        plannedMinutes = input.plannedMinutes || occ.durationMinutes;
        subjectId = occ.subjectId;
        topicId = topicId ?? occ.topicId;
      }
    }
    if (input.taskId) {
      const task = await prisma.task.findFirst({ where: { id: input.taskId, userId: user.id } });
      if (task) {
        title = input.title || task.title;
        kind = task.kind as typeof kind;
        plannedMinutes = input.plannedMinutes || task.estimatedMinutes;
        environment = input.environment || task.environment || environment;
        subjectId = subjectId ?? task.subjectId;
        topicId = topicId ?? task.topicId;
      }
    }
    if (labId) {
      const lab = await prisma.practicalLab.findFirst({ where: { id: labId, userId: user.id } });
      if (lab) {
        title = input.title || lab.title;
        environment = lab.environment;
        subjectId = subjectId ?? lab.subjectId;
        topicId = topicId ?? lab.topicId;
        checklistJson = lab.checklistJson;
      }
    } else if (topicId) {
      const lab = await prisma.practicalLab.findFirst({ where: { topicId, userId: user.id } });
      if (lab) {
        labId = lab.id;
        environment = lab.environment;
        checklistJson = lab.checklistJson;
      }
    }

    if (checklistJson === '[]' && kind === 'LAB') {
      checklistJson = JSON.stringify([
        { id: 'c1', label: 'Prepare isolated lab environment', done: false },
        { id: 'c2', label: 'Execute primary lab commands', done: false },
        { id: 'c3', label: 'Verify expected output', done: false },
        { id: 'c4', label: 'Capture evidence and cleanup', done: false },
      ]);
    }

    try {
      const created = await prisma.focusSession.create({
        data: {
          userId: user.id,
          activeUserLock: user.id, // DB-level unique enforcement of 1 active session per user
          taskId: input.taskId ?? null,
          occurrenceId: input.occurrenceId ?? null,
          subjectId,
          topicId,
          labId,
          title,
          kind,
          mode: input.mode,
          environment,
          plannedMinutes,
          status: 'RUNNING',
          notificationsOff: true,
          checklistJson,
          startedAt: now,
          segments: {
            create: {
              kind: 'ACTIVE',
              startedAt: now,
              endedAt: null,
            },
          },
        },
      });
      const enriched = await enrichSession(created.id, user.id, now, settings.timeZone);
      return reply.status(201).send({ session: enriched, resumedExisting: false });
    } catch (err) {
      // Unique constraint race on activeUserLock -> return existing session safely
      const raceExisting = await prisma.focusSession.findFirst({
        where: { userId: user.id, activeUserLock: user.id },
      });
      if (raceExisting) {
        const enriched = await enrichSession(raceExisting.id, user.id, now, settings.timeZone);
        return { session: enriched, resumedExisting: true };
      }
      throw err;
    }
  });

  app.post('/api/focus/:id/pause', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const session = await prisma.focusSession.findFirst({
      where: { id, userId: user.id },
      include: { segments: true },
    });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });
    if (session.status === 'COMPLETED' || session.status === 'DISCARDED') {
      return reply.status(409).send({ code: 'SESSION_ENDED', message: 'Session already ended' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.focusSegment.updateMany({
        where: { sessionId: session.id, endedAt: null },
        data: { endedAt: now },
      });
      const updatedSegments = await tx.focusSegment.findMany({ where: { sessionId: session.id, kind: 'ACTIVE' } });
      const activeSeconds = computeActiveSeconds(updatedSegments, now);
      await tx.focusSession.update({
        where: { id: session.id },
        data: { status: 'PAUSED', activeSeconds },
      });
    });

    const enriched = await enrichSession(session.id, user.id, now, settings.timeZone);
    return { session: enriched };
  });

  app.post('/api/focus/:id/resume', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const session = await prisma.focusSession.findFirst({
      where: { id, userId: user.id },
      include: { segments: true },
    });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });
    if (session.status === 'COMPLETED' || session.status === 'DISCARDED') {
      return reply.status(409).send({ code: 'SESSION_ENDED' });
    }

    const hasOpenActive = session.segments.some((s) => s.kind === 'ACTIVE' && s.endedAt === null);
    if (!hasOpenActive) {
      await prisma.$transaction(async (tx) => {
        await tx.focusSegment.updateMany({
          where: { sessionId: session.id, endedAt: null },
          data: { endedAt: now },
        });
        await tx.focusSegment.create({
          data: { sessionId: session.id, kind: 'ACTIVE', startedAt: now, endedAt: null },
        });
        await tx.focusSession.update({
          where: { id: session.id },
          data: { status: 'RUNNING' },
        });
      });
    }

    const enriched = await enrichSession(session.id, user.id, now, settings.timeZone);
    return { session: enriched };
  });

  app.post('/api/focus/:id/break', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const session = await prisma.focusSession.findFirst({ where: { id, userId: user.id } });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });

    await prisma.$transaction(async (tx) => {
      await tx.focusSegment.updateMany({
        where: { sessionId: session.id, endedAt: null },
        data: { endedAt: now },
      });
      await tx.focusSegment.create({
        data: { sessionId: session.id, kind: 'BREAK', startedAt: now, endedAt: null },
      });
      await tx.focusSession.update({
        where: { id: session.id },
        data: { status: 'PAUSED' },
      });
    });

    const enriched = await enrichSession(session.id, user.id, now, settings.timeZone);
    return { session: enriched };
  });

  app.patch('/api/focus/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const session = await prisma.focusSession.findFirst({ where: { id, userId: user.id } });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });

    const body = req.body as {
      checklist?: Array<{ id: string; label: string; done: boolean }>;
      notesHtml?: string;
      notesText?: string;
      notificationsOff?: boolean;
      mode?: string;
    };

    const nextChecklistJson = body.checklist ? JSON.stringify(body.checklist) : session.checklistJson;
    await prisma.focusSession.update({
      where: { id: session.id },
      data: {
        checklistJson: nextChecklistJson,
        notesHtml: body.notesHtml !== undefined ? sanitizeRichText(body.notesHtml) : session.notesHtml,
        notesText: body.notesText !== undefined ? body.notesText : session.notesText,
        notificationsOff: body.notificationsOff !== undefined ? body.notificationsOff : session.notificationsOff,
        mode: body.mode ?? session.mode,
        version: { increment: 1 },
      },
    });

    if (session.labId && body.checklist) {
      await prisma.practicalLab.updateMany({
        where: { id: session.labId, userId: user.id },
        data: { checklistJson: nextChecklistJson },
      });
    }

    const enriched = await enrichSession(session.id, user.id, now, settings.timeZone);
    return { session: enriched, savedAt: now.toISOString() };
  });

  /**
   * Idempotent finish transaction (Section 7.E & Section 8).
   * Retrying with the same sessionId or idempotencyKey returns the exact same outcome
   * and NEVER double-counts study minutes, evidence, reviews, or XP.
   */
  app.post('/api/focus/:id/finish', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const parsed = FinishFocusSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;

    const session = await prisma.focusSession.findFirst({
      where: { id, userId: user.id },
      include: { segments: true, completionEvent: true },
    });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });

    // Already completed -> idempotent return
    if (session.completionEvent) {
      return {
        ok: true,
        idempotentReplay: true,
        completion: session.completionEvent,
        activeMinutes: session.completionEvent.activeMinutes,
        xpAwarded: session.completionEvent.xpAwarded,
        reviewCardId: session.completionEvent.reviewCardId,
      };
    }

    // Check explicit idempotencyKey
    if (input.idempotencyKey) {
      const existingByKey = await prisma.sessionCompletionEvent.findUnique({
        where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: input.idempotencyKey } },
      });
      if (existingByKey) {
        return {
          ok: true,
          idempotentReplay: true,
          completion: existingByKey,
          activeMinutes: existingByKey.activeMinutes,
          xpAwarded: existingByKey.xpAwarded,
          reviewCardId: existingByKey.reviewCardId,
        };
      }
    }

    if (input.discard) {
      await prisma.$transaction(async (tx) => {
        await tx.focusSegment.updateMany({ where: { sessionId: session.id, endedAt: null }, data: { endedAt: now } });
        await tx.focusSession.update({
          where: { id: session.id },
          data: { status: 'DISCARDED', activeUserLock: null, endedAt: now },
        });
      });
      return { ok: true, discarded: true };
    }

    const effectiveEnd = input.confirmedEndAt ? new Date(input.confirmedEndAt) : now;
    const tz = settings.timeZone;
    const todayKey = toLocalDateKey(effectiveEnd, tz);

    const outcome = await prisma.$transaction(async (tx) => {
      // Close any open segments at effectiveEnd
      await tx.focusSegment.updateMany({
        where: { sessionId: session.id, endedAt: null },
        data: { endedAt: effectiveEnd },
      });

      const allActiveSegments = await tx.focusSegment.findMany({
        where: { sessionId: session.id, kind: 'ACTIVE' },
        orderBy: { startedAt: 'asc' },
      });

      const activeSeconds = computeActiveSeconds(allActiveSegments, effectiveEnd);
      const activeMinutes = Math.max(1, Math.round(activeSeconds / 60));

      await tx.focusSession.update({
        where: { id: session.id },
        data: {
          status: 'COMPLETED',
          activeUserLock: null,
          activeSeconds,
          endedAt: effectiveEnd,
          learnedSummary: input.learnedSummary ?? null,
          labResult: input.labResult ?? null,
          blockers: input.blockers ?? null,
          confidence: input.confidence,
          evidenceText: input.evidenceText ?? null,
          nextSteps: input.nextSteps ?? null,
        },
      });

      // Split active intervals across local midnight boundaries and persist ActivityEvents
      const subject = session.subjectId
        ? await tx.subject.findUnique({ where: { id: session.subjectId }, select: { title: true } })
        : null;

      const byDaySeconds = new Map<string, number>();
      for (const seg of allActiveSegments) {
        const slices = splitIntervalByLocalDay(seg.startedAt, seg.endedAt ?? effectiveEnd, tz);
        for (const sl of slices) {
          byDaySeconds.set(sl.dateKey, (byDaySeconds.get(sl.dateKey) ?? 0) + sl.seconds);
        }
      }

      if (byDaySeconds.size === 0) {
        byDaySeconds.set(todayKey, activeMinutes * 60);
      }

      for (const [dk, secs] of byDaySeconds.entries()) {
        const mins = Math.max(1, Math.round(secs / 60));
        await tx.activityEvent.create({
          data: {
            userId: user.id,
            dateKey: dk,
            kind: session.kind,
            minutes: mins,
            subjectId: session.subjectId,
            subjectName: subject?.title ?? null,
            topicId: session.topicId,
            sessionId: session.id,
            labId: session.labId,
            taskId: session.taskId,
            summary: session.title,
          },
        });
      }

      // Persist session note into Knowledge Base if user wrote notes
      if (session.notesText.trim().length > 0 || (input.learnedSummary && input.learnedSummary.trim().length > 0)) {
        const docTitle = `${session.title} — session notes`;
        const html = session.notesHtml || `<p>${(input.learnedSummary || session.notesText).replace(/\n/g, '<br/>')}</p>`;
        const doc = await tx.document.create({
          data: {
            userId: user.id,
            title: docTitle,
            folder: subject?.title ?? 'Sessions',
            contentHtml: sanitizeRichText(html),
            contentMd: session.notesText || input.learnedSummary || '',
            subjectId: session.subjectId,
            topicId: session.topicId,
            taskId: session.taskId,
            labId: session.labId,
          },
        });
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            userId: user.id,
            version: 1,
            title: doc.title,
            contentHtml: doc.contentHtml,
            contentMd: doc.contentMd,
          },
        });
      }

      // Update linked occurrence & task
      if (session.occurrenceId) {
        await tx.scheduledOccurrence.updateMany({
          where: { id: session.occurrenceId, userId: user.id },
          data: {
            status: 'COMPLETED',
            actualMinutes: { increment: activeMinutes },
            completedAt: effectiveEnd,
          },
        });
      }

      if (session.taskId) {
        await tx.task.updateMany({
          where: { id: session.taskId, userId: user.id },
          data: { status: 'DONE', completedAt: effectiveEnd },
        });
      }

      // Update linked practical lab & topic evidence
      const isLabVerified = input.labResult === 'VERIFIED' || (session.kind === 'LAB' && Boolean(input.evidenceText?.trim()));
      if (session.labId) {
        const attemptCount = await tx.labAttempt.count({ where: { labId: session.labId } });
        await tx.labAttempt.create({
          data: {
            labId: session.labId,
            userId: user.id,
            attemptNumber: attemptCount + 1,
            status: input.labResult ?? (isLabVerified ? 'VERIFIED' : 'RUNNING'),
            checklistJson: session.checklistJson,
            outputsText: input.evidenceText ?? '',
            observedErrors: input.blockers ?? '',
            verification: input.learnedSummary ?? '',
            durationMinutes: activeMinutes,
            startedAt: session.startedAt,
            endedAt: effectiveEnd,
          },
        });
        await tx.practicalLab.update({
          where: { id: session.labId },
          data: {
            status: input.labResult ?? (isLabVerified ? 'VERIFIED' : 'RUNNING'),
            timeSpentMinutes: { increment: activeMinutes },
            outputsText: input.evidenceText ?? undefined,
            lessonsLearned: input.learnedSummary ?? undefined,
            verifiedAt: isLabVerified ? effectiveEnd : undefined,
          },
        });
      }

      if (session.topicId) {
        if (session.kind === 'LESSON') {
          await tx.topic.update({ where: { id: session.topicId }, data: { watchedCompleted: true } });
          await tx.topicStep.updateMany({
            where: { topicId: session.topicId, kind: 'LESSON' },
            data: { completed: true, completedAt: effectiveEnd },
          });
        }
        if (isLabVerified) {
          await tx.completionEvidence.create({
            data: {
              topicId: session.topicId,
              userId: user.id,
              kind: 'PRACTICAL',
              summary: input.learnedSummary || `Completed ${session.title} lab`,
              outputText: input.evidenceText ?? null,
              verified: true,
            },
          });
          await tx.topic.update({ where: { id: session.topicId }, data: { practicalVerified: true } });
          await tx.topicStep.updateMany({
            where: { topicId: session.topicId, kind: 'LAB' },
            data: { completed: true, completedAt: effectiveEnd },
          });
        }
      }

      // Schedule initial 1-day spaced review card if requested
      let reviewCardId: string | null = null;
      if (input.scheduleReview) {
        const intervals = JSON.parse(settings.reviewIntervalsJson || '[1,3,7,14,30]') as number[];
        const initSched = initialScheduleAfterCompletion(todayKey, intervals);
        const deckTitle = subject?.title ? `${subject.title} review` : 'Session reviews';
        let deck = await tx.reviewDeck.findFirst({ where: { userId: user.id, title: deckTitle } });
        if (!deck) {
          deck = await tx.reviewDeck.create({
            data: {
              userId: user.id,
              subjectId: session.subjectId,
              title: deckTitle,
              subjectName: subject?.title ?? 'General',
              icon: 'terminal',
              colorTone: 'g',
            },
          });
        }
        const card = await tx.reviewCard.create({
          data: {
            deckId: deck.id,
            userId: user.id,
            sourceTopicId: session.topicId,
            front: `Recall key commands and verification steps for: ${session.title}`,
            back: input.learnedSummary || input.evidenceText || session.notesText || `Practiced ${session.title}`,
            stepIndex: initSched.stepIndex,
            dueDate: initSched.dueDate,
          },
        });
        reviewCardId = card.id;
      }

      // Per-event deduplicated XP ledger entry
      const xpAwarded = xpForFocusSession(activeMinutes, isLabVerified);
      await tx.xpLedgerEntry.upsert({
        where: { userId_eventKey: { userId: user.id, eventKey: `session:${session.id}` } },
        update: {},
        create: {
          userId: user.id,
          eventKey: `session:${session.id}`,
          deltaXp: xpAwarded,
          reason: `Completed ${activeMinutes}m ${session.kind.toLowerCase()}: ${session.title}`,
        },
      });

      const completion = await tx.sessionCompletionEvent.create({
        data: {
          sessionId: session.id,
          userId: user.id,
          idempotencyKey: input.idempotencyKey ?? null,
          activeMinutes,
          xpAwarded,
          reviewCardId,
          completedAt: effectiveEnd,
        },
      });

      // Evaluate achievements idempotently
      const [completedSessions, allEvents, resolvedErrors, verifiedLabs] = await Promise.all([
        tx.sessionCompletionEvent.count({ where: { userId: user.id } }),
        tx.activityEvent.findMany({ where: { userId: user.id }, select: { dateKey: true, minutes: true } }),
        tx.troubleshootingEntry.count({ where: { userId: user.id, verified: true } }),
        tx.practicalLab.count({ where: { userId: user.id, status: 'VERIFIED' } }),
      ]);
      const dayMap = new Map<string, number>();
      let totalMinutes = 0;
      for (const e of allEvents) {
        dayMap.set(e.dateKey, (dayMap.get(e.dateKey) ?? 0) + e.minutes);
        totalMinutes += e.minutes;
      }
      const streaks = computeStreaks(dayMap, todayKey);
      const unlockedCodes = evaluateUnlockedAchievements({
        completedSessions,
        longestStreak: streaks.longestStreak,
        linuxComplete: false,
        resolvedErrors,
        verifiedLabs,
        totalMinutes,
      });

      for (const code of unlockedCodes) {
        const existingAch = await tx.userAchievement.findUnique({
          where: { userId_code: { userId: user.id, code } },
        });
        if (!existingAch) {
          await tx.userAchievement.create({ data: { userId: user.id, code } });
          const def = ACHIEVEMENTS.find((a) => a.code === code);
          if (def) {
            await tx.xpLedgerEntry.upsert({
              where: { userId_eventKey: { userId: user.id, eventKey: `achievement:${code}` } },
              update: {},
              create: { userId: user.id, eventKey: `achievement:${code}`, deltaXp: def.xpBonus, reason: `Achievement unlocked: ${def.title}` },
            });
          }
        }
      }

      return { completion, activeMinutes, xpAwarded, reviewCardId };
    });

    return { ok: true, idempotentReplay: false, ...outcome };
  });

  app.post('/api/focus/:id/discard', { preHandler: requireAuth }, async (req, reply) => {
    const { user, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const session = await prisma.focusSession.findFirst({ where: { id, userId: user.id } });
    if (!session) return reply.status(404).send({ code: 'NOT_FOUND' });

    await prisma.$transaction(async (tx) => {
      await tx.focusSegment.updateMany({ where: { sessionId: session.id, endedAt: null }, data: { endedAt: now } });
      await tx.focusSession.update({
        where: { id: session.id },
        data: { status: 'DISCARDED', activeUserLock: null, endedAt: now },
      });
    });

    return { ok: true, discarded: true };
  });
}
