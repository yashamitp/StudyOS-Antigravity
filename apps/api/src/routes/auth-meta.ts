import type { FastifyInstance } from 'fastify';
import { prisma } from '@studyos/db';
import { seedStarterDevOpsCurriculum } from '@studyos/db/starter';
import { OnboardingSchema, toLocalDateKey } from '@studyos/shared';
import { calculateLevelFromXp } from '@studyos/domain';
import {
  env,
  isAiProviderConfigured,
  isGoogleOAuthConfigured,
  isSmtpConfigured,
  isWebPushConfigured,
} from '../env.js';
import { requireAuth } from '../middleware/requireAuth.js';

export async function registerAuthMetaRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, status: 'healthy', timestamp: new Date().toISOString() };
  });

  app.get('/api/auth/capabilities', async () => {
    const ownerSettings = await prisma.userSettings.findFirst({
      where: { user: { role: 'OWNER' } },
      select: { allowRegistration: true },
    });
    const registrationOpen = ownerSettings ? ownerSettings.allowRegistration : env.ALLOW_REGISTRATION;
    return {
      googleEnabled: isGoogleOAuthConfigured(),
      showAllLoginProviders: env.STUDYOS_SHOW_ALL_LOGIN_PROVIDERS,
      registrationOpen,
      smtpConfigured: isSmtpConfigured(),
      webPushConfigured: isWebPushConfigured(),
      webPushPublicKey: env.VAPID_PUBLIC_KEY || null,
      aiConfigured: isAiProviderConfigured(),
      aiProvider: env.AI_PROVIDER,
      githubConfigured: Boolean(env.GITHUB_TOKEN),
      youtubeConfigured: Boolean(env.YOUTUBE_API_KEY),
    };
  });

  app.get('/api/me', { preHandler: requireAuth }, async (req) => {
    const { user, settings, now } = req.authCtx!;
    const todayKey = toLocalDateKey(now, settings.timeZone);

    const [openTasksCount, dueDecksRaw, unreadNotificationsCount, activeFocus, xpAgg] = await Promise.all([
      prisma.task.count({
        where: {
          userId: user.id,
          deletedAt: null,
          status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] },
        },
      }),
      prisma.reviewCard.findMany({
        where: {
          userId: user.id,
          dueDate: { lte: todayKey },
          OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: todayKey } }],
        },
        select: { deckId: true },
        distinct: ['deckId'],
      }),
      prisma.notification.count({
        where: { userId: user.id, readAt: null, dismissedAt: null },
      }),
      prisma.focusSession.findFirst({
        where: { userId: user.id, activeUserLock: user.id },
        select: { id: true, title: true, status: true, kind: true, plannedMinutes: true },
      }),
      prisma.xpLedgerEntry.aggregate({
        where: { userId: user.id },
        _sum: { deltaXp: true },
      }),
    ]);

    const totalXp = xpAgg._sum.deltaXp ?? 0;

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        role: user.role,
        onboardingCompleted: user.onboardingCompleted,
      },
      settings,
      badges: {
        openTasksCount,
        dueReviewDecksCount: dueDecksRaw.length,
        unreadNotificationsCount,
      },
      activeFocus,
      gamification: {
        totalXp,
        ...calculateLevelFromXp(totalXp),
      },
      localDateKey: todayKey,
    };
  });

  app.post('/api/onboarding', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const parsed = OnboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    const input = parsed.data;
    const weeklyGoalMinutes = input.weekdayTargetMinutes * 6 + input.sundayTargetMinutes;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: input.displayName,
        onboardingCompleted: true,
      },
    });

    const settings = await prisma.userSettings.upsert({
      where: { userId: user.id },
      update: {
        timeZone: input.timeZone,
        weekStartDay: input.weekStartDay,
        weekdayTargetMinutes: input.weekdayTargetMinutes,
        sundayTargetMinutes: input.sundayTargetMinutes,
        lightDayMinutes: input.lightDayMinutes,
        weeklyGoalMinutes,
        reminderEnabled: input.reminderEnabled,
        quietHoursStart: input.quietHoursStart,
        quietHoursEnd: input.quietHoursEnd,
      },
      create: {
        userId: user.id,
        timeZone: input.timeZone,
        weekStartDay: input.weekStartDay,
        weekdayTargetMinutes: input.weekdayTargetMinutes,
        sundayTargetMinutes: input.sundayTargetMinutes,
        lightDayMinutes: input.lightDayMinutes,
        weeklyGoalMinutes,
        reminderEnabled: input.reminderEnabled,
        quietHoursStart: input.quietHoursStart,
        quietHoursEnd: input.quietHoursEnd,
      },
    });

    if (input.importStarterPath) {
      await seedStarterDevOpsCurriculum(prisma, user.id);
    }

    return { ok: true, settings, importedStarterPath: input.importStarterPath };
  });

  app.get('/api/sessions/auth', { preHandler: requireAuth }, async (req) => {
    const { user, sessionId } = req.authCtx!;
    const sessions = await prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, ipAddress: true, userAgent: true, createdAt: true, expiresAt: true },
    });
    return {
      sessions: sessions.map((s) => ({ ...s, current: s.id === sessionId })),
    };
  });

  app.delete('/api/sessions/auth/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.session.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Session not found' });
    await prisma.session.delete({ where: { id: existing.id } });
    return { ok: true };
  });
}
