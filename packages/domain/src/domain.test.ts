import { describe, expect, it } from 'vitest';
import {
  computeActiveSeconds,
  computeAnalyticsWindow,
  computeCompletionForecast,
  computeNextCardSchedule,
  computeStreaks,
  evaluateUnlockedAchievements,
  getDefaultStudyWindowsForShift,
  getHeatmapBucket,
  getPriorEqualWindow,
  initialScheduleAfterCompletion,
  isAbnormallyLongSession,
  normalizeShiftToDayBlocks,
  planDailySchedule,
  proposeShiftChangeImpact,
  splitIntervalByLocalDay,
  wouldCreateCycle,
} from './index.js';

describe('Deterministic Shift-Aware Planner (zero AI)', () => {
  it('acceptance example: 30m available, 10m review, indivisible 45m lab, eligible 20m reading -> schedules review & reading, leaves lab pending with reason; later 60m window schedules lab', () => {
    const candidates = [
      {
        id: 'rev-1',
        title: 'Subnet masks review',
        kind: 'REVIEW' as const,
        estimatedMinutes: 10,
        splittable: false,
        minBlockMinutes: 10,
        priority: 'MEDIUM' as const,
        isOverdueReview: true,
        createdAt: '2026-12-10T00:00:00Z',
      },
      {
        id: 'lab-1',
        title: 'Linux file permissions lab',
        kind: 'LAB' as const,
        estimatedMinutes: 45,
        splittable: false,
        minBlockMinutes: 45,
        priority: 'HIGH' as const,
        createdAt: '2026-12-11T00:00:00Z',
      },
      {
        id: 'read-1',
        title: 'Read permission strings',
        kind: 'LESSON' as const,
        estimatedMinutes: 20,
        splittable: false,
        minBlockMinutes: 15,
        priority: 'MEDIUM' as const,
        createdAt: '2026-12-12T00:00:00Z',
      },
    ];

    const res30 = planDailySchedule({
      date: '2026-12-17',
      budgetMinutes: 30,
      windows: [{ startMinute: 20 * 60, endMinute: 20 * 60 + 30 }],
      fixedBlocks: [],
      candidates,
    });

    expect(res30.proposed.map((p) => p.taskId)).toEqual(['rev-1', 'read-1']);
    expect(res30.plannedMinutes).toBe(30);
    expect(res30.unscheduled).toHaveLength(1);
    expect(res30.unscheduled[0]?.taskId).toBe('lab-1');
    expect(res30.unscheduled[0]?.reason).toMatch(/45m/i);

    const res60 = planDailySchedule({
      date: '2026-12-18',
      budgetMinutes: 60,
      windows: [{ startMinute: 20 * 60, endMinute: 21 * 60 }],
      fixedBlocks: [],
      candidates: [candidates[1]!],
    });
    expect(res60.proposed.map((p) => p.taskId)).toEqual(['lab-1']);
    expect(res60.plannedMinutes).toBe(45);
  });

  it('excludes completed and dependency-blocked tasks and splits only splittable tasks', () => {
    const res = planDailySchedule({
      date: '2026-12-17',
      budgetMinutes: 90,
      windows: [{ startMinute: 1200, endMinute: 1230 }, { startMinute: 1260, endMinute: 1290 }],
      fixedBlocks: [],
      completedTaskIds: new Set(['done-1']),
      candidates: [
        { id: 'done-1', title: 'Done', kind: 'LESSON', estimatedMinutes: 15, splittable: false, minBlockMinutes: 15, priority: 'HIGH', completed: true, createdAt: '2026-12-01T00:00:00Z' },
        { id: 'blocked-1', title: 'Blocked', kind: 'LAB', estimatedMinutes: 30, splittable: false, minBlockMinutes: 15, priority: 'URGENT', dependencyIds: ['missing-dep'], createdAt: '2026-12-02T00:00:00Z' },
        { id: 'split-1', title: 'Splittable docs', kind: 'NOTES', estimatedMinutes: 50, splittable: true, minBlockMinutes: 20, priority: 'MEDIUM', createdAt: '2026-12-03T00:00:00Z' },
      ],
    });

    expect(res.proposed.filter((p) => p.taskId === 'split-1')).toHaveLength(2);
    expect(res.plannedMinutes).toBe(50);
    expect(res.unscheduled.some((u) => u.taskId === 'blocked-1')).toBe(true);
  });

  it('handles cross-midnight night shift and preserves pinned exam while moving flexible work', () => {
    const blocked = normalizeShiftToDayBlocks(22 * 60, 6 * 60, 0, 60);
    expect(blocked).toHaveLength(2);
    expect(blocked[0]?.startMinute).toBe(22 * 60);
    expect(blocked[1]?.endMinute).toBe(7 * 60);

    const impact = proposeShiftChangeImpact({
      date: '2026-12-17',
      newShift: 'NIGHT',
      newWindows: getDefaultStudyWindowsForShift('NIGHT'), // 16:00-17:00
      newBlockedWork: blocked,
      occurrences: [
        { id: 'exam', taskId: null, title: 'Pinned certification exam', kind: 'REVIEW', startMinute: 19 * 60, durationMinutes: 60, pinned: true, completed: false, isFixedCommitment: true },
        { id: 'flex-lab', taskId: 't1', title: 'Flexible lab', kind: 'LAB', startMinute: 20 * 60, durationMinutes: 45, pinned: false, completed: false, isFixedCommitment: false },
      ],
    });

    expect(impact.kept.map((k) => k.occurrenceId)).toEqual(['exam']);
    expect(impact.moved).toHaveLength(1);
    expect(impact.moved[0]?.newStartMinute).toBe(16 * 60);
    expect(impact.conflicts).toHaveLength(0);
  });
});

