import type { ActivityKind, Priority, ShiftKind } from '@studyos/shared';

export interface TimeWindow {
  startMinute: number; // 0..1439
  endMinute: number; // 1..1440
  isUserEdited?: boolean;
  label?: string;
}

export interface FixedBlock {
  id: string;
  title: string;
  startMinute: number;
  endMinute: number;
  pinned?: boolean;
  isFixedCommitment?: boolean;
}

export interface PlanCandidate {
  id: string;
  title: string;
  kind: ActivityKind;
  estimatedMinutes: number;
  remainingMinutes?: number;
  splittable: boolean;
  minBlockMinutes: number;
  priority: Priority;
  dueDate?: string | null;
  isOverdueReview?: boolean;
  isHardDeadline?: boolean;
  inProgress?: boolean;
  completed?: boolean;
  blocked?: boolean;
  createdAt: string; // ISO string for deterministic tie-breaking
  dependencyIds?: string[];
}

export interface ProposedPlanItem {
  taskId: string;
  title: string;
  kind: ActivityKind;
  startMinute: number;
  durationMinutes: number;
  isSplit: boolean;
  reason: string;
}

export interface UnscheduledItem {
  taskId: string;
  title: string;
  kind: ActivityKind;
  remainingMinutes: number;
  reason: string;
}

export interface PlanPreviewResult {
  date: string;
  budgetMinutes: number;
  plannedMinutes: number;
  availableWindows: TimeWindow[];
  proposed: ProposedPlanItem[];
  unscheduled: UnscheduledItem[];
  breaks: Array<{ startMinute: number; durationMinutes: number; label: string }>;
}

const PRIORITY_WEIGHT: Record<Priority, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Default shift-aware study windows per spec Section 7.B:
 * - Morning shift: 8:00-9:30 PM (1200..1290)
 * - Evening shift: 9:00-10:30 AM (540..630)
 * - Night shift:   4:00-5:00 PM (960..1020)
 * - Day off:       5:00-7:30 PM (1020..1170) configurable 2-3h
 */
export function getDefaultStudyWindowsForShift(shift: ShiftKind, dayOffMinutes = 150): TimeWindow[] {
  switch (shift) {
    case 'MORNING':
      return [{ startMinute: 20 * 60, endMinute: 21 * 60 + 30, label: 'After morning shift' }];
    case 'EVENING':
      return [{ startMinute: 9 * 60, endMinute: 10 * 60 + 30, label: 'Before evening shift' }];
    case 'NIGHT':
      return [{ startMinute: 16 * 60, endMinute: 17 * 60, label: 'Before night shift' }];
    case 'DAY_OFF': {
      const clamped = Math.max(120, Math.min(180, dayOffMinutes));
      return [{ startMinute: 17 * 60, endMinute: 17 * 60 + clamped, label: 'Day off window' }];
    }
    case 'WEEK_OFF':
      return [{ startMinute: 10 * 60, endMinute: 12 * 60, label: 'Week off light window' }];
    case 'TRAVEL':
      return [{ startMinute: 19 * 60, endMinute: 19 * 60 + 45, label: 'Travel light window' }];
    case 'CUSTOM':
    default:
      return [{ startMinute: 19 * 60, endMinute: 20 * 60 + 30, label: 'Custom study window' }];
  }
}

/**
 * Subtract fixed/pinned blocks (work shift, sleep, breaks, pinned events) from available windows.
 * Handles blocks crossing midnight if normalized to [0..1440] segments.
 */
export function subtractFixedBlocks(windows: TimeWindow[], fixed: FixedBlock[]): TimeWindow[] {
  let slots: TimeWindow[] = windows
    .map((w) => ({
      ...w,
      startMinute: Math.max(0, Math.min(1440, w.startMinute)),
      endMinute: Math.max(0, Math.min(1440, w.endMinute)),
    }))
    .filter((w) => w.endMinute > w.startMinute)
    .sort((a, b) => a.startMinute - b.startMinute);

  for (const blk of fixed) {
    const bStart = Math.max(0, Math.min(1440, blk.startMinute));
    const bEnd = Math.max(0, Math.min(1440, blk.endMinute));
    if (bEnd <= bStart) continue;

    const next: TimeWindow[] = [];
    for (const s of slots) {
      if (bEnd <= s.startMinute || bStart >= s.endMinute) {
        next.push(s);
      } else {
        if (bStart > s.startMinute) {
          next.push({ ...s, endMinute: bStart });
        }
        if (bEnd < s.endMinute) {
          next.push({ ...s, startMinute: bEnd });
        }
      }
    }
    slots = next;
  }

  return slots.sort((a, b) => a.startMinute - b.startMinute);
}

