import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import {
  CreateOccurrenceSchema,
  PlanApplySchema,
  PlanPreviewSchema,
  ShiftKindSchema,
  UpdateOccurrenceSchema,
  addDaysToDateKey,
  getIsoWeekNumber,
  getMondayDateKey,
  getTimeZoneAbbrev,
  getLocalParts,
  toLocalDateKey,
  type ActivityKind,
  type Priority,
  type ShiftKind,
} from '@studyos/shared';
import {
  getDefaultStudyWindowsForShift,
  normalizeShiftToDayBlocks,
  planDailySchedule,
  proposeShiftChangeImpact,
  type TimeWindow,
} from '@studyos/domain';
import { requireAuth } from '../middleware/requireAuth.js';

export async function registerPlanningRoutes(app: FastifyInstance) {
  app.get('/api/calendar', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const query = req.query as {
      startDate?: string;
      endDate?: string;
      kind?: string;
      subjectId?: string;
    };

    const todayKey = toLocalDateKey(now, settings.timeZone);
    const localParts = getLocalParts(now, settings.timeZone);
    const defaultStart = getMondayDateKey(todayKey);
    const startDate = query.startDate || defaultStart;
    const endDate = query.endDate || addDaysToDateKey(startDate, 6);

    const [occurrences, datedShifts, templates, exceptions] = await Promise.all([
      prisma.scheduledOccurrence.findMany({
        where: {
          userId: user.id,
          dateKey: { gte: startDate, lte: endDate },
          status: { not: 'CANCELLED' },
          ...(query.kind ? { kind: query.kind } : {}),
          ...(query.subjectId ? { subjectId: query.subjectId } : {}),
        },
        orderBy: [{ dateKey: 'asc' }, { startMinute: 'asc' }],
      }),
      prisma.datedShift.findMany({
        where: { userId: user.id, dateKey: { gte: startDate, lte: endDate } },
      }),
      prisma.shiftTemplate.findMany({ where: { userId: user.id } }),
      prisma.availabilityException.findMany({
        where: { userId: user.id, dateKey: { gte: startDate, lte: endDate } },
      }),
    ]);

    const totalPlannedMinutes = occurrences.reduce((s, o) => s + o.durationMinutes, 0);

    return {
      startDate,
      endDate,
      todayKey,
      currentMinuteOfDay: localParts.hour * 60 + localParts.minute,
      timeZone: settings.timeZone,
      timeZoneAbbrev: getTimeZoneAbbrev(now, settings.timeZone),
      isoWeek: getIsoWeekNumber(startDate),
      totalPlannedMinutes,
      planVersion: settings.planVersion,
      occurrences,
      datedShifts,
      templates,
      exceptions,
    };
  });

  app.post('/api/occurrences', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const parsed = CreateOccurrenceSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const d = parsed.data;
    // Ownership checks on linked records
    if (d.taskId) {
      const t = await prisma.task.findFirst({ where: { id: d.taskId, userId: user.id } });
      if (!t) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Linked task not found' });
    }
    const created = await prisma.scheduledOccurrence.create({
      data: {
        userId: user.id,
        taskId: d.taskId ?? null,
        subjectId: d.subjectId ?? null,
        topicId: d.topicId ?? null,
        title: d.title,
        shortLabel: d.shortLabel ?? d.title,
        kind: d.kind,
        dateKey: d.date,
        startMinute: d.startMinute,
        durationMinutes: d.durationMinutes,
        pinned: d.pinned,
        isFixedCommitment: d.isFixedCommitment,
        recurrenceRule: d.recurrenceRule ?? null,
      },
    });
    return reply.status(201).send({ occurrence: created });
  });

  app.patch('/api/occurrences/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.scheduledOccurrence.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Occurrence not found' });

    const parsed = UpdateOccurrenceSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const d = parsed.data;
    // Moving an occurrence NEVER creates a new task; it mutates only this occurrence record.
    const nextStatus =
      d.status ?? (d.completed === true ? 'COMPLETED' : d.completed === false ? 'PLANNED' : d.missed ? 'MISSED' : existing.status);

    const updated = await prisma.scheduledOccurrence.update({
      where: { id: existing.id },
      data: {
        title: d.title ?? existing.title,
        shortLabel: d.shortLabel ?? existing.shortLabel,
        kind: d.kind ?? existing.kind,
        dateKey: d.date ?? existing.dateKey,
        startMinute: d.startMinute ?? existing.startMinute,
        durationMinutes: d.durationMinutes ?? existing.durationMinutes,
        pinned: d.pinned ?? existing.pinned,
        isFixedCommitment: d.isFixedCommitment ?? existing.isFixedCommitment,
        status: nextStatus,
        completedAt: nextStatus === 'COMPLETED' ? existing.completedAt ?? new Date() : null,
        isException: existing.seriesId ? true : existing.isException,
      },
    });
    return { occurrence: updated };
  });

  app.delete('/api/occurrences/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.scheduledOccurrence.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Occurrence not found' });
    await prisma.scheduledOccurrence.delete({ where: { id: existing.id } });
    return { ok: true };
  });

  app.post('/api/occurrences/:id/duplicate', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.scheduledOccurrence.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Occurrence not found' });
    const body = (req.body as { dateKey?: string; startMinute?: number }) || {};
    const copy = await prisma.scheduledOccurrence.create({
      data: {
        userId: user.id,
        taskId: existing.taskId,
        subjectId: existing.subjectId,
        topicId: existing.topicId,
        title: existing.title,
        shortLabel: existing.shortLabel,
        kind: existing.kind,
        dateKey: body.dateKey ?? addDaysToDateKey(existing.dateKey, 1),
        startMinute: body.startMinute ?? existing.startMinute,
        durationMinutes: existing.durationMinutes,
        pinned: false,
        status: 'PLANNED',
      },
    });
    return reply.status(201).send({ occurrence: copy });
  });

  app.post('/api/occurrences/:id/missed', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.scheduledOccurrence.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Occurrence not found' });

    const remainingMinutes = Math.max(0, existing.durationMinutes - existing.actualMinutes);
    await prisma.scheduledOccurrence.update({
      where: { id: existing.id },
      data: { status: 'MISSED' },
    });

    const nextDate = addDaysToDateKey(existing.dateKey, 1);
    const nextShift = await prisma.datedShift.findUnique({
      where: { userId_dateKey: { userId: user.id, dateKey: nextDate } },
    });
    const windows = getDefaultStudyWindowsForShift((nextShift?.kind as ShiftKind) ?? 'MORNING');
    const proposedSlot = windows[0] ?? { startMinute: 20 * 60, endMinute: 21 * 60 + 30 };

    return {
      missedOccurrenceId: existing.id,
      actualMinutesKept: existing.actualMinutes,
      remainingMinutes,
      proposal:
        remainingMinutes > 0
          ? {
              dateKey: nextDate,
              startMinute: proposedSlot.startMinute,
              durationMinutes: remainingMinutes,
              title: existing.title,
              kind: existing.kind,
              taskId: existing.taskId,
            }
          : null,
    };
  });

  // --- Shifts & Availability ---
  app.put('/api/shifts/templates/:kind', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { kind } = req.params as { kind: string };
    const kindParsed = ShiftKindSchema.safeParse(kind);
    if (!kindParsed.success) return reply.status(400).send({ code: 'INVALID_SHIFT_KIND' });
    const body = req.body as {
      label?: string;
      workStartMin?: number;
      workEndMin?: number;
      studyStartMin?: number;
      studyEndMin?: number;
      protectedRestBeforeMin?: number;
      protectedRestAfterMin?: number;
    };
    const updated = await prisma.shiftTemplate.upsert({
      where: { userId_kind: { userId: user.id, kind: kindParsed.data } },
      update: {
        label: body.label,
        workStartMin: body.workStartMin,
        workEndMin: body.workEndMin,
        studyStartMin: body.studyStartMin,
        studyEndMin: body.studyEndMin,
        protectedRestBeforeMin: body.protectedRestBeforeMin,
        protectedRestAfterMin: body.protectedRestAfterMin,
        isUserEdited: true,
      },
      create: {
        userId: user.id,
        kind: kindParsed.data,
        label: body.label ?? kindParsed.data,
        workStartMin: body.workStartMin ?? 7 * 60,
        workEndMin: body.workEndMin ?? 15 * 60,
        studyStartMin: body.studyStartMin ?? 20 * 60,
        studyEndMin: body.studyEndMin ?? 21 * 60 + 30,
        isUserEdited: true,
      },
    });
    return { template: updated };
  });

  app.post('/api/shifts/dated/:dateKey/preview-impact', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { dateKey } = req.params as { dateKey: string };
    const body = req.body as { newShift: ShiftKind };
    const kindParsed = ShiftKindSchema.safeParse(body?.newShift);
    if (!kindParsed.success) return reply.status(400).send({ code: 'INVALID_SHIFT_KIND' });

    const [template, occurrences] = await Promise.all([
      prisma.shiftTemplate.findUnique({ where: { userId_kind: { userId: user.id, kind: kindParsed.data } } }),
      prisma.scheduledOccurrence.findMany({
        where: { userId: user.id, dateKey, status: { not: 'CANCELLED' } },
      }),
    ]);

    const newWindows: TimeWindow[] = template
      ? [{ startMinute: template.studyStartMin, endMinute: template.studyEndMin, isUserEdited: template.isUserEdited }]
      : getDefaultStudyWindowsForShift(kindParsed.data);

    const newBlockedWork = template && template.workStartMin !== template.workEndMin
      ? normalizeShiftToDayBlocks(
          template.workStartMin,
          template.workEndMin,
          template.protectedRestBeforeMin,
          template.protectedRestAfterMin
        )
      : [];

    const impact = proposeShiftChangeImpact({
      date: dateKey,
      newShift: kindParsed.data,
      newWindows,
      newBlockedWork,
      occurrences: occurrences.map((o) => ({
        id: o.id,
        taskId: o.taskId,
        title: o.title,
        kind: o.kind as ActivityKind,
        startMinute: o.startMinute,
        durationMinutes: o.durationMinutes,
        pinned: o.pinned,
        completed: o.status === 'COMPLETED',
        isFixedCommitment: o.isFixedCommitment,
      })),
    });

    return { dateKey, newShift: kindParsed.data, newWindows, impact };
  });

  app.put('/api/shifts/dated/:dateKey', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings } = req.authCtx!;
    const { dateKey } = req.params as { dateKey: string };
    const body = req.body as {
      kind: ShiftKind;
      label?: string;
      studyStartMin?: number;
      studyEndMin?: number;
      applyReschedule?: boolean;
    };
    const kindParsed = ShiftKindSchema.safeParse(body?.kind);
    if (!kindParsed.success) return reply.status(400).send({ code: 'INVALID_SHIFT_KIND' });

    const prevShift = await prisma.datedShift.findUnique({ where: { userId_dateKey: { userId: user.id, dateKey } } });
    const prevOccurrences = await prisma.scheduledOccurrence.findMany({ where: { userId: user.id, dateKey } });

    // Preserve personally edited study windows unless explicitly overwritten
    const keepUserEdited = prevShift?.isUserEdited && body.studyStartMin === undefined && body.studyEndMin === undefined;

    const shift = await prisma.datedShift.upsert({
      where: { userId_dateKey: { userId: user.id, dateKey } },
      update: {
        kind: kindParsed.data,
        label: body.label ?? (kindParsed.data === 'DAY_OFF' ? 'Day off' : kindParsed.data.charAt(0) + kindParsed.data.slice(1).toLowerCase()),
        ...(keepUserEdited
          ? {}
          : {
              studyStartMin: body.studyStartMin ?? null,
              studyEndMin: body.studyEndMin ?? null,
              isUserEdited: body.studyStartMin !== undefined || body.studyEndMin !== undefined,
            }),
      },
      create: {
        userId: user.id,
        dateKey,
        kind: kindParsed.data,
        label: body.label ?? (kindParsed.data === 'DAY_OFF' ? 'Day off' : kindParsed.data.charAt(0) + kindParsed.data.slice(1).toLowerCase()),
        studyStartMin: body.studyStartMin ?? null,
        studyEndMin: body.studyEndMin ?? null,
        isUserEdited: body.studyStartMin !== undefined || body.studyEndMin !== undefined,
      },
    });

    if (body.applyReschedule) {
      const template = await prisma.shiftTemplate.findUnique({
        where: { userId_kind: { userId: user.id, kind: kindParsed.data } },
      });
      const newWindows: TimeWindow[] =
        shift.studyStartMin !== null && shift.studyEndMin !== null
          ? [{ startMinute: shift.studyStartMin, endMinute: shift.studyEndMin }]
          : template
            ? [{ startMinute: template.studyStartMin, endMinute: template.studyEndMin }]
            : getDefaultStudyWindowsForShift(kindParsed.data);
      const newBlockedWork = template && template.workStartMin !== template.workEndMin
        ? normalizeShiftToDayBlocks(
            template.workStartMin,
            template.workEndMin,
            template.protectedRestBeforeMin,
            template.protectedRestAfterMin
          )
        : [];
      const impact = proposeShiftChangeImpact({
        date: dateKey,
        newShift: kindParsed.data,
        newWindows,
        newBlockedWork,
        occurrences: prevOccurrences.map((o) => ({
          id: o.id,
          taskId: o.taskId,
          title: o.title,
          kind: o.kind as ActivityKind,
          startMinute: o.startMinute,
          durationMinutes: o.durationMinutes,
          pinned: o.pinned,
          completed: o.status === 'COMPLETED',
          isFixedCommitment: o.isFixedCommitment,
        })),
      });

      await prisma.$transaction(async (tx) => {
        await tx.planSnapshot.create({
          data: {
            userId: user.id,
            dateKey,
            planVersion: settings.planVersion,
            previousJson: JSON.stringify({ shift: prevShift, occurrences: prevOccurrences }),
            appliedJson: JSON.stringify({ shift, impact }),
          },
        });
        for (const m of impact.moved) {
          if (m.newStartMinute !== null) {
            await tx.scheduledOccurrence.update({
              where: { id: m.occurrenceId },
              data: { startMinute: m.newStartMinute },
            });
          }
        }
        await tx.userSettings.update({
          where: { userId: user.id },
          data: { planVersion: { increment: 1 } },
        });
      });
    }

    return { shift };
  });

  app.post('/api/shifts/exceptions', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      dateKey: string;
      endDateKey?: string;
      kind: string;
      title: string;
      startMinute?: number;
      endMinute?: number;
    };
    const exc = await prisma.availabilityException.create({
      data: {
        userId: user.id,
        dateKey: body.dateKey,
        endDateKey: body.endDateKey ?? null,
        kind: body.kind || 'CUSTOM_BLOCK',
        title: body.title || 'Blocked',
        startMinute: body.startMinute ?? null,
        endMinute: body.endMinute ?? null,
      },
    });
    return reply.status(201).send({ exception: exc });
  });

  app.delete('/api/shifts/exceptions/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.availabilityException.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.availabilityException.delete({ where: { id: existing.id } });
    return { ok: true };
  });

  // --- Deterministic Daily Planner Preview / Apply / Undo ---
  app.post('/api/plans/preview', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings } = req.authCtx!;
    const parsed = PlanPreviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;

    const [datedShift, templates, existingOccurrences, exceptions, tasks, dueCards] = await Promise.all([
      prisma.datedShift.findUnique({ where: { userId_dateKey: { userId: user.id, dateKey: input.date } } }),
      prisma.shiftTemplate.findMany({ where: { userId: user.id } }),
      prisma.scheduledOccurrence.findMany({
        where: { userId: user.id, dateKey: input.date, status: { not: 'CANCELLED' } },
      }),
      prisma.availabilityException.findMany({ where: { userId: user.id, dateKey: input.date } }),
      prisma.task.findMany({
        where: { userId: user.id, deletedAt: null, status: { notIn: ['ARCHIVED'] } },
        include: { dependencies: true },
      }),
      prisma.reviewCard.count({
        where: { userId: user.id, dueDate: { lte: input.date } },
      }),
    ]);

    const effectiveShift: ShiftKind = input.shiftKind ?? (datedShift?.kind as ShiftKind) ?? 'MORNING';
    const tpl = templates.find((t) => t.kind === effectiveShift);

    let windows: TimeWindow[];
    if (input.startMinute !== undefined) {
      windows = [{ startMinute: input.startMinute, endMinute: Math.min(1440, input.startMinute + input.budgetMinutes + 30) }];
    } else if (datedShift?.studyStartMin != null && datedShift?.studyEndMin != null) {
      windows = [{ startMinute: datedShift.studyStartMin, endMinute: datedShift.studyEndMin, isUserEdited: datedShift.isUserEdited }];
    } else if (tpl) {
      const endMin = Math.max(tpl.studyEndMin, tpl.studyStartMin + input.budgetMinutes);
      windows = [{ startMinute: tpl.studyStartMin, endMinute: Math.min(1440, endMin) }];
    } else {
      windows = getDefaultStudyWindowsForShift(effectiveShift);
    }

    const fixedBlocks = [
      ...existingOccurrences
        .filter((o) => input.respectExisting && (o.pinned || o.isFixedCommitment || o.status === 'COMPLETED'))
        .map((o) => ({
          id: o.id,
          title: o.title,
          startMinute: o.startMinute,
          endMinute: o.startMinute + o.durationMinutes,
          pinned: o.pinned,
          isFixedCommitment: o.isFixedCommitment,
        })),
      ...exceptions
        .filter((e) => e.startMinute !== null && e.endMinute !== null)
        .map((e) => ({
          id: e.id,
          title: e.title,
          startMinute: e.startMinute!,
          endMinute: e.endMinute!,
          isFixedCommitment: true,
        })),
    ];

    const completedTaskIds = new Set(tasks.filter((t) => t.status === 'DONE').map((t) => t.id));
    const candidates = tasks
      .filter((t) => t.status !== 'DONE')
      .map((t) => ({
        id: t.id,
        title: t.title,
        kind: t.kind as ActivityKind,
        estimatedMinutes: t.estimatedMinutes,
        splittable: t.splittable,
        minBlockMinutes: t.minBlockMinutes,
        priority: t.priority as Priority,
        dueDate: t.dueDate,
        isOverdueReview: t.kind === 'REVIEW' && Boolean(t.dueDate && t.dueDate <= input.date),
        isHardDeadline: t.isHardDeadline,
        inProgress: t.status === 'IN_PROGRESS',
        blocked: t.status === 'BLOCKED',
        completed: false,
        createdAt: t.createdAt.toISOString(),
        dependencyIds: t.dependencies.map((d) => d.dependsOnId),
      }));

    if (dueCards > 0 && !candidates.some((c) => c.kind === 'REVIEW')) {
      candidates.unshift({
        id: `review-due-${input.date}`,
        title: `Spaced review (${dueCards} due cards)`,
        kind: 'REVIEW',
        estimatedMinutes: Math.min(20, Math.max(10, dueCards * 2)),
        splittable: false,
        minBlockMinutes: 10,
        priority: 'HIGH',
        dueDate: input.date,
        isOverdueReview: true,
        isHardDeadline: false,
        inProgress: false,
        blocked: false,
        completed: false,
        createdAt: '2020-01-01T00:00:00.000Z',
        dependencyIds: [],
      });
    }

    const preview = planDailySchedule({
      date: input.date,
      budgetMinutes: input.budgetMinutes,
      lowEnergy: input.lowEnergy,
      windows,
      fixedBlocks,
      candidates,
      completedTaskIds,
    });

    return {
      planVersion: settings.planVersion,
      shiftKind: effectiveShift,
      preview,
    };
  });

  app.post('/api/plans/apply', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings } = req.authCtx!;
    const parsed = PlanApplySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;

    // Idempotency replay
    if (input.idempotencyKey) {
      const existingIdem = await prisma.idempotencyRecord.findUnique({
        where: { userId_scope_key: { userId: user.id, scope: 'PLAN_APPLY', key: input.idempotencyKey } },
      });
      if (existingIdem) {
        return JSON.parse(existingIdem.responseJson);
      }
    }

    // Optimistic version check
    if (input.planVersion !== settings.planVersion) {
      return reply.status(409).send({
        code: 'PLAN_VERSION_CONFLICT',
        message: 'Schedule changed since this preview was generated. Refresh and preview again.',
        currentPlanVersion: settings.planVersion,
      });
    }

    const prevOccurrences = await prisma.scheduledOccurrence.findMany({
      where: { userId: user.id, dateKey: input.date },
    });
    const prevShift = await prisma.datedShift.findUnique({
      where: { userId_dateKey: { userId: user.id, dateKey: input.date } },
    });

    const result = await prisma.$transaction(async (tx) => {
      await tx.planSnapshot.create({
        data: {
          userId: user.id,
          dateKey: input.date,
          planVersion: settings.planVersion,
          previousJson: JSON.stringify({ shift: prevShift, occurrences: prevOccurrences }),
          appliedJson: JSON.stringify(input),
        },
      });

      // Remove only non-pinned, non-completed, non-fixed occurrences on that date so re-running never duplicates
      await tx.scheduledOccurrence.deleteMany({
        where: {
          userId: user.id,
          dateKey: input.date,
          pinned: false,
          isFixedCommitment: false,
          status: 'PLANNED',
        },
      });

      const created = [];
      for (const item of input.items) {
        const validTaskId =
          item.taskId && !item.taskId.startsWith('review-due-')
            ? (await tx.task.findFirst({ where: { id: item.taskId, userId: user.id }, select: { id: true } }))?.id ?? null
            : null;
        const occ = await tx.scheduledOccurrence.create({
          data: {
            userId: user.id,
            taskId: validTaskId,
            title: item.title,
            shortLabel: item.title,
            kind: item.kind,
            dateKey: input.date,
            startMinute: item.startMinute,
            durationMinutes: item.durationMinutes,
            pinned: item.pinned,
            status: 'PLANNED',
          },
        });
        created.push(occ);
      }

      const nextSettings = await tx.userSettings.update({
        where: { userId: user.id },
        data: { planVersion: { increment: 1 } },
      });

      const payload = { ok: true, planVersion: nextSettings.planVersion, occurrences: created };

      if (input.idempotencyKey) {
        await tx.idempotencyRecord.create({
          data: {
            userId: user.id,
            scope: 'PLAN_APPLY',
            key: input.idempotencyKey,
            responseJson: JSON.stringify(payload),
          },
        });
      }

      return payload;
    });

    return result;
  });

  app.post('/api/plans/undo', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { dateKey: string };
    const snap = await prisma.planSnapshot.findFirst({
      where: { userId: user.id, dateKey: body.dateKey },
      orderBy: { createdAt: 'desc' },
    });
    if (!snap) {
      return reply.status(404).send({ code: 'NO_SNAPSHOT', message: 'No plan change to undo for this date.' });
    }

    const prev = JSON.parse(snap.previousJson) as {
      shift: { kind: string; label?: string | null; studyStartMin?: number | null; studyEndMin?: number | null } | null;
      occurrences: Array<{
        taskId: string | null;
        subjectId: string | null;
        topicId: string | null;
        title: string;
        shortLabel: string | null;
        kind: string;
        dateKey: string;
        startMinute: number;
        durationMinutes: number;
        actualMinutes: number;
        pinned: boolean;
        isFixedCommitment: boolean;
        status: string;
      }>;
    };

    await prisma.$transaction(async (tx) => {
      await tx.scheduledOccurrence.deleteMany({ where: { userId: user.id, dateKey: body.dateKey } });
      if (prev.occurrences.length > 0) {
        await tx.scheduledOccurrence.createMany({
          data: prev.occurrences.map((o) => ({
            userId: user.id,
            taskId: o.taskId,
            subjectId: o.subjectId,
            topicId: o.topicId,
            title: o.title,
            shortLabel: o.shortLabel,
            kind: o.kind,
            dateKey: o.dateKey,
            startMinute: o.startMinute,
            durationMinutes: o.durationMinutes,
            actualMinutes: o.actualMinutes,
            pinned: o.pinned,
            isFixedCommitment: o.isFixedCommitment,
            status: o.status,
          })),
        });
      }
      if (prev.shift) {
        await tx.datedShift.upsert({
          where: { userId_dateKey: { userId: user.id, dateKey: body.dateKey } },
          update: {
            kind: prev.shift.kind,
            label: prev.shift.label ?? null,
            studyStartMin: prev.shift.studyStartMin ?? null,
            studyEndMin: prev.shift.studyEndMin ?? null,
          },
          create: {
            userId: user.id,
            dateKey: body.dateKey,
            kind: prev.shift.kind,
            label: prev.shift.label ?? null,
            studyStartMin: prev.shift.studyStartMin ?? null,
            studyEndMin: prev.shift.studyEndMin ?? null,
          },
        });
      }
      await tx.planSnapshot.delete({ where: { id: snap.id } });
      await tx.userSettings.update({
        where: { userId: user.id },
        data: { planVersion: { increment: 1 } },
      });
    });

    return { ok: true, restoredDateKey: body.dateKey };
  });
}
