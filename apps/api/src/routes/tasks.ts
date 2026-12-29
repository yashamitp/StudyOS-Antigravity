import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import { CreateTaskSchema, UpdateTaskSchema, toLocalDateKey } from '@studyos/shared';
import { wouldCreateCycle } from '@studyos/domain';
import { requireAuth } from '../middleware/requireAuth.js';

export async function registerTaskRoutes(app: FastifyInstance) {
  app.get('/api/tasks', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const q = req.query as {
      view?: string;
      status?: string;
      priority?: string;
      kind?: string;
      subjectId?: string;
      projectId?: string;
      search?: string;
      includeDeleted?: string;
    };

    const where: Record<string, unknown> = {
      userId: user.id,
      deletedAt: q.includeDeleted === 'true' ? undefined : null,
    };

    if (q.status) where['status'] = q.status;
    if (q.priority) where['priority'] = q.priority;
    if (q.kind) where['kind'] = q.kind;
    if (q.subjectId) where['subjectId'] = q.subjectId;
    if (q.projectId) where['projectId'] = q.projectId;
    if (q.search) {
      where['OR'] = [
        { title: { contains: q.search, mode: 'insensitive' } },
        { description: { contains: q.search, mode: 'insensitive' } },
      ];
    }

    if (q.view === 'inbox') {
      where['status'] = 'INBOX';
    } else if (q.view === 'today') {
      where['dueDate'] = todayKey;
      where['status'] = { not: 'ARCHIVED' };
    } else if (q.view === 'upcoming') {
      where['dueDate'] = { gt: todayKey };
      where['status'] = { notIn: ['DONE', 'ARCHIVED'] };
    } else if (q.view === 'overdue') {
      where['dueDate'] = { lt: todayKey };
      where['status'] = { notIn: ['DONE', 'ARCHIVED'] };
    } else if (q.view === 'completed') {
      where['status'] = 'DONE';
    }

    const tasks = await prisma.task.findMany({
      where,
      include: {
        subtasks: { orderBy: { sortOrder: 'asc' } },
        dependencies: { include: { dependsOn: { select: { id: true, title: true, status: true } } } },
        subject: { select: { id: true, title: true, icon: true } },
        topic: { select: { id: true, title: true } },
        project: { select: { id: true, title: true } },
        focusSessions: { where: { status: 'COMPLETED' }, select: { activeSeconds: true } },
        manualCorrections: { select: { deltaMinutes: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });

    const enriched = tasks.map((t) => {
      const sessionMins = Math.round(t.focusSessions.reduce((s, f) => s + f.activeSeconds, 0) / 60);
      const correctionMins = t.manualCorrections.reduce((s, m) => s + m.deltaMinutes, 0);
      const unresolvedDeps = t.dependencies.filter((d) => d.dependsOn.status !== 'DONE');
      return {
        ...t,
        tags: JSON.parse(t.tagsJson || '[]') as string[],
        actualMinutes: Math.max(0, sessionMins + correctionMins),
        isBlockedByDependencies: unresolvedDeps.length > 0,
        unresolvedDependencies: unresolvedDeps.map((d) => d.dependsOn),
      };
    });

    return { tasks: enriched, todayKey };
  });

  app.post('/api/tasks', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const parsed = CreateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const d = parsed.data;

    // Validate ownership of optional relations
    if (d.subjectId) {
      const s = await prisma.subject.findFirst({ where: { id: d.subjectId, userId: user.id } });
      if (!s) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Subject not found' });
    }
    if (d.topicId) {
      const tp = await prisma.topic.findFirst({ where: { id: d.topicId, userId: user.id } });
      if (!tp) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Topic not found' });
    }
    if (d.projectId) {
      const pr = await prisma.project.findFirst({ where: { id: d.projectId, userId: user.id } });
      if (!pr) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Project not found' });
    }

    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: d.title,
        shortLabel: d.shortLabel ?? d.title,
        description: d.description ?? null,
        status: d.status,
        priority: d.priority,
        kind: d.kind,
        estimatedMinutes: d.estimatedMinutes,
        splittable: d.splittable,
        minBlockMinutes: d.minBlockMinutes,
        dueDate: d.dueDate ?? d.scheduledDate ?? null,
        environment: d.environment ?? null,
        recurrenceRule: d.recurrenceRule ?? null,
        subjectId: d.subjectId ?? null,
        topicId: d.topicId ?? null,
        projectId: d.projectId ?? null,
        tagsJson: JSON.stringify(d.tags),
      },
    });

    // If scheduled date + start minute were provided, create a linked calendar occurrence automatically
    let occurrence = null;
    if (d.scheduledDate && d.scheduledStartMin !== null && d.scheduledStartMin !== undefined) {
      occurrence = await prisma.scheduledOccurrence.create({
        data: {
          userId: user.id,
          taskId: task.id,
          subjectId: task.subjectId,
          topicId: task.topicId,
          title: task.title,
          shortLabel: task.shortLabel ?? task.title,
          kind: task.kind,
          dateKey: d.scheduledDate,
          startMinute: d.scheduledStartMin,
          durationMinutes: task.estimatedMinutes,
          pinned: d.pinned,
          status: 'PLANNED',
        },
      });
    }

    return reply.status(201).send({ task, occurrence });
  });

  app.patch('/api/tasks/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
      include: { dependencies: { include: { dependsOn: true } } },
    });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Task not found' });

    const parsed = UpdateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const d = parsed.data;

    // Prevent silent completion of blocked tasks
    if (d.status === 'DONE') {
      const unresolved = existing.dependencies.filter((dep) => dep.dependsOn.status !== 'DONE');
      if (unresolved.length > 0) {
        return reply.status(409).send({
          code: 'TASK_BLOCKED_BY_DEPENDENCIES',
          message: `Cannot complete task while dependencies are unfinished: ${unresolved.map((u) => u.dependsOn.title).join(', ')}`,
          blockingTasks: unresolved.map((u) => ({ id: u.dependsOn.id, title: u.dependsOn.title })),
        });
      }
    }

    const updated = await prisma.task.update({
      where: { id: existing.id },
      data: {
        title: d.title ?? existing.title,
        shortLabel: d.shortLabel ?? existing.shortLabel,
        description: d.description !== undefined ? d.description : existing.description,
        status: d.status ?? existing.status,
        priority: d.priority ?? existing.priority,
        kind: d.kind ?? existing.kind,
        estimatedMinutes: d.estimatedMinutes ?? existing.estimatedMinutes,
        splittable: d.splittable ?? existing.splittable,
        minBlockMinutes: d.minBlockMinutes ?? existing.minBlockMinutes,
        dueDate: d.dueDate !== undefined ? d.dueDate : existing.dueDate,
        environment: d.environment !== undefined ? d.environment : existing.environment,
        subjectId: d.subjectId !== undefined ? d.subjectId : existing.subjectId,
        topicId: d.topicId !== undefined ? d.topicId : existing.topicId,
        projectId: d.projectId !== undefined ? d.projectId : existing.projectId,
        tagsJson: d.tags ? JSON.stringify(d.tags) : existing.tagsJson,
        completedAt: d.status === 'DONE' ? existing.completedAt ?? new Date() : d.status ? null : existing.completedAt,
        version: { increment: 1 },
      },
    });

    if (d.status === 'DONE' || d.status === 'TODO') {
      await prisma.scheduledOccurrence.updateMany({
        where: { taskId: existing.id, userId: user.id },
        data: {
          status: d.status === 'DONE' ? 'COMPLETED' : 'PLANNED',
          completedAt: d.status === 'DONE' ? new Date() : null,
        },
      });
    }

    return { task: updated };
  });

  app.delete('/api/tasks/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.task.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.task.update({ where: { id: existing.id }, data: { deletedAt: new Date() } });
    return { ok: true, deletedId: existing.id };
  });

  app.post('/api/tasks/:id/restore', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.task.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const restored = await prisma.task.update({ where: { id: existing.id }, data: { deletedAt: null } });
    return { task: restored };
  });

  app.post('/api/tasks/reorder', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const body = req.body as { orderedIds: string[]; status?: string };
    await prisma.$transaction(
      (body.orderedIds || []).map((id, idx) =>
        prisma.task.updateMany({
          where: { id, userId: user.id },
          data: { sortOrder: idx, ...(body.status ? { status: body.status } : {}) },
        })
      )
    );
    return { ok: true };
  });

  app.post('/api/tasks/bulk', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const body = req.body as { taskIds: string[]; status?: string; dueDate?: string | null; archive?: boolean };
    await prisma.task.updateMany({
      where: { id: { in: body.taskIds || [] }, userId: user.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.archive ? { status: 'ARCHIVED' } : {}),
        ...(body.dueDate !== undefined ? { dueDate: body.dueDate } : {}),
      },
    });
    return { ok: true };
  });

  app.post('/api/tasks/:id/subtasks', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const task = await prisma.task.findFirst({ where: { id, userId: user.id } });
    if (!task) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title: string };
    const sub = await prisma.subtask.create({
      data: { taskId: task.id, userId: user.id, title: body.title },
    });
    return reply.status(201).send({ subtask: sub });
  });

  app.patch('/api/subtasks/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.subtask.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title?: string; completed?: boolean };
    const updated = await prisma.subtask.update({
      where: { id: existing.id },
      data: { title: body.title ?? existing.title, completed: body.completed ?? existing.completed },
    });
    return { subtask: updated };
  });

  app.post('/api/tasks/:id/dependencies', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const body = req.body as { dependsOnId: string };
    const allTasks = await prisma.task.findMany({
      where: { userId: user.id, deletedAt: null },
      include: { dependencies: true },
    });
    if (!allTasks.some((t) => t.id === id) || !allTasks.some((t) => t.id === body.dependsOnId)) {
      return reply.status(404).send({ code: 'NOT_FOUND', message: 'Task or dependency not found' });
    }
    const nodes = allTasks.map((t) => ({ id: t.id, dependencyIds: t.dependencies.map((d) => d.dependsOnId) }));
    if (wouldCreateCycle(nodes, id, body.dependsOnId)) {
      return reply.status(400).send({
        code: 'DEPENDENCY_CYCLE',
        message: 'Adding this dependency would create a circular cycle.',
      });
    }
    const dep = await prisma.taskDependency.upsert({
      where: { taskId_dependsOnId: { taskId: id, dependsOnId: body.dependsOnId } },
      update: {},
      create: { taskId: id, dependsOnId: body.dependsOnId },
    });
    return reply.status(201).send({ dependency: dep });
  });

  app.post('/api/tasks/:id/time-correction', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const task = await prisma.task.findFirst({ where: { id, userId: user.id } });
    if (!task) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { deltaMinutes: number; reason: string; dateKey?: string };
    const dateKey = body.dateKey ?? toLocalDateKey(now, settings.timeZone);
    const correction = await prisma.manualTimeCorrection.create({
      data: {
        userId: user.id,
        taskId: task.id,
        subjectId: task.subjectId,
        kind: task.kind,
        dateKey,
        deltaMinutes: Math.round(body.deltaMinutes),
        reason: body.reason || 'Manual correction',
      },
    });
    if (body.deltaMinutes > 0) {
      await prisma.activityEvent.create({
        data: {
          userId: user.id,
          dateKey,
          kind: task.kind,
          minutes: Math.round(body.deltaMinutes),
          subjectId: task.subjectId,
          taskId: task.id,
          summary: `Manual time correction: ${body.reason}`,
        },
      });
    }
    return reply.status(201).send({ correction });
  });
}