/**
 * Convert a shift period (which may cross midnight, e.g. 22:00-06:00) into today's blocked intervals.
 */
export function normalizeShiftToDayBlocks(
  workStartMin: number,
  workEndMin: number,
  protectedRestBeforeMin = 0,
  protectedRestAfterMin = 0
): FixedBlock[] {
  const blocks: FixedBlock[] = [];
  if (workEndMin > workStartMin) {
    const start = Math.max(0, workStartMin - protectedRestBeforeMin);
    const end = Math.min(1440, workEndMin + protectedRestAfterMin);
    blocks.push({ id: 'shift-work', title: 'Work shift', startMinute: start, endMinute: end, isFixedCommitment: true });
  } else {
    // Cross-midnight shift (e.g. 22:00 -> 06:00)
    blocks.push({
      id: 'shift-work-late',
      title: 'Work shift (night)',
      startMinute: Math.max(0, workStartMin - protectedRestBeforeMin),
      endMinute: 1440,
      isFixedCommitment: true,
    });
    blocks.push({
      id: 'shift-work-early',
      title: 'Work shift & recovery',
      startMinute: 0,
      endMinute: Math.min(1440, workEndMin + protectedRestAfterMin),
      isFixedCommitment: true,
    });
  }
  return blocks;
}

function compareCandidates(a: PlanCandidate, b: PlanCandidate, date: string, lowEnergy: boolean): number {
  // 1. Overdue reviews first
  const aRev = a.isOverdueReview ? 1 : 0;
  const bRev = b.isOverdueReview ? 1 : 0;
  if (aRev !== bRev) return bRev - aRev;

  // 2. Hard deadlines next (earlier due date wins)
  const aHard = a.isHardDeadline ? 1 : 0;
  const bHard = b.isHardDeadline ? 1 : 0;
  if (aHard !== bHard) return bHard - aHard;
  if (aHard && bHard && a.dueDate !== b.dueDate) {
    return (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99');
  }

  // 3. In-progress topics
  const aProg = a.inProgress ? 1 : 0;
  const bProg = b.inProgress ? 1 : 0;
  if (aProg !== bProg) return bProg - aProg;

  // 4. Practical work (LAB) prioritized on normal days; lighter work prioritized on low-energy days
  if (lowEnergy) {
    const lightScore = (k: ActivityKind) => (k === 'REVIEW' ? 3 : k === 'NOTES' ? 2 : k === 'LESSON' ? 1 : 0);
    const diff = lightScore(b.kind) - lightScore(a.kind);
    if (diff !== 0) return diff;
  } else {
    const aLab = a.kind === 'LAB' ? 1 : 0;
    const bLab = b.kind === 'LAB' ? 1 : 0;
    if (aLab !== bLab) return bLab - aLab;
  }

  // 5. Explicit due date urgency (due on or before planning date)
  const aDueSoon = a.dueDate && a.dueDate <= date ? 1 : 0;
  const bDueSoon = b.dueDate && b.dueDate <= date ? 1 : 0;
  if (aDueSoon !== bDueSoon) return bDueSoon - aDueSoon;

  // 6. Priority
  const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  if (pDiff !== 0) return pDiff;

  // 7. Age (older createdAt first)
  const ageDiff = a.createdAt.localeCompare(b.createdAt);
  if (ageDiff !== 0) return ageDiff;

  // 8. Duration (shorter fits first)
  const durA = a.remainingMinutes ?? a.estimatedMinutes;
  const durB = b.remainingMinutes ?? b.estimatedMinutes;
  if (durA !== durB) return durA - durB;

  // 9. Deterministic ID tie-break
  return a.id.localeCompare(b.id);
}

function buildReason(c: PlanCandidate, lowEnergy: boolean): string {
  if (c.isOverdueReview) return 'Overdue spaced review';
  if (c.isHardDeadline) return `Hard deadline${c.dueDate ? ` (${c.dueDate})` : ''}`;
  if (c.inProgress) return 'Continue in-progress topic';
  if (lowEnergy && c.kind !== 'LAB') return 'Fits low-energy light session';
  if (c.kind === 'LAB') return 'Hands-on practical priority';
  return `${c.priority.toLowerCase()} priority ${c.kind.toLowerCase()}`;
}

export interface PlanDailyInput {
  date: string;
  budgetMinutes: number;
  lowEnergy?: boolean;
  windows: TimeWindow[];
  fixedBlocks: FixedBlock[];
  candidates: PlanCandidate[];
  completedTaskIds?: Set<string>;
  insertBreaksAfterMinutes?: number; // e.g., 60 -> 5 min break
}

/**
 * Deterministic shift-aware study planner (zero AI required).
 * Never overbooks a day, respects minBlockMinutes, splits only splittable tasks,
 * and explains why any unscheduled candidate could not fit.
 */
export function planDailySchedule(input: PlanDailyInput): PlanPreviewResult {
  const lowEnergy = Boolean(input.lowEnergy);
  const effectiveBudget = lowEnergy ? Math.min(input.budgetMinutes, 45) : input.budgetMinutes;
  const freeSlots = subtractFixedBlocks(input.windows, input.fixedBlocks).map((w) => ({ ...w }));
  const completedIds = input.completedTaskIds ?? new Set<string>();

  const eligible: PlanCandidate[] = [];
  const unscheduled: UnscheduledItem[] = [];

  for (const c of input.candidates) {
    if (c.completed) continue;
    const rem = c.remainingMinutes ?? c.estimatedMinutes;
    if (rem <= 0) continue;

    const unresolvedDep = (c.dependencyIds ?? []).some((depId) => !completedIds.has(depId));
    if (c.blocked || unresolvedDep) {
      unscheduled.push({
        taskId: c.id,
        title: c.title,
        kind: c.kind,
        remainingMinutes: rem,
        reason: unresolvedDep ? 'Blocked by incomplete dependency' : 'Task is marked blocked',
      });
      continue;
    }
    eligible.push(c);
  }

  eligible.sort((a, b) => compareCandidates(a, b, input.date, lowEnergy));

  const proposed: ProposedPlanItem[] = [];
  const breaks: Array<{ startMinute: number; durationMinutes: number; label: string }> = [];
  let remainingBudget = effectiveBudget;
  const breakThreshold = input.insertBreaksAfterMinutes ?? 90;
  let consecutiveMinutes = 0;

  for (const c of eligible) {
    let needed = c.remainingMinutes ?? c.estimatedMinutes;
    if (remainingBudget <= 0) {
      unscheduled.push({
        taskId: c.id,
        title: c.title,
        kind: c.kind,
        remainingMinutes: needed,
        reason: 'Daily study budget reached',
      });
      continue;
    }

    const largestSlot = freeSlots.reduce((max, s) => Math.max(max, s.endMinute - s.startMinute), 0);

    if (!c.splittable) {
      // Must fit atomically in one slot AND within remainingBudget
      if (needed > remainingBudget) {
        unscheduled.push({
          taskId: c.id,
          title: c.title,
          kind: c.kind,
          remainingMinutes: needed,
          reason: `Indivisible ${needed}m ${c.kind.toLowerCase()} exceeds remaining ${remainingBudget}m budget`,
        });
        continue;
      }
      const slotIdx = freeSlots.findIndex((s) => s.endMinute - s.startMinute >= needed);
      if (slotIdx === -1) {
        unscheduled.push({
          taskId: c.id,
          title: c.title,
          kind: c.kind,
          remainingMinutes: needed,
          reason: `Indivisible ${needed}m ${c.kind.toLowerCase()} exceeds largest free window (${largestSlot}m)`,
        });
        continue;
      }
      const slot = freeSlots[slotIdx]!;
      proposed.push({
        taskId: c.id,
        title: c.title,
        kind: c.kind,
        startMinute: slot.startMinute,
        durationMinutes: needed,
        isSplit: false,
        reason: buildReason(c, lowEnergy),
      });
      slot.startMinute += needed;
      remainingBudget -= needed;
      consecutiveMinutes += needed;
      if (consecutiveMinutes >= breakThreshold && slot.endMinute - slot.startMinute >= 10 && remainingBudget > 0) {
        breaks.push({ startMinute: slot.startMinute, durationMinutes: 5, label: 'Short break' });
        slot.startMinute += 5;
        consecutiveMinutes = 0;
      }
    } else {
      // Splittable task: allocate across slots respecting minBlockMinutes
      const minBlock = Math.max(5, Math.min(c.minBlockMinutes || 15, needed));
      let allocated = 0;
      for (const slot of freeSlots) {
        if (needed <= 0 || remainingBudget < minBlock) break;
        const slotLen = slot.endMinute - slot.startMinute;
        if (slotLen < minBlock) continue;
        const take = Math.min(needed, slotLen, remainingBudget);
        if (take < minBlock) continue;
        proposed.push({
          taskId: c.id,
          title: c.title,
          kind: c.kind,
          startMinute: slot.startMinute,
          durationMinutes: take,
          isSplit: take < (c.remainingMinutes ?? c.estimatedMinutes),
          reason: buildReason(c, lowEnergy),
        });
        slot.startMinute += take;
        needed -= take;
        allocated += take;
        remainingBudget -= take;
      }
      if (needed > 0) {
        unscheduled.push({
          taskId: c.id,
          title: c.title,
          kind: c.kind,
          remainingMinutes: needed,
          reason:
            allocated > 0
              ? `Partially scheduled (${allocated}m); ${needed}m remaining`
              : `No free slot of at least ${minBlock}m available`,
        });
      }
    }
  }

  proposed.sort((a, b) => a.startMinute - b.startMinute);

  return {
    date: input.date,
    budgetMinutes: effectiveBudget,
    plannedMinutes: proposed.reduce((sum, p) => sum + p.durationMinutes, 0),
    availableWindows: subtractFixedBlocks(input.windows, input.fixedBlocks),
    proposed,
    unscheduled,
    breaks,
  };
}

export interface RescheduleProposal {
  occurrenceId: string;
  taskId: string | null;
  title: string;
  oldDate: string;
  oldStartMinute: number;
  newDate: string | null;
  newStartMinute: number | null;
  durationMinutes: number;
  keptPinned: boolean;
  reason: string;
}

/**
 * Given a shift change on `date`, keep pinned/fixed/completed occurrences intact,
 * and propose moving flexible conflicting occurrences into remaining free windows.
 */
export function proposeShiftChangeImpact(params: {
  date: string;
  newShift: ShiftKind;
  newWindows: TimeWindow[];
  newBlockedWork: FixedBlock[];
  occurrences: Array<{
    id: string;
    taskId: string | null;
    title: string;
    kind: ActivityKind;
    startMinute: number;
    durationMinutes: number;
    pinned: boolean;
    completed: boolean;
    isFixedCommitment: boolean;
  }>;
}): {
  kept: RescheduleProposal[];
  moved: RescheduleProposal[];
  conflicts: RescheduleProposal[];
} {
  const kept: RescheduleProposal[] = [];
  const moved: RescheduleProposal[] = [];
  const conflicts: RescheduleProposal[] = [];

  const pinnedBlocks: FixedBlock[] = [...params.newBlockedWork];
  const flexibleToMove: typeof params.occurrences = [];

  for (const occ of params.occurrences) {
    if (occ.pinned || occ.completed || occ.isFixedCommitment) {
      kept.push({
        occurrenceId: occ.id,
        taskId: occ.taskId,
        title: occ.title,
        oldDate: params.date,
        oldStartMinute: occ.startMinute,
        newDate: params.date,
        newStartMinute: occ.startMinute,
        durationMinutes: occ.durationMinutes,
        keptPinned: true,
        reason: occ.completed ? 'Already completed' : occ.pinned ? 'Pinned session kept' : 'Fixed commitment kept',
      });
      pinnedBlocks.push({
        id: occ.id,
        title: occ.title,
        startMinute: occ.startMinute,
        endMinute: occ.startMinute + occ.durationMinutes,
        pinned: true,
      });
    } else {
      flexibleToMove.push(occ);
    }
  }

  const freeSlots = subtractFixedBlocks(params.newWindows, pinnedBlocks).map((s) => ({ ...s }));

  for (const occ of flexibleToMove.sort((a, b) => a.startMinute - b.startMinute)) {
    const slot = freeSlots.find((s) => s.endMinute - s.startMinute >= occ.durationMinutes);
    if (slot) {
      moved.push({
        occurrenceId: occ.id,
        taskId: occ.taskId,
        title: occ.title,
        oldDate: params.date,
        oldStartMinute: occ.startMinute,
        newDate: params.date,
        newStartMinute: slot.startMinute,
        durationMinutes: occ.durationMinutes,
        keptPinned: false,
        reason: `Moved to ${params.newShift.toLowerCase()} study window`,
      });
      slot.startMinute += occ.durationMinutes;
    } else {
      conflicts.push({
        occurrenceId: occ.id,
        taskId: occ.taskId,
        title: occ.title,
        oldDate: params.date,
        oldStartMinute: occ.startMinute,
        newDate: null,
        newStartMinute: null,
        durationMinutes: occ.durationMinutes,
        keptPinned: false,
        reason: `No ${occ.durationMinutes}m slot fits after ${params.newShift.toLowerCase()} shift`,
      });
    }
  }

  return { kept, moved, conflicts };
}
