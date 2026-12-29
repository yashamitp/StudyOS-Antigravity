/**
 * Timezone-safe local date arithmetic using Intl.DateTimeFormat.
 * Never truncates UTC ISO strings to determine a user's local calendar day.
 */

export interface LocalDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  weekday: number; // 0=Mon .. 6=Sun (ISO Monday-first)
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

export function getLocalParts(instant: Date, timeZone: string): LocalDateParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(instant);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const hourVal = Number(map['hour'] ?? '0');
  return {
    year: Number(map['year']),
    month: Number(map['month']),
    day: Number(map['day']),
    hour: hourVal === 24 ? 0 : hourVal,
    minute: Number(map['minute']),
    second: Number(map['second']),
    weekday: WEEKDAY_MAP[map['weekday'] ?? 'Mon'] ?? 0,
  };
}

/** Returns YYYY-MM-DD in the given IANA timezone. */
export function toLocalDateKey(instant: Date, timeZone: string): string {
  const p = getLocalParts(instant, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  return { year: y ?? 2026, month: m ?? 1, day: d ?? 1 };
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function diffDateKeys(startKey: string, endKey: string): number {
  const a = parseDateKey(startKey);
  const b = parseDateKey(endKey);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/** ISO weekday for a YYYY-MM-DD date key: 0=Monday .. 6=Sunday */
export function getWeekdayForDateKey(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  return (dow + 6) % 7;
}

/** Returns Monday YYYY-MM-DD of the ISO week containing dateKey */
export function getMondayDateKey(dateKey: string): string {
  const wd = getWeekdayForDateKey(dateKey);
  return addDaysToDateKey(dateKey, -wd);
}

/** ISO week number (1..53) for a YYYY-MM-DD date key */
export function getIsoWeekNumber(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  const target = new Date(Date.UTC(year, month - 1, day));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  return 1 + Math.round(diff / (7 * 86_400_000));
}

/**
 * Convert a local wall time (YYYY-MM-DD + minutes from midnight) in an IANA timezone to a UTC Date.
 * Correctly handles DST transitions using two-pass offset convergence.
 */
export function localWallTimeToUtc(dateKey: string, minutesFromMidnight: number, timeZone: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  const hours = Math.floor(minutesFromMidnight / 60);
  const mins = minutesFromMidnight % 60;
  const guessUtc = Date.UTC(year, month - 1, day, hours, mins, 0, 0);

  const refine = (utcMs: number): number => {
    const p = getLocalParts(new Date(utcMs), timeZone);
    const actualAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const desiredAsUtc = Date.UTC(year, month - 1, day, hours, mins, 0, 0);
    return utcMs + (desiredAsUtc - actualAsUtc);
  };

  const pass1 = refine(guessUtc);
  const pass2 = refine(pass1);
  return new Date(pass2);
}

/** Get the local start-of-day (00:00:00) UTC instant for a YYYY-MM-DD dateKey in timeZone */
export function startOfLocalDayUtc(dateKey: string, timeZone: string): Date {
  return localWallTimeToUtc(dateKey, 0, timeZone);
}

/** Get the local end-of-day (next day 00:00:00) UTC instant */
export function endOfLocalDayUtc(dateKey: string, timeZone: string): Date {
  return localWallTimeToUtc(addDaysToDateKey(dateKey, 1), 0, timeZone);
}

/** Format duration in minutes as "5h 00m", "34h", "45m", etc. */
export function formatHoursMinutes(totalMinutes: number, opts?: { padMinutes?: boolean; omitZeroMinutes?: boolean }): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0 && opts?.omitZeroMinutes) return `${h}h`;
  const mStr = opts?.padMinutes ? String(m).padStart(2, '0') : String(m);
  return `${h}h ${mStr}m`;
}

/** Format wall minutes (e.g. 1200 -> "8:00 PM") */
export function formatMinutes12h(minutesFromMidnight: number): string {
  const norm = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatMinutesShort(minutesFromMidnight: number): string {
  const norm = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

export function getTimeGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getTimeZoneAbbrev(instant: Date, timeZone: string): string {
  if (timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta') return 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(instant);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

export function formatLongLocalDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(dt);
  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(dt);
  return `${weekday}, ${day} ${monthName} ${year}`;
}

export function formatShortDayMonth(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(dt);
  return `${day} ${monthShort}`;
}