describe('Time Accounting & Timezone Midnight Split', () => {
  it('excludes paused gaps and merges overlapping intervals without double-counting', () => {
    const t0 = new Date('2026-12-17T14:30:00Z'); // 20:00 IST
    const t18 = new Date('2026-12-17T14:48:00Z'); // 18m active
    const t23 = new Date('2026-12-17T14:53:00Z'); // 5m paused
    const t50 = new Date('2026-12-17T15:20:00Z'); // 27m active -> 45m total
    const overlapDup = { startedAt: new Date('2026-12-17T14:35:00Z'), endedAt: new Date('2026-12-17T14:45:00Z') };

    const secs = computeActiveSeconds(
      [
        { startedAt: t0, endedAt: t18 },
        overlapDup,
        { startedAt: t23, endedAt: t50 },
      ],
      t50
    );
    expect(secs).toBe(45 * 60);
    expect(isAbnormallyLongSession([{ startedAt: t0, endedAt: t50 }], t50)).toBe(false);
    expect(isAbnormallyLongSession([{ startedAt: t0, endedAt: new Date('2026-12-17T19:00:00Z') }], new Date('2026-12-17T19:00:00Z'))).toBe(true);
  });

  it('splits intervals crossing local midnight accurately in Asia/Kolkata (+05:30) and DST timezone (America/New_York)', () => {
    // 2026-12-17 23:30 IST = 2026-12-17T18:00:00Z -> 2026-12-18 00:30 IST = 2026-12-17T19:00:00Z
    const slicesIst = splitIntervalByLocalDay(
      new Date('2026-12-17T18:00:00Z'),
      new Date('2026-12-17T19:00:00Z'),
      'Asia/Kolkata'
    );
    expect(slicesIst).toHaveLength(2);
    expect(slicesIst[0]?.dateKey).toBe('2026-12-17');
    expect(slicesIst[0]?.seconds).toBe(1800);
    expect(slicesIst[1]?.dateKey).toBe('2026-12-18');
    expect(slicesIst[1]?.seconds).toBe(1800);

    // Spring-forward DST day in America/New_York (2026-03-08)
    const slicesNy = splitIntervalByLocalDay(
      new Date('2026-03-08T04:30:00Z'), // 23:30 EST on Mar 7
      new Date('2026-03-08T05:30:00Z'), // 00:30 EST on Mar 8
      'America/New_York'
    );
    expect(slicesNy).toHaveLength(2);
    expect(slicesNy[0]?.dateKey).toBe('2026-03-07');
    expect(slicesNy[1]?.dateKey).toBe('2026-03-08');
  });
});

