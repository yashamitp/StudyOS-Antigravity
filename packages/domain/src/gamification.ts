export interface AchievementDefinition {
  code: string;
  title: string;
  description: string;
  xpBonus: number;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { code: 'FIRST_SESSION', title: 'First focus session', description: 'Complete your first recorded study session', xpBonus: 50 },
  { code: 'STREAK_7', title: '7-day streak', description: 'Study on 7 consecutive local days', xpBonus: 100 },
  { code: 'STREAK_30', title: '30-day streak', description: 'Study on 30 consecutive local days', xpBonus: 300 },
  { code: 'LINUX_FUNDAMENTALS', title: 'Linux fundamentals', description: 'Complete all required Linux fundamentals topics', xpBonus: 150 },
  { code: 'RESOLVED_10_ERRORS', title: '10 resolved errors', description: 'Document and resolve 10 practical troubleshooting errors', xpBonus: 150 },
  { code: 'LABS_20', title: '20 completed labs', description: 'Verify 20 hands-on practical labs', xpBonus: 250 },
  { code: 'HOURS_100', title: '100 study hours', description: 'Log 100 cumulative hours of focused study', xpBonus: 400 },
] as const;

export function calculateLevelFromXp(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safe = Math.max(0, Math.floor(totalXp));
  const perLevel = 250;
  const level = Math.floor(safe / perLevel) + 1;
  const currentLevelXp = safe % perLevel;
  return {
    level,
    currentLevelXp,
    nextLevelXp: perLevel,
    progressPercent: Math.round((currentLevelXp / perLevel) * 100),
  };
}

export function xpForFocusSession(activeMinutes: number, isLabVerified: boolean): number {
  const base = Math.max(5, Math.min(120, Math.round(activeMinutes)));
  return base + (isLabVerified ? 25 : 0);
}

export function evaluateUnlockedAchievements(metrics: {
  completedSessions: number;
  longestStreak: number;
  linuxComplete: boolean;
  resolvedErrors: number;
  verifiedLabs: number;
  totalMinutes: number;
}): string[] {
  const unlocked: string[] = [];
  if (metrics.completedSessions >= 1) unlocked.push('FIRST_SESSION');
  if (metrics.longestStreak >= 7) unlocked.push('STREAK_7');
  if (metrics.longestStreak >= 30) unlocked.push('STREAK_30');
  if (metrics.linuxComplete) unlocked.push('LINUX_FUNDAMENTALS');
  if (metrics.resolvedErrors >= 10) unlocked.push('RESOLVED_10_ERRORS');
  if (metrics.verifiedLabs >= 20) unlocked.push('LABS_20');
  if (metrics.totalMinutes >= 6000) unlocked.push('HOURS_100');
  return unlocked;
}
