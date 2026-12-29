import { z } from 'zod';

export const ActivityKindSchema = z.enum(['REVIEW', 'LESSON', 'LAB', 'NOTES']);
export type ActivityKind = z.infer<typeof ActivityKindSchema>;

export const TaskStatusSchema = z.enum(['INBOX', 'TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'ARCHIVED']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const PrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
export type Priority = z.infer<typeof PrioritySchema>;

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const ShiftKindSchema = z.enum(['MORNING', 'EVENING', 'NIGHT', 'DAY_OFF', 'WEEK_OFF', 'TRAVEL', 'CUSTOM']);
export type ShiftKind = z.infer<typeof ShiftKindSchema>;

export const ReviewRatingSchema = z.enum(['FORGOT', 'DIFFICULT', 'PARTIAL', 'EASY', 'MASTERED']);
export type ReviewRating = z.infer<typeof ReviewRatingSchema>;

export const LabStatusSchema = z.enum(['PLANNED', 'RUNNING', 'BLOCKED', 'FAILED', 'VERIFIED']);
export type LabStatus = z.infer<typeof LabStatusSchema>;

export const FocusModeKindSchema = z.enum(['COUNTDOWN', 'POMODORO', 'STOPWATCH']);
export type FocusModeKind = z.infer<typeof FocusModeKindSchema>;

export const OnboardingSchema = z.object({
  displayName: z.string().min(1).max(80),
  timeZone: z.string().min(1).max(64).default('Asia/Kolkata'),
  weekStartDay: z.number().int().min(0).max(6).default(0), // 0=Mon
  weekdayTargetMinutes: z.number().int().min(15).max(480).default(90),
  sundayTargetMinutes: z.number().int().min(15).max(600).default(120),
  lightDayMinutes: z.number().int().min(15).max(180).default(45),
  reminderEnabled: z.boolean().default(true),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).default('22:30'),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).default('07:00'),
  importStarterPath: z.boolean().default(false),
  defaultShiftKind: ShiftKindSchema.default('MORNING'),
});
export type OnboardingInput = z.infer<typeof OnboardingSchema>;

export const CreateTaskSchema = z.object({
  title: z.string().min(1).max(200),
  shortLabel: z.string().max(80).optional(),
  description: z.string().max(5000).optional(),
  status: TaskStatusSchema.default('TODO'),
  priority: PrioritySchema.default('MEDIUM'),
  kind: ActivityKindSchema.default('LAB'),
  estimatedMinutes: z.number().int().min(5).max(600).default(45),
  splittable: z.boolean().default(false),
  minBlockMinutes: z.number().int().min(5).max(180).default(15),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  scheduledStartMin: z.number().int().min(0).max(1439).nullable().optional(),
  pinned: z.boolean().default(false),
  environment: z.string().max(120).optional(),
  subjectId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  tags: z.array(z.string().max(40)).default([]),
  dependencyIds: z.array(z.string()).default([]),
  recurrenceRule: z.string().max(200).nullable().optional(),
});

export const UpdateTaskSchema = CreateTaskSchema.partial();

export const PlanPreviewSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  budgetMinutes: z.number().int().min(15).max(720),
  lowEnergy: z.boolean().default(false),
  startMinute: z.number().int().min(0).max(1439).optional(),
  shiftKind: ShiftKindSchema.optional(),
  respectExisting: z.boolean().default(true),
});
export type PlanPreviewInput = z.infer<typeof PlanPreviewSchema>;

export const PlanApplySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  planVersion: z.number().int().min(0),
  items: z.array(
    z.object({
      taskId: z.string().optional(),
      title: z.string().min(1),
      kind: ActivityKindSchema,
      startMinute: z.number().int().min(0).max(1439),
      durationMinutes: z.number().int().min(5).max(480),
      pinned: z.boolean().default(false),
      reason: z.string().optional(),
    })
  ),
  shiftKind: ShiftKindSchema.optional(),
  idempotencyKey: z.string().min(1).max(120).optional(),
});

export const CreateOccurrenceSchema = z.object({
  taskId: z.string().nullable().optional(),
  title: z.string().min(1).max(160),
  shortLabel: z.string().max(80).optional(),
  kind: ActivityKindSchema.default('LAB'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinute: z.number().int().min(0).max(1439),
  durationMinutes: z.number().int().min(5).max(720),
  pinned: z.boolean().default(false),
  isFixedCommitment: z.boolean().default(false),
  recurrenceRule: z.string().max(200).nullable().optional(),
  subjectId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
});

export const UpdateOccurrenceSchema = CreateOccurrenceSchema.partial().extend({
  completed: z.boolean().optional(),
  missed: z.boolean().optional(),
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED']).optional(),
});

export const StartFocusSchema = z.object({
  taskId: z.string().nullable().optional(),
  occurrenceId: z.string().nullable().optional(),
  topicId: z.string().nullable().optional(),
  labId: z.string().nullable().optional(),
  title: z.string().min(1).max(160).optional(),
  kind: ActivityKindSchema.default('LAB'),
  mode: FocusModeKindSchema.default('COUNTDOWN'),
  plannedMinutes: z.number().int().min(1).max(360).default(45),
  environment: z.string().max(120).optional(),
});

export const FinishFocusSchema = z.object({
  idempotencyKey: z.string().min(1).max(128).optional(),
  learnedSummary: z.string().max(4000).optional(),
  labResult: LabStatusSchema.optional(),
  blockers: z.string().max(2000).optional(),
  confidence: z.number().int().min(1).max(5).default(4),
  evidenceText: z.string().max(10000).optional(),
  nextSteps: z.string().max(2000).optional(),
  scheduleReview: z.boolean().default(true),
  confirmedEndAt: z.string().datetime().optional(),
  discard: z.boolean().default(false),
});

export const RateCardSchema = z.object({
  rating: ReviewRatingSchema,
  idempotencyKey: z.string().min(1).max(128).optional(),
  reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
