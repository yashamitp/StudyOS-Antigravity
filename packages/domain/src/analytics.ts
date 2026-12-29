import { addDaysToDateKey, diffDateKeys, type ActivityKind } from '@studyos/shared';

export interface DailyStudyPoint {
  dateKey: string; // YYYY-MM-DD
  minutes: number;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
}

/**
 * Active day = >= 1 minute of recorded learning.
 * Current streak lets yesterday's streak stand until today ends.
 */
export function computeStreaks(
  minutesByDay: Map<string, number>,
  todayKey: string
): StreakStats {
  const activeDates = Array.from(minutesByDay.entries())
    .filter(([, mins]) => mins >= 1)
    .map(([dateKey]) => dateKey)
    .sort();

  const activeSet = new Set(activeDates);

  // Current streak: anchor at today if active, else yesterday if active
  let currentStreak = 0;
  let anchor = todayKey;
  if (!activeSet.has(todayKey)) {
    const yesterday = addDaysToDateKey(todayKey, -1);
    if (activeSet.has(yesterday)) {
      anchor = yesterday;
    } else {
      anchor = '';
    }
  }
  if (anchor) {
    let cursor = anchor;
    while (activeSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }
  }

  // Longest streak across all history
  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of activeDates) {
    if (prev && diffDateKeys(prev, d) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = d;
  }

  return {
    currentStreak,
    longestStreak,
    activeDays: activeDates.length,
  };
}

/**
 * Map daily study minutes to heatmap bucket 0..4 using bounds [0, 30, 60, 90] (default).
 */
export function getHeatmapBucket(
  minutes: number,
  upperBounds: readonly [number, number, number, number] = [0, 30, 60, 90]
): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= upperBounds[0]) return 0;
  if (minutes <= upperBounds[1]) return 1;
  if (minutes <= upperBounds[2]) return 2;
  if (minutes <= upperBounds[3]) return 3;
  return 4;
}

export interface AnalyticsWindowSummary {
  startDate: string;
  endDate: string;
  dayCount: number;
  totalMinutes: number;
  activeDays: number;
  allDayAverageMinutes: number | null;
  activeDayAverageMinutes: number | null;
  dailySeries: DailyStudyPoint[];
  byActivity: Record<ActivityKind, number>;
  practicalSharePercent: number | null;
}

/**
 * Compute equal-day analytics summary from persisted day/activity records.
 * Computes proportions before rounding and returns null for unavailable denominators.
 */
export function computeAnalyticsWindow(params: {
  startDate: string;
  endDate: string;
  minutesByDay: Map<string, number>;
  minutesByActivity: Partial<Record<ActivityKind, number>>;
}): AnalyticsWindowSummary {
  const dayCount = Math.max(1, diffDateKeys(params.startDate, params.endDate) + 1);
  const dailySeries: DailyStudyPoint[] = [];
  let totalMinutes = 0;
  let activeDays = 0;

  for (let i = 0; i < dayCount; i++) {
    const d = addDaysToDateKey(params.startDate, i);
    const m = Math.max(0, Math.round(params.minutesByDay.get(d) ?? 0));
    dailySeries.push({ dateKey: d, minutes: m });
    totalMinutes += m;
    if (m >= 1) activeDays += 1;
  }

  const byActivity: Record<ActivityKind, number> = {
    LAB: Math.max(0, Math.round(params.minutesByActivity.LAB ?? 0)),
    LESSON: Math.max(0, Math.round(params.minutesByActivity.LESSON ?? 0)),
    REVIEW: Math.max(0, Math.round(params.minutesByActivity.REVIEW ?? 0)),
    NOTES: Math.max(0, Math.round(params.minutesByActivity.NOTES ?? 0)),
  };

  const activitySum = byActivity.LAB + byActivity.LESSON + byActivity.REVIEW + byActivity.NOTES;
  const denom = activitySum > 0 ? activitySum : totalMinutes;
  const practicalSharePercent = denom > 0 ? (byActivity.LAB / denom) * 100 : null;

  return {
    startDate: params.startDate,
    endDate: params.endDate,
    dayCount,
    totalMinutes,
    activeDays,
    allDayAverageMinutes: dayCount > 0 ? totalMinutes / dayCount : null,
    activeDayAverageMinutes: activeDays > 0 ? totalMinutes / activeDays : null,
    dailySeries,
    byActivity,
    practicalSharePercent,
  };
}

