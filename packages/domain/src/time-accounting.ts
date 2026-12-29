import {
  addDaysToDateKey,
  endOfLocalDayUtc,
  toLocalDateKey,
} from '@studyos/shared';

export interface ActiveSegment {
  startedAt: Date;
  endedAt: Date | null; // null if currently running
}

export interface LocalDaySlice {
  dateKey: string; // YYYY-MM-DD in user's timezone
  seconds: number;
  minutes: number;
}

/**
 * Merge overlapping active intervals so concurrent tabs, duplicate resume events,
 * or retries can never double-count study time.
 */
export function mergeActiveSegments(
  segments: ActiveSegment[],
  now: Date
): Array<{ startMs: number; endMs: number }> {
  const normalized = segments
    .map((s) => ({
      startMs: s.startedAt.getTime(),
      endMs: (s.endedAt ?? now).getTime(),
    }))
    .filter((s) => Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && s.endMs > s.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  const merged: Array<{ startMs: number; endMs: number }> = [];
  for (const seg of normalized) {
    const last = merged[merged.length - 1];
    if (!last || seg.startMs > last.endMs) {
      merged.push({ ...seg });
    } else if (seg.endMs > last.endMs) {
      last.endMs = seg.endMs;
    }
  }
  return merged;
}

/**
 * Derive exact elapsed active seconds from segments (excluding paused time and overlaps).
 */
export function computeActiveSeconds(segments: ActiveSegment[], now: Date): number {
  const merged = mergeActiveSegments(segments, now);
  let totalMs = 0;
  for (const m of merged) {
    totalMs += m.endMs - m.startMs;
  }
  return Math.max(0, Math.round(totalMs / 1000));
}

/**
 * Split a UTC interval across local midnight boundaries in an IANA timezone.
 * Correctly handles Asia/Kolkata (+05:30) and DST transitions (23h / 25h days).
 */
export function splitIntervalByLocalDay(
  startUtc: Date,
  endUtc: Date,
  timeZone: string
): LocalDaySlice[] {
  const startMs = startUtc.getTime();
  const endMs = endUtc.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }

  const slices: LocalDaySlice[] = [];
  let cursorMs = startMs;
  let guard = 0;

  while (cursorMs < endMs && guard < 400) {
    guard += 1;
    const dateKey = toLocalDateKey(new Date(cursorMs), timeZone);
    const nextDayStartMs = endOfLocalDayUtc(dateKey, timeZone).getTime();
    const sliceEndMs = Math.min(endMs, nextDayStartMs > cursorMs ? nextDayStartMs : endMs);
    const seconds = Math.max(0, Math.round((sliceEndMs - cursorMs) / 1000));
    if (seconds > 0) {
      slices.push({
        dateKey,
        seconds,
        minutes: seconds / 60,
      });
    }
    if (sliceEndMs <= cursorMs) {
      // Safety advance for exotic edge cases
      const nextKey = addDaysToDateKey(dateKey, 1);
      cursorMs = endOfLocalDayUtc(nextKey, timeZone).getTime();
    } else {
      cursorMs = sliceEndMs;
    }
  }

  return slices;
}

/**
 * Aggregate a list of active segments (plus optional manual corrections) into per-local-day minutes.
 */
export function aggregateSegmentsByLocalDay(
  segments: ActiveSegment[],
  now: Date,
  timeZone: string
): Map<string, number> {
  const merged = mergeActiveSegments(segments, now);
  const byDay = new Map<string, number>();

  for (const m of merged) {
    const slices = splitIntervalByLocalDay(new Date(m.startMs), new Date(m.endMs), timeZone);
    for (const sl of slices) {
      byDay.set(sl.dateKey, (byDay.get(sl.dateKey) ?? 0) + sl.seconds);
    }
  }

  const minutesMap = new Map<string, number>();
  for (const [k, secs] of byDay.entries()) {
    minutesMap.set(k, Math.round(secs / 60));
  }
  return minutesMap;
}

/**
 * Detect abnormally long open sessions (default > 4 hours active without pause)
 * so UI can prompt the user to confirm actual finish time.
 */
export function isAbnormallyLongSession(
  segments: ActiveSegment[],
  now: Date,
  thresholdMinutes = 240
): boolean {
  const activeSeconds = computeActiveSeconds(segments, now);
  return activeSeconds >= thresholdMinutes * 60;
}