describe('Spaced Repetition (1, 3, 7, 14, 30 days)', () => {
  it('implements all 5 ratings, caps at 30d maintenance, and triggers retry on FORGOT', () => {
    const init = initialScheduleAfterCompletion('2026-12-17');
    expect(init.dueDate).toBe('2026-12-18');
    expect(init.stepIndex).toBe(0);

    const easy = computeNextCardSchedule(init, 'EASY', '2026-12-18');
    expect(easy.next.stepIndex).toBe(1);
    expect(easy.intervalDays).toBe(3);
    expect(easy.next.dueDate).toBe('2026-12-21');

    const mastered = computeNextCardSchedule(easy.next, 'MASTERED', '2026-12-21');
    expect(mastered.next.stepIndex).toBe(3);
    expect(mastered.intervalDays).toBe(14);

    const capped = computeNextCardSchedule(mastered.next, 'MASTERED', '2027-01-04');
    expect(capped.next.stepIndex).toBe(4);
    expect(capped.intervalDays).toBe(30);

    const partial = computeNextCardSchedule(capped.next, 'PARTIAL', '2027-02-03');
    expect(partial.next.stepIndex).toBe(4);

    const difficult = computeNextCardSchedule(partial.next, 'DIFFICULT', '2027-03-05');
    expect(difficult.next.stepIndex).toBe(3);

    const forgot = computeNextCardSchedule(difficult.next, 'FORGOT', '2027-03-19');
    expect(forgot.next.stepIndex).toBe(0);
    expect(forgot.intervalDays).toBe(1);
    expect(forgot.retryInSession).toBe(true);
    expect(forgot.next.lapses).toBe(1);
  });
});

describe('Analytics, Streaks, Dependencies, Forecasts & Gamification', () => {
  it('computes streaks (yesterday stands until today ends) and equal prior window', () => {
    const map = new Map<string, number>([
      ['2026-12-14', 90],
      ['2026-12-15', 75],
      ['2026-12-16', 105],
    ]);
    // Today (Dec 17) has 0 minutes so far -> streak from yesterday still stands at 3
    expect(computeStreaks(map, '2026-12-17').currentStreak).toBe(3);

    const prior = getPriorEqualWindow('2026-11-20', '2026-12-17');
    expect(prior.dayCount).toBe(28);
    expect(prior.startDate).toBe('2026-10-23');
    expect(prior.endDate).toBe('2026-11-19');

    const summary = computeAnalyticsWindow({
      startDate: '2026-11-20',
      endDate: '2026-12-17',
      minutesByDay: map,
      minutesByActivity: { LAB: 120, LESSON: 120 },
    });
    expect(summary.totalMinutes).toBe(270);
    expect(summary.activeDays).toBe(3);
    expect(summary.practicalSharePercent).toBe(50);
    expect(getHeatmapBucket(0)).toBe(0);
    expect(getHeatmapBucket(30)).toBe(1);
    expect(getHeatmapBucket(60)).toBe(2);
    expect(getHeatmapBucket(90)).toBe(3);
    expect(getHeatmapBucket(105)).toBe(4);
  });

  it('detects dependency cycles and computes pace-based forecasts only when valid', () => {
    const nodes = [
      { id: 'A', dependencyIds: ['B'] },
      { id: 'B', dependencyIds: ['C'] },
      { id: 'C', dependencyIds: [] },
    ];
    expect(wouldCreateCycle(nodes, 'C', 'A')).toBe(true);
    expect(wouldCreateCycle(nodes, 'A', 'A')).toBe(true);
    expect(wouldCreateCycle(nodes, 'A', 'C')).toBe(false);

    expect(computeCompletionForecast({ todayKey: '2026-12-17', remainingMinutes: 0, recentWindowMinutes: 100, recentWindowDays: 10 })).toBeNull();
    expect(computeCompletionForecast({ todayKey: '2026-12-17', remainingMinutes: 600, recentWindowMinutes: 0, recentWindowDays: 10 })).toBeNull();
    const fc = computeCompletionForecast({ todayKey: '2026-12-17', remainingMinutes: 600, recentWindowMinutes: 600, recentWindowDays: 10 });
    expect(fc?.estimatedDaysRemaining).toBe(10);
    expect(fc?.projectedCompletionDate).toBe('2026-12-27');

    const unlocked = evaluateUnlockedAchievements({
      completedSessions: 1,
      longestStreak: 7,
      linuxComplete: true,
      resolvedErrors: 10,
      verifiedLabs: 20,
      totalMinutes: 6000,
    });
    expect(unlocked).toEqual(['FIRST_SESSION', 'STREAK_7', 'LINUX_FUNDAMENTALS', 'RESOLVED_10_ERRORS', 'LABS_20', 'HOURS_100']);
  });
});