/**
 * Compute prior-period date bounds with the exact same number of days.
 */
export function getPriorEqualWindow(startDate: string, endDate: string): { startDate: string; endDate: string; dayCount: number } {
  const dayCount = Math.max(1, diffDateKeys(startDate, endDate) + 1);
  const priorEnd = addDaysToDateKey(startDate, -1);
  const priorStart = addDaysToDateKey(priorEnd, -(dayCount - 1));
  return { startDate: priorStart, endDate: priorEnd, dayCount };
}

export interface CompletionForecast {
  estimatedDaysRemaining: number;
  projectedCompletionDate: string;
  paceMinutesPerDay: number;
  remainingMinutes: number;
  assumption: string;
}

/**
 * Provide a completion forecast ONLY when both a positive pace and positive remaining estimate exist.
 */
export function computeCompletionForecast(params: {
  todayKey: string;
  remainingMinutes: number;
  recentWindowMinutes: number;
  recentWindowDays: number;
}): CompletionForecast | null {
  if (params.remainingMinutes <= 0 || params.recentWindowMinutes <= 0 || params.recentWindowDays <= 0) {
    return null;
  }
  const paceMinutesPerDay = params.recentWindowMinutes / params.recentWindowDays;
  if (paceMinutesPerDay <= 0) return null;

  const estimatedDaysRemaining = Math.ceil(params.remainingMinutes / paceMinutesPerDay);
  const projectedCompletionDate = addDaysToDateKey(params.todayKey, estimatedDaysRemaining);
  return {
    estimatedDaysRemaining,
    projectedCompletionDate,
    paceMinutesPerDay: Math.round(paceMinutesPerDay * 10) / 10,
    remainingMinutes: params.remainingMinutes,
    assumption: `Based on ${Math.round(paceMinutesPerDay)} min/day average over the last ${params.recentWindowDays} days`,
  };
}

export interface WeeklyReportSummary {
  weekStart: string;
  weekEnd: string;
  targetMinutes: number;
  achievedMinutes: number;
  remainingMinutes: number;
  carryoverTasks: number;
  overdueReviews: number;
  recommendation: string;
}

export function buildWeeklyReport(params: {
  weekStart: string;
  weekEnd: string;
  targetMinutes: number;
  achievedMinutes: number;
  carryoverTasks: number;
  overdueReviews: number;
  labsCompleted: number;
}): WeeklyReportSummary {
  const remainingMinutes = Math.max(0, params.targetMinutes - params.achievedMinutes);
  let recommendation = 'Pace is on track for this week. Keep protecting your next scheduled practical lab.';
  if (params.overdueReviews > 0) {
    recommendation = `Clear ${params.overdueReviews} overdue review deck${params.overdueReviews > 1 ? 's' : ''} in a 15-minute warm-up before starting new lessons.`;
  } else if (remainingMinutes > 120) {
    recommendation = `You have ${Math.round(remainingMinutes / 60 * 10) / 10}h remaining this week. Schedule one focused 45m lab on your next day off rather than overbooking shift days.`;
  } else if (params.labsCompleted === 0 && params.achievedMinutes > 60) {
    recommendation = 'Most of your time went to reading/videos. Reserve your next 45-minute slot for a verified hands-on lab.';
  } else if (params.carryoverTasks > 2) {
    recommendation = `You have ${params.carryoverTasks} carryover tasks. Archive or split non-essential work so today's plan stays realistic.`;
  }

  return {
    weekStart: params.weekStart,
    weekEnd: params.weekEnd,
    targetMinutes: params.targetMinutes,
    achievedMinutes: params.achievedMinutes,
    remainingMinutes,
    carryoverTasks: params.carryoverTasks,
    overdueReviews: params.overdueReviews,
    recommendation,
  };
}
