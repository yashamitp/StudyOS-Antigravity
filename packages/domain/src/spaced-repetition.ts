import { addDaysToDateKey, type ReviewRating } from '@studyos/shared';

export const DEFAULT_REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const;

export interface CardScheduleState {
  stepIndex: number; // 0..intervals.length - 1
  dueDate: string; // YYYY-MM-DD in user's local timezone
  repetitions: number;
  lapses: number;
}

export interface RateCardResult {
  previous: CardScheduleState;
  next: CardScheduleState;
  intervalDays: number;
  retryInSession: boolean;
}

/**
 * Transparent spaced-repetition engine (Section 7.G):
 * - Default interval sequence: 1, 3, 7, 14, 30 days (editable).
 * - Start due 1 local day after completion (stepIndex 0).
 * - FORGOT: resets to step 0 (1 day) + in-session retry flag.
 * - DIFFICULT: moves back 1 step (min 0).
 * - PARTIAL: holds current step.
 * - EASY: advances 1 step (capped at last step, 30-day maintenance).
 * - MASTERED: advances 2 steps (capped at last step).
 * - Next due date is calculated from the actual local reviewDate.
 */
export function computeNextCardSchedule(
  current: CardScheduleState,
  rating: ReviewRating,
  reviewDate: string,
  intervals: readonly number[] = DEFAULT_REVIEW_INTERVALS
): RateCardResult {
  const safeIntervals = intervals.length > 0 ? intervals : DEFAULT_REVIEW_INTERVALS;
  const maxStep = safeIntervals.length - 1;
  const curStep = Math.max(0, Math.min(maxStep, current.stepIndex));

  let nextStep = curStep;
  let retryInSession = false;
  let lapses = current.lapses;

  switch (rating) {
    case 'FORGOT':
      nextStep = 0;
      retryInSession = true;
      lapses += 1;
      break;
    case 'DIFFICULT':
      nextStep = Math.max(0, curStep - 1);
      break;
    case 'PARTIAL':
      nextStep = curStep;
      break;
    case 'EASY':
      nextStep = Math.min(maxStep, curStep + 1);
      break;
    case 'MASTERED':
      nextStep = Math.min(maxStep, curStep + 2);
      break;
  }

  const intervalDays = safeIntervals[nextStep] ?? 1;
  const nextDueDate = addDaysToDateKey(reviewDate, intervalDays);

  return {
    previous: { ...current },
    next: {
      stepIndex: nextStep,
      dueDate: nextDueDate,
      repetitions: current.repetitions + 1,
      lapses,
    },
    intervalDays,
    retryInSession,
  };
}

export function initialScheduleAfterCompletion(completionLocalDate: string, intervals: readonly number[] = DEFAULT_REVIEW_INTERVALS): CardScheduleState {
  const firstInterval = intervals[0] ?? 1;
  return {
    stepIndex: 0,
    dueDate: addDaysToDateKey(completionLocalDate, firstInterval),
    repetitions: 0,
    lapses: 0,
  };
}
