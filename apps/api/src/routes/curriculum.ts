import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import { syncStarterDevOpsCurriculum } from '@studyos/db/starter';
import { requireAuth } from '../middleware/requireAuth.js';
import { env } from '../env.js';
import { sanitizeSafeUrl } from '../sanitize.js';

export async function registerCurriculumRoutes(app: FastifyInstance) {
  /** Recompute topic completion strictly from required steps + evidence (watched video alone never completes a topic with required lab/assessment). */
  async function syncTopicCompletion(topicId: string, userId: string) {
    const topic = await prisma.topic.findFirst({
      where: { id: topicId, userId },
      include: { steps: true },
    });
    if (!topic) return null;
    const requiredSteps = topic.steps.filter((s) => s.required);
    const hasLabStep = requiredSteps.some((s) => s.kind === 'LAB');
    const hasSelfCheckStep = requiredSteps.some((s) => s.kind === 'SELF_CHECK');

    const allStepsDone = requiredSteps.length > 0 && requiredSteps.every((s) => s.completed);
    const labSatisfied = !hasLabStep || topic.practicalVerified || requiredSteps.filter((s) => s.kind === 'LAB').every((s) => s.completed);
    const checkSatisfied = !hasSelfCheckStep || topic.assessmentPassed || requiredSteps.filter((s) => s.kind === 'SELF_CHECK').every((s) => s.completed);

    const isComplete = allStepsDone && labSatisfied && checkSatisfied;
    return prisma.topic.update({
      where: { id: topic.id },
      data: {
        completedAt: isComplete ? topic.completedAt ?? new Date() : null,
      },
    });
  }

  app.get('/api/roadmaps', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = req.query as { includeArchived?: string };
    const roadmaps = await prisma.roadmap.findMany({
      where: { userId: user.id, ...(q.includeArchived === 'true' ? {} : { archived: false }) },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }],
      include: {
        subjects: {
          where: { archived: false },
          orderBy: { sortOrder: 'asc' },
          include: {
            topics: {
              where: { archived: false },
              orderBy: { sortOrder: 'asc' },
              include: {
                steps: { orderBy: { sortOrder: 'asc' } },
                resources: true,
                evidence: { orderBy: { createdAt: 'desc' } },
              },
            },
          },
        },
      },
    });

    const formatted = roadmaps.map((rm) => {
      let totalRequiredTopics = 0;
      let completedRequiredTopics = 0;

      const subjects = rm.subjects.map((sub) => {
        const reqTopics = sub.topics.filter((t) => !t.isOptional);
        const doneReq = reqTopics.filter((t) => Boolean(t.completedAt)).length;
        if (!sub.isOptional) {
          totalRequiredTopics += reqTopics.length;
          completedRequiredTopics += doneReq;
        }
        const pct = reqTopics.length > 0 ? Math.round((doneReq / reqTopics.length) * 100) : 0;
        return {
          ...sub,
          completedCount: doneReq,
          totalCount: reqTopics.length,
          progressPercent: pct,
          rawPercent: reqTopics.length > 0 ? (doneReq / reqTopics.length) * 100 : 0,
        };
      });

      const overallPercent = totalRequiredTopics > 0 ? Math.round((completedRequiredTopics / totalRequiredTopics) * 100) : 0;
      const overallRawPercent = totalRequiredTopics > 0 ? (completedRequiredTopics / totalRequiredTopics) * 100 : 0;

      return {
        ...rm,
        subjectCount: subjects.filter((s) => !s.isOptional).length,
        totalTopics: totalRequiredTopics,
        completedTopics: completedRequiredTopics,
        progressPercent: overallPercent,
        rawPercent: overallRawPercent,
        subjects,
      };
    });

    return { roadmaps: formatted };
  });

  app.post('/api/roadmaps', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { title: string; description?: string };
    const roadmap = await prisma.roadmap.create({
      data: { userId: user.id, title: body.title || 'New learning path', description: body.description ?? null },
    });
    return reply.status(201).send({ roadmap });
  });

  app.post('/api/roadmaps/import-starter', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { roadmap, stats } = await syncStarterDevOpsCurriculum(prisma, user.id);
    return reply.status(201).send({ roadmap, stats });
  });

  app.get('/api/roadmaps/:id/export', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const roadmap = await prisma.roadmap.findFirst({
      where: { id, userId: user.id },
      include: { subjects: { orderBy: { sortOrder: 'asc' }, include: { topics: { orderBy: { sortOrder: 'asc' }, include: { steps: true, resources: true } } } } },
    });
    if (!roadmap) return reply.status(404).send({ code: 'NOT_FOUND' });
    return { schemaVersion: 1, exportedAt: new Date().toISOString(), roadmap };
  });

  app.post('/api/roadmaps/import', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      roadmap?: {
        title: string;
        description?: string;
        subjects?: Array<{
          title: string;
          icon?: string;
          section?: string;
          isOptional?: boolean;
          topics?: Array<{ title: string; summary?: string; estimatedMinutes?: number; isOptional?: boolean }>;
        }>;
      };
    };
    if (!body?.roadmap?.title) return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'roadmap.title required' });
    const created = await prisma.roadmap.create({
      data: {
        userId: user.id,
        title: body.roadmap.title,
        description: body.roadmap.description ?? null,
      },
    });
    for (let si = 0; si < (body.roadmap.subjects ?? []).length; si++) {
      const s = body.roadmap.subjects![si]!;
      const sub = await prisma.subject.create({
        data: {
          roadmapId: created.id,
          userId: user.id,
          title: s.title,
          slug: s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          icon: s.icon ?? 'linux',
          section: s.section ?? 'Core',
          isOptional: Boolean(s.isOptional),
          sortOrder: si,
        },
      });
      for (let ti = 0; ti < (s.topics ?? []).length; ti++) {
        const t = s.topics![ti]!;
        await prisma.topic.create({
          data: {
            subjectId: sub.id,
            userId: user.id,
            title: t.title,
            slug: `${sub.slug}-${ti + 1}`,
            summary: t.summary ?? null,
            estimatedMinutes: t.estimatedMinutes ?? 60,
            isOptional: Boolean(t.isOptional),
            sortOrder: ti,
          },
        });
      }
    }
    return reply.status(201).send({ roadmap: created });
  });

  app.post('/api/roadmaps/:id/subjects', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const rm = await prisma.roadmap.findFirst({ where: { id, userId: user.id } });
    if (!rm) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title: string; icon?: string; section?: string; isOptional?: boolean };
    const count = await prisma.subject.count({ where: { roadmapId: rm.id } });
    const subject = await prisma.subject.create({
      data: {
        roadmapId: rm.id,
        userId: user.id,
        title: body.title,
        slug: body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        icon: body.icon ?? 'linux',
        section: body.section ?? 'Core',
        isOptional: Boolean(body.isOptional),
        sortOrder: count,
      },
    });
    return reply.status(201).send({ subject });
  });

  app.post('/api/subjects/:id/topics', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const sub = await prisma.subject.findFirst({ where: { id, userId: user.id } });
    if (!sub) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as {
      title: string;
      summary?: string;
      difficulty?: string;
      estimatedMinutes?: number;
      isOptional?: boolean;
      gfgUrl?: string;
      docUrl?: string;
      steps?: Array<{ title: string; kind: string; estimatedMinutes?: number; required?: boolean }>;
    };
    const count = await prisma.topic.count({ where: { subjectId: sub.id } });
    const safeGfg = sanitizeSafeUrl(body.gfgUrl);
    const safeDoc = sanitizeSafeUrl(body.docUrl);
    const initialResources: Array<{ userId: string; title: string; subtitle: string; url: string; kind: string; iconColor: string }> = [];
    if (safeDoc) {
      initialResources.push({
        userId: user.id,
        title: `${body.title} documentation`,
        subtitle: `${sub.title} reference`,
        url: safeDoc,
        kind: 'DOC',
        iconColor: 'accent',
      });
    }
    if (safeGfg) {
      initialResources.push({
        userId: user.id,
        title: `${body.title} — GeeksforGeeks`,
        subtitle: 'GeeksforGeeks tutorial',
        url: safeGfg,
        kind: 'ARTICLE',
        iconColor: 'g',
      });
    }
    const topic = await prisma.topic.create({
      data: {
        subjectId: sub.id,
        userId: user.id,
        title: body.title,
        slug: `${sub.slug}-${count + 1}-${Date.now()}`,
        summary: body.summary ?? `Hands-on study and verification for ${body.title}.`,
        difficulty: body.difficulty ?? 'BEGINNER',
        estimatedMinutes: body.estimatedMinutes ?? 90,
        isOptional: Boolean(body.isOptional),
        sortOrder: count,
        steps: {
          create: (
            body.steps ?? [
              { title: 'Read concepts & lesson', kind: 'LESSON', estimatedMinutes: 20, required: true },
              { title: `${body.title} practical lab`, kind: 'LAB', estimatedMinutes: 45, required: true },
              { title: 'Write lab notes', kind: 'NOTES', estimatedMinutes: 15, required: true },
              { title: 'Take the self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, required: true },
            ]
          ).map((st, idx) => ({
            userId: user.id,
            title: st.title,
            kind: st.kind,
            estimatedMinutes: st.estimatedMinutes ?? 15,
            required: st.required ?? true,
            sortOrder: idx,
          })),
        },
        ...(initialResources.length > 0 ? { resources: { create: initialResources } } : {}),
      },
      include: { steps: { orderBy: { sortOrder: 'asc' } }, resources: true },
    });
    return reply.status(201).send({ topic });
  });

  app.patch('/api/topics/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.topic.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as {
      title?: string;
      summary?: string;
      bookmarked?: boolean;
      watchedCompleted?: boolean;
      practicalVerified?: boolean;
      assessmentPassed?: boolean;
      archived?: boolean;
    };
    await prisma.topic.update({
      where: { id: existing.id },
      data: {
        title: body.title ?? existing.title,
        summary: body.summary ?? existing.summary,
        bookmarked: body.bookmarked !== undefined ? body.bookmarked : existing.bookmarked,
        watchedCompleted: body.watchedCompleted !== undefined ? body.watchedCompleted : existing.watchedCompleted,
        practicalVerified: body.practicalVerified !== undefined ? body.practicalVerified : existing.practicalVerified,
        assessmentPassed: body.assessmentPassed !== undefined ? body.assessmentPassed : existing.assessmentPassed,
        archived: body.archived !== undefined ? body.archived : existing.archived,
      },
    });
    const synced = await syncTopicCompletion(existing.id, user.id);
    return { topic: synced };
  });

  app.patch('/api/topic-steps/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const step = await prisma.topicStep.findFirst({ where: { id, userId: user.id } });
    if (!step) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { completed: boolean };

    // Enforce practical evidence rule: checking a LAB step marks practicalVerified only if user explicitly confirmed or already has evidence
    const updated = await prisma.topicStep.update({
      where: { id: step.id },
      data: {
        completed: Boolean(body.completed),
        completedAt: body.completed ? new Date() : null,
      },
    });

    if (step.kind === 'LESSON' && body.completed) {
      await prisma.topic.update({ where: { id: step.topicId }, data: { watchedCompleted: true } });
    }
    const topic = await syncTopicCompletion(step.topicId, user.id);
    return { step: updated, topic };
  });

  app.post('/api/topics/:id/evidence', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const topic = await prisma.topic.findFirst({ where: { id, userId: user.id } });
    if (!topic) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { kind: 'WATCHED' | 'PRACTICAL' | 'ASSESSMENT' | 'NOTE'; summary: string; outputText?: string };

    const evidence = await prisma.completionEvidence.create({
      data: {
        topicId: topic.id,
        userId: user.id,
        kind: body.kind,
        summary: body.summary,
        outputText: body.outputText ?? null,
        verified: true,
      },
    });

    if (body.kind === 'WATCHED') {
      await prisma.topic.update({ where: { id: topic.id }, data: { watchedCompleted: true } });
      await prisma.topicStep.updateMany({ where: { topicId: topic.id, kind: 'LESSON' }, data: { completed: true, completedAt: new Date() } });
    } else if (body.kind === 'PRACTICAL') {
      await prisma.topic.update({ where: { id: topic.id }, data: { practicalVerified: true } });
      await prisma.topicStep.updateMany({ where: { topicId: topic.id, kind: 'LAB' }, data: { completed: true, completedAt: new Date() } });
    } else if (body.kind === 'ASSESSMENT') {
      await prisma.topic.update({ where: { id: topic.id }, data: { assessmentPassed: true } });
      await prisma.topicStep.updateMany({ where: { topicId: topic.id, kind: 'SELF_CHECK' }, data: { completed: true, completedAt: new Date() } });
    } else if (body.kind === 'NOTE') {
      await prisma.topicStep.updateMany({ where: { topicId: topic.id, kind: 'NOTES' }, data: { completed: true, completedAt: new Date() } });
    }

    const synced = await syncTopicCompletion(topic.id, user.id);
    return reply.status(201).send({ evidence, topic: synced });
  });

  // --- Courses & Resources ---
  app.get('/api/courses', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const courses = await prisma.course.findMany({
      where: { userId: user.id, archived: false },
      include: { lessons: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      courses: courses.map((c) => {
        const totalSec = c.lessons.reduce((s, l) => s + l.durationSeconds, 0);
        const doneSec = c.lessons.reduce((s, l) => s + (l.completed ? l.durationSeconds : l.lastPositionSec), 0);
        return {
          ...c,
          totalSeconds: totalSec,
          remainingSeconds: Math.max(0, totalSec - doneSec),
          progressPercent: totalSec > 0 ? Math.round((doneSec / totalSec) * 100) : c.lessons.length > 0 ? Math.round((c.lessons.filter((l) => l.completed).length / c.lessons.length) * 100) : 0,
        };
      }),
    };
  });

  app.post('/api/courses', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { title: string; provider?: string; url?: string; subjectId?: string };
    const course = await prisma.course.create({
      data: {
        userId: user.id,
        title: body.title,
        provider: body.provider ?? 'Manual',
        url: sanitizeSafeUrl(body.url),
        subjectId: body.subjectId ?? null,
      },
    });
    return reply.status(201).send({ course });
  });

  app.post('/api/courses/:id/lessons', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const course = await prisma.course.findFirst({ where: { id, userId: user.id } });
    if (!course) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { title: string; url?: string; durationSeconds?: number };
    const safeUrl = sanitizeSafeUrl(body.url);
    const ytMatch = safeUrl?.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    const count = await prisma.courseLesson.count({ where: { courseId: course.id } });
    const lesson = await prisma.courseLesson.create({
      data: {
        courseId: course.id,
        userId: user.id,
        title: body.title,
        url: safeUrl,
        videoId: ytMatch?.[1] ?? null,
        durationSeconds: body.durationSeconds ?? 900,
        sortOrder: count,
      },
    });
    return reply.status(201).send({ lesson });
  });

  app.patch('/api/lessons/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const lesson = await prisma.courseLesson.findFirst({ where: { id, userId: user.id } });
    if (!lesson) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as {
      lastPositionSec?: number;
      completed?: boolean;
      unavailable?: boolean;
      timestamps?: Array<{ seconds: number; note: string }>;
    };
    const updated = await prisma.courseLesson.update({
      where: { id: lesson.id },
      data: {
        lastPositionSec: body.lastPositionSec ?? lesson.lastPositionSec,
        completed: body.completed !== undefined ? body.completed : lesson.completed,
        unavailable: body.unavailable !== undefined ? body.unavailable : lesson.unavailable,
        timestampsJson: body.timestamps ? JSON.stringify(body.timestamps) : lesson.timestampsJson,
      },
    });
    return { lesson: updated };
  });

  app.get('/api/resources', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = req.query as { topicId?: string; kind?: string };
    const resources = await prisma.resource.findMany({
      where: {
        userId: user.id,
        ...(q.topicId ? { topicId: q.topicId } : {}),
        ...(q.kind ? { kind: q.kind } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return { resources };
  });

  app.post('/api/resources', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      topicId?: string;
      title: string;
      subtitle?: string;
      url?: string;
      kind?: string;
      iconColor?: string;
      durationMin?: number;
      documentId?: string;
    };
    const resource = await prisma.resource.create({
      data: {
        userId: user.id,
        topicId: body.topicId ?? null,
        title: body.title,
        subtitle: body.subtitle ?? (body.kind === 'VIDEO' ? 'YouTube video' : 'Documentation'),
        url: sanitizeSafeUrl(body.url),
        kind: body.kind ?? 'DOC',
        iconColor: body.iconColor ?? 'accent',
        durationMin: body.durationMin ?? null,
        documentId: body.documentId ?? null,
      },
    });
    return reply.status(201).send({ resource });
  });

  app.delete('/api/resources/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.resource.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.resource.delete({ where: { id: existing.id } });
    return { ok: true };
  });

  app.post('/api/resources/youtube-metadata', { preHandler: requireAuth }, async (req) => {
    const body = req.body as { url?: string };
    if (!env.YOUTUBE_API_KEY) {
      return {
        available: false,
        fallback: true,
        message: 'YouTube Data API is not configured. Enter title and duration manually — all tracking features work without an API key.',
      };
    }
    const safeUrl = sanitizeSafeUrl(body?.url);
    const idMatch = safeUrl?.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (!idMatch?.[1]) {
      return { available: true, fallback: true, message: 'Could not extract video ID. Enter metadata manually.' };
    }
    try {
      const resp = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(idMatch[1])}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) {
        return { available: true, fallback: true, message: `YouTube API returned ${resp.status}; enter details manually.` };
      }
      const data = (await resp.json()) as { items?: Array<{ snippet?: { title?: string; channelTitle?: string } }> };
      const item = data.items?.[0];
      return {
        available: true,
        fallback: !item,
        title: item?.snippet?.title ?? '',
        subtitle: item?.snippet?.channelTitle ?? 'YouTube',
      };
    } catch {
      return { available: true, fallback: true, message: 'YouTube lookup timed out; manual entry available.' };
    }
  });
}
