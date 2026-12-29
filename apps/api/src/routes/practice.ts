import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import { RateCardSchema, addDaysToDateKey, toLocalDateKey } from '@studyos/shared';
import { computeNextCardSchedule } from '@studyos/domain';
import { requireAuth } from '../middleware/requireAuth.js';

export async function registerPracticeRoutes(app: FastifyInstance) {
  // --- Spaced Revision Decks & Cards ---
  app.get('/api/reviews/decks', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const decks = await prisma.reviewDeck.findMany({
      where: { userId: user.id },
      include: { cards: true },
      orderBy: { createdAt: 'asc' },
    });

    return {
      todayKey,
      decks: decks.map((d) => {
        const dueCount = d.cards.filter(
          (c) => c.dueDate <= todayKey && (!c.snoozedUntil || c.snoozedUntil <= todayKey)
        ).length;
        const weakCount = d.cards.filter((c) => c.lapses > 0 || c.stepIndex === 0).length;
        return {
          id: d.id,
          title: d.title,
          subjectId: d.subjectId,
          subjectName: d.subjectName,
          icon: d.icon,
          colorTone: d.colorTone,
          description: d.description,
          totalCards: d.cards.length,
          dueCount,
          weakCount,
        };
      }),
    };
  });

  app.post('/api/reviews/decks', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as { title: string; subjectId?: string; subjectName?: string; icon?: string; colorTone?: string; description?: string };
    const deck = await prisma.reviewDeck.create({
      data: {
        userId: user.id,
        subjectId: body.subjectId ?? null,
        title: body.title,
        subjectName: body.subjectName ?? 'Linux',
        icon: body.icon ?? 'terminal',
        colorTone: body.colorTone ?? 'blue',
        description: body.description ?? null,
      },
    });
    return reply.status(201).send({ deck });
  });

  app.get('/api/reviews/queue', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const q = req.query as { deckId?: string; weakOnly?: string; includeUpcoming?: string };

    const cards = await prisma.reviewCard.findMany({
      where: {
        userId: user.id,
        ...(q.deckId ? { deckId: q.deckId } : {}),
        ...(q.includeUpcoming === 'true'
          ? {}
          : {
              dueDate: { lte: todayKey },
              OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: todayKey } }],
            }),
        ...(q.weakOnly === 'true' ? { OR: [{ lapses: { gt: 0 } }, { stepIndex: 0 }] } : {}),
      },
      include: { deck: { select: { id: true, title: true, subjectName: true, colorTone: true } } },
      orderBy: [{ dueDate: 'asc' }, { lapses: 'desc' }],
    });

    const recentRatings = await prisma.cardRatingEvent.findMany({
      where: { userId: user.id, undoneAt: null },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    return { todayKey, cards, recentRatings, intervals: JSON.parse(settings.reviewIntervalsJson || '[1,3,7,14,30]') };
  });

  app.post('/api/reviews/cards', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const body = req.body as { deckId: string; front: string; back: string; hint?: string; dueDate?: string; sourceDocId?: string };
    const deck = await prisma.reviewDeck.findFirst({ where: { id: body.deckId, userId: user.id } });
    if (!deck) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Deck not found' });

    const card = await prisma.reviewCard.create({
      data: {
        deckId: deck.id,
        userId: user.id,
        sourceDocId: body.sourceDocId ?? null,
        front: body.front,
        back: body.back,
        hint: body.hint ?? null,
        stepIndex: 0,
        dueDate: body.dueDate ?? todayKey,
      },
    });
    return reply.status(201).send({ card });
  });

  app.post('/api/cards/:id/rate', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const parsed = RateCardSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;

    // Duplicate submission protection
    if (input.idempotencyKey) {
      const existingRating = await prisma.cardRatingEvent.findUnique({
        where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: input.idempotencyKey } },
      });
      if (existingRating) {
        return { ok: true, idempotentReplay: true, ratingEvent: existingRating };
      }
    }

    const card = await prisma.reviewCard.findFirst({ where: { id, userId: user.id } });
    if (!card) return reply.status(404).send({ code: 'NOT_FOUND' });

    const reviewDate = input.reviewDate ?? toLocalDateKey(now, settings.timeZone);
    const intervals = JSON.parse(settings.reviewIntervalsJson || '[1,3,7,14,30]') as number[];

    const calc = computeNextCardSchedule(
      { stepIndex: card.stepIndex, dueDate: card.dueDate, repetitions: card.repetitions, lapses: card.lapses },
      input.rating,
      reviewDate,
      intervals
    );

    const [updatedCard, ratingEvent] = await prisma.$transaction([
      prisma.reviewCard.update({
        where: { id: card.id },
        data: {
          stepIndex: calc.next.stepIndex,
          dueDate: calc.next.dueDate,
          repetitions: calc.next.repetitions,
          lapses: calc.next.lapses,
          snoozedUntil: null,
          lastReviewedAt: now,
        },
      }),
      prisma.cardRatingEvent.create({
        data: {
          cardId: card.id,
          userId: user.id,
          rating: input.rating,
          previousStep: calc.previous.stepIndex,
          nextStep: calc.next.stepIndex,
          previousDueDate: calc.previous.dueDate,
          nextDueDate: calc.next.dueDate,
          reviewDate,
          idempotencyKey: input.idempotencyKey ?? null,
        },
      }),
    ]);

    return {
      ok: true,
      card: updatedCard,
      ratingEvent,
      intervalDays: calc.intervalDays,
      retryInSession: calc.retryInSession,
    };
  });

  app.post('/api/cards/:id/undo', { preHandler: requireAuth }, async (req, reply) => {
    const { user, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const card = await prisma.reviewCard.findFirst({ where: { id, userId: user.id } });
    if (!card) return reply.status(404).send({ code: 'NOT_FOUND' });

    const latest = await prisma.cardRatingEvent.findFirst({
      where: { cardId: card.id, userId: user.id, undoneAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!latest) return reply.status(404).send({ code: 'NO_RATING_TO_UNDO' });

    const [restoredCard] = await prisma.$transaction([
      prisma.reviewCard.update({
        where: { id: card.id },
        data: {
          stepIndex: latest.previousStep,
          dueDate: latest.previousDueDate,
          repetitions: Math.max(0, card.repetitions - 1),
          lapses: latest.rating === 'FORGOT' ? Math.max(0, card.lapses - 1) : card.lapses,
        },
      }),
      prisma.cardRatingEvent.update({
        where: { id: latest.id },
        data: { undoneAt: now },
      }),
    ]);

    return { ok: true, card: restoredCard };
  });

  app.post('/api/cards/:id/snooze', { preHandler: requireAuth }, async (req, reply) => {
    const { user, settings, now } = req.authCtx!;
    const { id } = req.params as { id: string };
    const body = req.body as { days?: number };
    const card = await prisma.reviewCard.findFirst({ where: { id, userId: user.id } });
    if (!card) return reply.status(404).send({ code: 'NOT_FOUND' });
    const todayKey = toLocalDateKey(now, settings.timeZone);
    const snoozedUntil = addDaysToDateKey(todayKey, Math.max(1, body.days ?? 1));
    const updated = await prisma.reviewCard.update({ where: { id: card.id }, data: { snoozedUntil } });
    return { card: updated };
  });

  // --- Question Bank, Quizzes & Mock Interviews ---
  app.get('/api/questions', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = req.query as {
      subjectName?: string;
      topicId?: string;
      difficulty?: string;
      kind?: string;
      difficultOnly?: string;
      search?: string;
    };
    const searchTrim = (q.search || '').trim();
    const baseWhere = {
      userId: user.id,
      ...(q.subjectName ? { subjectName: q.subjectName } : {}),
      ...(q.topicId ? { topicId: q.topicId } : {}),
    };
    const [questions, subjects, scopedDiffCounts] = await Promise.all([
      prisma.question.findMany({
        where: {
          ...baseWhere,
          ...(q.difficulty ? { difficulty: q.difficulty.toUpperCase() } : {}),
          ...(q.kind ? { kind: q.kind } : {}),
          ...(q.difficultOnly === 'true' ? { isDifficult: true } : {}),
          ...(searchTrim
            ? {
                OR: [
                  { prompt: { contains: searchTrim, mode: 'insensitive' } },
                  { correctAnswer: { contains: searchTrim, mode: 'insensitive' } },
                  { explanation: { contains: searchTrim, mode: 'insensitive' } },
                  { subjectName: { contains: searchTrim, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          topic: { select: { id: true, title: true } },
        },
        orderBy: [{ subjectName: 'asc' }, { difficulty: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.subject.findMany({
        where: { userId: user.id, archived: false },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          title: true,
          topics: {
            where: { archived: false },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, title: true },
          },
        },
      }),
      prisma.question.groupBy({
        by: ['difficulty'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const subjectSet = new Set<string>(subjects.map((s) => s.title));
    for (const item of questions) {
      if (item.subjectName) subjectSet.add(item.subjectName);
    }

    const topicOptions = subjects.flatMap((s) =>
      s.topics.map((t) => ({ id: t.id, title: t.title, subjectId: s.id, subjectName: s.title }))
    );

    const byDifficulty = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const row of scopedDiffCounts) {
      const k = row.difficulty.toUpperCase() as keyof typeof byDifficulty;
      if (k in byDifficulty) byDifficulty[k] = row._count._all;
    }

    return {
      questions: questions.map((item) => ({
        ...item,
        topicTitle: item.topic?.title ?? null,
        options: JSON.parse(item.optionsJson || '[]') as string[],
      })),
      filters: {
        subjects: Array.from(subjectSet),
        topics: topicOptions,
      },
      stats: {
        total: byDifficulty.EASY + byDifficulty.MEDIUM + byDifficulty.HARD,
        byDifficulty,
      },
    };
  });

  app.post('/api/questions', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      subjectId?: string;
      topicId?: string;
      subjectName?: string;
      kind?: string;
      difficulty?: string;
      prompt: string;
      options?: string[];
      correctAnswer: string;
      explanation: string;
      rubric?: string;
    };
    let resolvedSubjectId: string | null = null;
    let resolvedSubjectName = body.subjectName?.trim() || 'Linux';
    let resolvedTopicId: string | null = null;

    if (body.topicId) {
      const topic = await prisma.topic.findFirst({
        where: { id: body.topicId, userId: user.id },
        include: { subject: { select: { id: true, title: true } } },
      });
      if (!topic) return reply.status(404).send({ code: 'TOPIC_NOT_FOUND', message: 'Selected topic not found' });
      resolvedTopicId = topic.id;
      resolvedSubjectId = topic.subject.id;
      resolvedSubjectName = topic.subject.title;
    } else if (body.subjectId) {
      const sub = await prisma.subject.findFirst({ where: { id: body.subjectId, userId: user.id } });
      if (!sub) return reply.status(404).send({ code: 'SUBJECT_NOT_FOUND', message: 'Selected subject not found' });
      resolvedSubjectId = sub.id;
      resolvedSubjectName = sub.title;
    }

    const diffRaw = (body.difficulty || 'MEDIUM').toUpperCase();
    const difficulty = diffRaw === 'EASY' || diffRaw === 'HARD' ? diffRaw : 'MEDIUM';

    const question = await prisma.question.create({
      data: {
        userId: user.id,
        subjectId: resolvedSubjectId,
        topicId: resolvedTopicId,
        subjectName: resolvedSubjectName,
        kind: body.kind ?? 'MCQ',
        difficulty,
        prompt: body.prompt,
        optionsJson: JSON.stringify(body.options ?? []),
        correctAnswer: body.correctAnswer,
        explanation: body.explanation,
        rubric: body.rubric ?? null,
      },
      include: { topic: { select: { id: true, title: true } } },
    });
    return reply.status(201).send({
      question: {
        ...question,
        topicTitle: question.topic?.title ?? null,
        options: JSON.parse(question.optionsJson || '[]') as string[],
      },
    });
  });

  app.patch('/api/questions/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.question.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as { isDifficult?: boolean };
    const updated = await prisma.question.update({
      where: { id: existing.id },
      data: { isDifficult: body.isDifficult !== undefined ? body.isDifficult : existing.isDifficult },
    });
    return { question: updated };
  });

  app.post('/api/quizzes/submit', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      topicId?: string;
      subjectName?: string;
      answers: Array<{ questionId: string; answer: string; confidence?: number }>;
    };
    const qIds = (body.answers || []).map((a) => a.questionId);
    const questions = await prisma.question.findMany({ where: { userId: user.id, id: { in: qIds } } });
    const byId = new Map(questions.map((q) => [q.id, q]));

    let correctCount = 0;
    let confSum = 0;
    let confCount = 0;
    const graded = (body.answers || []).map((ans) => {
      const q = byId.get(ans.questionId);
      const correct = q ? ans.answer.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase() : false;
      if (correct) correctCount += 1;
      if (ans.confidence) {
        confSum += ans.confidence;
        confCount += 1;
      }
      return {
        questionId: ans.questionId,
        answer: ans.answer,
        correct,
        correctAnswer: q?.correctAnswer ?? '',
        explanation: q?.explanation ?? '',
        confidence: ans.confidence ?? null,
      };
    });

    const attempt = await prisma.quizAttempt.create({
      data: {
        userId: user.id,
        topicId: body.topicId ?? null,
        subjectName: body.subjectName ?? questions[0]?.subjectName ?? 'General',
        totalQuestions: graded.length,
        correctCount,
        confidenceAvg: confCount > 0 ? confSum / confCount : null,
        answersJson: JSON.stringify(graded),
      },
    });

    const passed = graded.length > 0 && correctCount / graded.length >= 0.7;
    if (passed && body.topicId) {
      await prisma.topic.updateMany({ where: { id: body.topicId, userId: user.id }, data: { assessmentPassed: true } });
      await prisma.topicStep.updateMany({
        where: { topicId: body.topicId, userId: user.id, kind: 'SELF_CHECK' },
        data: { completed: true, completedAt: new Date() },
      });
    }

    return reply.status(201).send({ attempt, graded, passed });
  });

  app.get('/api/interviews', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const interviews = await prisma.mockInterview.findMany({
      where: { userId: user.id },
      orderBy: { startedAt: 'desc' },
    });
    return { interviews };
  });

  app.post('/api/interviews/start', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      title?: string;
      subjectName?: string;
      topicId?: string;
      difficulty?: string;
      durationMinutes?: number;
    };
    const questions = await prisma.question.findMany({
      where: {
        userId: user.id,
        ...(body.subjectName && body.subjectName !== 'ALL' ? { subjectName: body.subjectName } : {}),
        ...(body.topicId ? { topicId: body.topicId } : {}),
        ...(body.difficulty && body.difficulty !== 'ALL' ? { difficulty: body.difficulty.toUpperCase() } : {}),
      },
      include: { topic: { select: { title: true } } },
      take: 6,
    });
    const strictnessLabel =
      body.difficulty && body.difficulty !== 'ALL' ? ` (${body.difficulty})` : '';
    const interview = await prisma.mockInterview.create({
      data: {
        userId: user.id,
        title:
          body.title ||
          `${body.subjectName && body.subjectName !== 'ALL' ? body.subjectName : 'DevOps'}${strictnessLabel} mock interview`,
        subjectName: body.subjectName && body.subjectName !== 'ALL' ? body.subjectName : 'All DevOps',
        durationMinutes: body.durationMinutes ?? 30,
        questionsJson: JSON.stringify(
          questions.map((q) => ({
            questionId: q.id,
            prompt: q.prompt,
            subjectName: q.subjectName,
            topicTitle: q.topic?.title ?? null,
            difficulty: q.difficulty,
            rubric: q.rubric || q.explanation,
            answer: '',
            selfScore: null,
          }))
        ),
      },
    });
    return reply.status(201).send({ interview });
  });

  app.post('/api/interviews/:id/complete', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.mockInterview.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as {
      responses: Array<{ questionId: string; prompt: string; answer: string; selfScore: number; rubric?: string }>;
      notes?: string;
    };
    const scores = (body.responses || []).map((r) => Math.max(0, Math.min(5, r.selfScore || 0)));
    const scorePercent = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / (scores.length * 5)) * 100) : 0;
    const updated = await prisma.mockInterview.update({
      where: { id: existing.id },
      data: {
        status: 'COMPLETED',
        questionsJson: JSON.stringify(body.responses || []),
        scorePercent,
        notes: body.notes ?? null,
        completedAt: new Date(),
      },
    });
    return { interview: updated };
  });

  app.get('/api/interviews/readiness', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const [attempts, interviews, verifiedLabs, ratings] = await Promise.all([
      prisma.quizAttempt.findMany({ where: { userId: user.id } }),
      prisma.mockInterview.findMany({ where: { userId: user.id, status: 'COMPLETED' } }),
      prisma.practicalLab.findMany({ where: { userId: user.id, status: 'VERIFIED' }, include: { subject: true } }),
      prisma.cardRatingEvent.findMany({ where: { userId: user.id, undoneAt: null } }),
    ]);

    const bySubject = new Map<string, { subject: string; quizCorrect: number; quizTotal: number; verifiedLabs: number; mockAvg: number | null; mockCount: number }>();
    const ensure = (s: string) => {
      if (!bySubject.has(s)) bySubject.set(s, { subject: s, quizCorrect: 0, quizTotal: 0, verifiedLabs: 0, mockAvg: null, mockCount: 0 });
      return bySubject.get(s)!;
    };

    for (const a of attempts) {
      const row = ensure(a.subjectName);
      row.quizCorrect += a.correctCount;
      row.quizTotal += a.totalQuestions;
    }
    for (const l of verifiedLabs) {
      const row = ensure(l.subject?.title ?? 'General');
      row.verifiedLabs += 1;
    }
    for (const iv of interviews) {
      const row = ensure(iv.subjectName);
      const prevSum = (row.mockAvg ?? 0) * row.mockCount;
      row.mockCount += 1;
      row.mockAvg = Math.round((prevSum + (iv.scorePercent ?? 0)) / row.mockCount);
    }

    const retainedCount = ratings.filter((r) => r.rating === 'EASY' || r.rating === 'MASTERED' || r.rating === 'PARTIAL').length;
    const recallRatePercent = ratings.length > 0 ? Math.round((retainedCount / ratings.length) * 100) : null;

    return {
      disclaimer: 'Evidence-based practice readiness derived strictly from your recorded quizzes, verified labs, reviews, and mock interviews (never an employment probability).',
      sampleSize: {
        quizAttempts: attempts.length,
        mockInterviews: interviews.length,
        verifiedLabs: verifiedLabs.length,
        cardRatings: ratings.length,
      },
      recallRatePercent,
      bySubject: Array.from(bySubject.values()).map((r) => ({
        ...r,
        quizAccuracyPercent: r.quizTotal > 0 ? Math.round((r.quizCorrect / r.quizTotal) * 100) : null,
      })),
    };
  });
}
