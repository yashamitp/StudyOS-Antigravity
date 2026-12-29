import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import {
  addDaysToDateKey,
  formatLongLocalDate,
  formatMinutes12h,
  getLocalParts,
  getMondayDateKey,
  getTimeGreeting,
  toLocalDateKey,
} from '@studyos/shared';
import { buildWeeklyReport, computeStreaks, getHeatmapBucket } from '@studyos/domain';
import { requireAuth } from '../middleware/requireAuth.js';

export async function registerDashboardRoutes(app: FastifyInstance) {
  app.get('/api/dashboard', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const tz = settings.timeZone;
    const localParts = getLocalParts(now, tz);
    const todayKey = toLocalDateKey(now, tz);
    const mondayKey = getMondayDateKey(todayKey);
    const sundayKey = addDaysToDateKey(mondayKey, 6);

    // 53-column Monday-first heatmap ending on the Sunday of this week (or ending at today's week)
    // Match reference: ends in Dec 2026 (week of todayKey), starting 52 weeks prior Monday
    const heatmapStart = addDaysToDateKey(mondayKey, -52 * 7); // 52 weeks before this Monday = 364 days + up to 7 days = 371 max

    const [
      datedShift,
      todayOccurrences,
      weekOccurrences,
      activityEvents,
      dueCards,
      activeFocus,
      overdueTasksCount,
      unfinishedLabsCount,
      upcomingExams,
    ] = await Promise.all([
      prisma.datedShift.findUnique({ where: { userId_dateKey: { userId: user.id, dateKey: todayKey } } }),
      prisma.scheduledOccurrence.findMany({
        where: { userId: user.id, dateKey: todayKey, status: { not: 'CANCELLED' } },
        include: { task: { select: { id: true, title: true, description: true, status: true, environment: true, topicId: true } } },
        orderBy: [{ startMinute: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.scheduledOccurrence.findMany({
        where: { userId: user.id, dateKey: { gte: mondayKey, lte: sundayKey }, status: { not: 'CANCELLED' } },
      }),
      prisma.activityEvent.findMany({
        where: { userId: user.id, dateKey: { gte: heatmapStart, lte: todayKey } },
        select: { dateKey: true, minutes: true, kind: true, subjectName: true },
      }),
      prisma.reviewCard.findMany({
        where: {
          userId: user.id,
          dueDate: { lte: todayKey },
          OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: todayKey } }],
        },
        include: { deck: true },
      }),
      prisma.focusSession.findFirst({
        where: { userId: user.id, activeUserLock: user.id },
        select: { id: true, title: true, kind: true, plannedMinutes: true, status: true, taskId: true, occurrenceId: true, topicId: true, labId: true, environment: true },
      }),
      prisma.task.count({
        where: {
          userId: user.id,
          deletedAt: null,
          status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] },
          dueDate: { lt: todayKey },
        },
      }),
      prisma.practicalLab.count({
        where: { userId: user.id, status: { in: ['PLANNED', 'RUNNING', 'BLOCKED', 'FAILED'] } },
      }),
      prisma.availabilityException.findMany({
        where: { userId: user.id, kind: 'EXAM', dateKey: { gte: todayKey } },
        orderBy: { dateKey: 'asc' },
        take: 3,
      }),
    ]);

    // Aggregate minutes by day
    const minutesByDay = new Map<string, number>();
    for (const ev of activityEvents) {
      minutesByDay.set(ev.dateKey, (minutesByDay.get(ev.dateKey) ?? 0) + ev.minutes);
    }

    const streaks = computeStreaks(minutesByDay, todayKey);

    // Build 7-day weekly chart (Mon..Sun)
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekDays = dayLabels.map((label, idx) => {
      const dk = addDaysToDateKey(mondayKey, idx);
      const loggedMinutes = minutesByDay.get(dk) ?? 0;
      const plannedMinutes = weekOccurrences
        .filter((o) => o.dateKey === dk)
        .reduce((s, o) => s + o.durationMinutes, 0);
      return {
        label,
        dateKey: dk,
        loggedMinutes,
        plannedMinutes,
        isToday: dk === todayKey,
      };
    });

    const weekLoggedMinutes = weekDays.reduce((s, d) => s + d.loggedMinutes, 0);
    const weekGoalMinutes = settings.weeklyGoalMinutes || 660;
    const todayPlannedMinutes =
      todayOccurrences.reduce((s, o) => s + o.durationMinutes, 0) ||
      (localParts.weekday === 6 ? settings.sundayTargetMinutes : settings.weekdayTargetMinutes);

    // Up next item: active focus session OR first incomplete occurrence today OR first open task
    const firstIncompleteOcc = todayOccurrences.find((o) => o.status !== 'COMPLETED');
    let upNext: {
      eyebrow: string;
      title: string;
      subtitle: string;
      minutes: number;
      kind: string;
      taskId: string | null;
      occurrenceId: string | null;
      topicId: string | null;
      labId: string | null;
      environment: string | null;
      isRunning: boolean;
      activeSessionId: string | null;
    } | null = null;

    if (activeFocus) {
      upNext = {
        eyebrow: `IN PROGRESS / ${activeFocus.kind === 'LAB' ? 'LINUX LAB' : activeFocus.kind}`,
        title: activeFocus.title,
        subtitle: activeFocus.environment ? `Resume your active session on ${activeFocus.environment}.` : 'Resume your active focus session.',
        minutes: activeFocus.plannedMinutes,
        kind: activeFocus.kind,
        taskId: activeFocus.taskId,
        occurrenceId: activeFocus.occurrenceId,
        topicId: activeFocus.topicId,
        labId: activeFocus.labId,
        environment: activeFocus.environment,
        isRunning: true,
        activeSessionId: activeFocus.id,
      };
    } else if (firstIncompleteOcc) {
      const subj = firstIncompleteOcc.subjectId
        ? await prisma.subject.findUnique({ where: { id: firstIncompleteOcc.subjectId }, select: { title: true } })
        : null;
      const kindLabel = firstIncompleteOcc.kind === 'LAB' ? 'LAB' : firstIncompleteOcc.kind;
      const eyebrowSubject = subj ? `${subj.title.toUpperCase()} ${kindLabel}` : kindLabel;
      upNext = {
        eyebrow: `UP NEXT / ${eyebrowSubject}`,
        title: firstIncompleteOcc.task?.title ?? firstIncompleteOcc.title,
        subtitle: firstIncompleteOcc.task?.description ?? `Scheduled for ${formatMinutes12h(firstIncompleteOcc.startMinute)}.`,
        minutes: firstIncompleteOcc.durationMinutes,
        kind: firstIncompleteOcc.kind,
        taskId: firstIncompleteOcc.taskId,
        occurrenceId: firstIncompleteOcc.id,
        topicId: firstIncompleteOcc.topicId,
        labId: null,
        environment: firstIncompleteOcc.task?.environment ?? 'Ubuntu VM',
        isRunning: false,
        activeSessionId: null,
      };
    }

    // Group due cards by deck
    const deckMap = new Map<
      string,
      { id: string; title: string; subjectName: string; icon: string; colorTone: string; dueCount: number }
    >();
    for (const c of dueCards) {
      const existing = deckMap.get(c.deckId);
      if (existing) {
        existing.dueCount += 1;
      } else {
        deckMap.set(c.deckId, {
          id: c.deck.id,
          title: c.deck.title,
          subjectName: c.deck.subjectName,
          icon: c.deck.icon,
          colorTone: c.deck.colorTone,
          dueCount: 1,
        });
      }
    }
    const dueDecks = Array.from(deckMap.values());

    // Build 53-column heatmap array from heatmapStart through todayKey (368 days on Thursday Dec 17)
    const heatmapCells: Array<{ dateKey: string; minutes: number; level: 0 | 1 | 2 | 3 | 4 }> = [];
    let cursor = heatmapStart;
    let guard = 0;
    while (cursor <= todayKey && guard < 375) {
      guard += 1;
      const mins = minutesByDay.get(cursor) ?? 0;
      heatmapCells.push({
        dateKey: cursor,
        minutes: mins,
        level: getHeatmapBucket(mins),
      });
      cursor = addDaysToDateKey(cursor, 1);
    }

    const firstName = user.name.trim().split(/\s+/)[0] || user.name;
    const shiftLabel = datedShift?.label ?? (datedShift?.kind === 'DAY_OFF' ? 'Day off' : 'Morning shift');
    const shiftDisplay = shiftLabel.toLowerCase().includes('shift') || shiftLabel.toLowerCase().includes('off')
      ? shiftLabel
      : `${shiftLabel} shift`;

    const weeklyReport = buildWeeklyReport({
      weekStart: mondayKey,
      weekEnd: sundayKey,
      targetMinutes: weekGoalMinutes,
      achievedMinutes: weekLoggedMinutes,
      carryoverTasks: overdueTasksCount,
      overdueReviews: dueDecks.length,
      labsCompleted: activityEvents.filter((e) => e.dateKey >= mondayKey && e.kind === 'LAB').length,
    });

    return {
      greeting: `${getTimeGreeting(localParts.hour)}, ${firstName}`,
      localDateKey: todayKey,
      formattedDate: formatLongLocalDate(todayKey),
      shift: {
        kind: datedShift?.kind ?? 'MORNING',
        label: shiftDisplay,
      },
      todayPlannedMinutes,
      upNext,
      weeklyGoal: {
        loggedMinutes: weekLoggedMinutes,
        goalMinutes: weekGoalMinutes,
        days: weekDays,
      },
      todayPlan: {
        doneCount: todayOccurrences.filter((o) => o.status === 'COMPLETED').length,
        totalCount: todayOccurrences.length,
        items: todayOccurrences.map((o) => ({
          id: o.id,
          taskId: o.taskId,
          timeLabel: formatMinutes12h(o.startMinute),
          startMinute: o.startMinute,
          title: o.task?.title ?? o.title,
          kind: o.kind,
          minutes: o.durationMinutes,
          completed: o.status === 'COMPLETED',
          isNext: firstIncompleteOcc?.id === o.id,
        })),
      },
      dueDecks,
      heatmap: {
        streakDays: streaks.currentStreak,
        longestStreak: streaks.longestStreak,
        startDate: heatmapStart,
        endDate: todayKey,
        cells: heatmapCells,
      },
      quickSummary: {
        overdueTasksCount,
        unfinishedLabsCount,
        upcomingExams,
        weeklyReport,
      },
    };
  });

  app.get('/api/dashboard/day/:dateKey', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const { dateKey } = req.params as { dateKey: string };
    const [events, occurrences] = await Promise.all([
      prisma.activityEvent.findMany({
        where: { userId: user.id, dateKey },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.scheduledOccurrence.findMany({
        where: { userId: user.id, dateKey },
        orderBy: { startMinute: 'asc' },
      }),
    ]);
    const totalMinutes = events.reduce((s, e) => s + e.minutes, 0);
    const subjects = Array.from(new Set(events.map((e) => e.subjectName).filter(Boolean)));
    const labsCount = events.filter((e) => e.kind === 'LAB').length;
    return { dateKey, totalMinutes, subjects, labsCount, events, occurrences };
  });
}
