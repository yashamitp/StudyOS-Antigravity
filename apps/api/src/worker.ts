/**
 * Durable PostgreSQL background job worker (Section 4 & 7.I).
 * Supports retries with backoff, deduplication, atomic locking, quiet-hours respect,
 * in-app reminders, optional VAPID Web Push, and visible failed-job status.
 */
import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webPush from 'web-push';
import { prisma } from '@studyos/db';
import { addDaysToDateKey, getLocalParts, toLocalDateKey } from '@studyos/shared';
import { env, isWebPushConfigured } from './env.js';

const WORKER_ID = `worker-${os.hostname()}-${process.pid}`;

if (isWebPushConfigured()) {
  webPush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}

function isInQuietHours(now: Date, timeZone: string, startHHMM: string, endHHMM: string): boolean {
  const p = getLocalParts(now, timeZone);
  const curMin = p.hour * 60 + p.minute;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const startMin = (sh ?? 22) * 60 + (sm ?? 30);
  const endMin = (eh ?? 7) * 60 + (em ?? 0);
  if (startMin <= endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}

/** Enqueue periodic reminder & overdue review jobs with deduplication */
export async function schedulePeriodicChecks(now = new Date()) {
  const users = await prisma.user.findMany({ include: { settings: true } });
  for (const u of users) {
    const s = u.settings;
    if (!s || !s.reminderEnabled) continue;
    const todayKey = toLocalDateKey(now, s.timeZone);
    if (isInQuietHours(now, s.timeZone, s.quietHoursStart, s.quietHoursEnd)) continue;

    // Due review cards reminder (deduplicated per local day)
    const dueCount = await prisma.reviewCard.count({ where: { userId: u.id, dueDate: { lte: todayKey } } });
    if (dueCount > 0) {
      const dedupeKey = `due-reviews:${u.id}:${todayKey}`;
      await prisma.backgroundJob.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          userId: u.id,
          type: 'SEND_REMINDER',
          dedupeKey,
          payloadJson: JSON.stringify({
            kind: 'REMINDER',
            title: `${dueCount} review card${dueCount > 1 ? 's' : ''} due today`,
            body: 'Take 10–15 minutes to keep your retention streak intact.',
            href: '/review',
            notifDedupeKey: dedupeKey,
          }),
        },
      });
    }

    // Overdue tasks reminder
    const overdueCount = await prisma.task.count({
      where: { userId: u.id, deletedAt: null, status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { lt: todayKey } },
    });
    if (overdueCount > 0) {
      const dedupeKey = `overdue-tasks:${u.id}:${todayKey}`;
      await prisma.backgroundJob.upsert({
        where: { dedupeKey },
        update: {},
        create: {
          userId: u.id,
          type: 'SEND_REMINDER',
          dedupeKey,
          payloadJson: JSON.stringify({
            kind: 'OVERDUE',
            title: `${overdueCount} overdue task${overdueCount > 1 ? 's' : ''}`,
            body: 'Review and reschedule or archive carryover tasks from your planner.',
            href: '/tasks?view=overdue',
            notifDedupeKey: dedupeKey,
          }),
        },
      });
    }

    // Auto-reschedule missed sessions when user opted in
    if (s.autoRescheduleMissed) {
      const yesterdayKey = addDaysToDateKey(todayKey, -1);
      const missed = await prisma.scheduledOccurrence.findMany({
        where: { userId: u.id, dateKey: yesterdayKey, status: 'PLANNED' },
      });
      for (const occ of missed) {
        const dedupeKey = `auto-reschedule:${occ.id}`;
        await prisma.backgroundJob.upsert({
          where: { dedupeKey },
          update: {},
          create: {
            userId: u.id,
            type: 'AUTO_RESCHEDULE',
            dedupeKey,
            payloadJson: JSON.stringify({ occurrenceId: occ.id, targetDate: todayKey }),
          },
        });
      }
    }
  }
}

export async function processNextJob(now = new Date()): Promise<boolean> {
  const candidate = await prisma.backgroundJob.findFirst({
    where: { status: 'PENDING', runAt: { lte: now } },
    orderBy: { runAt: 'asc' },
  });
  if (!candidate) return false;

  // Optimistic lock claim
  const claimed = await prisma.backgroundJob.updateMany({
    where: { id: candidate.id, status: 'PENDING' },
    data: { status: 'RUNNING', lockedAt: now, lockedBy: WORKER_ID, attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return false;

  try {
    const payload = JSON.parse(candidate.payloadJson || '{}') as Record<string, string>;
    if (candidate.type === 'SEND_REMINDER' && candidate.userId) {
      const notif = await prisma.notification.upsert({
        where: {
          userId_dedupeKey: {
            userId: candidate.userId,
            dedupeKey: payload.notifDedupeKey || candidate.id,
          },
        },
        update: {},
        create: {
          userId: candidate.userId,
          kind: payload.kind || 'REMINDER',
          title: payload.title || 'StudyOS Reminder',
          body: payload.body || '',
          href: payload.href || '/dashboard',
          dedupeKey: payload.notifDedupeKey || candidate.id,
        },
      });

      // Best-effort Web Push delivery if configured & subscribed; in-app notification is always guaranteed
      if (isWebPushConfigured()) {
        const subs = await prisma.deviceSubscription.findMany({ where: { userId: candidate.userId } });
        for (const sub of subs) {
          try {
            await webPush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              JSON.stringify({ title: notif.title, body: notif.body, href: notif.href })
            );
          } catch (pushErr) {
            const status = (pushErr as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
              await prisma.deviceSubscription.delete({ where: { id: sub.id } });
            }
          }
        }
      }
    } else if (candidate.type === 'AUTO_RESCHEDULE' && candidate.userId) {
      const occ = await prisma.scheduledOccurrence.findFirst({
        where: { id: payload.occurrenceId, userId: candidate.userId },
      });
      if (occ && occ.status === 'PLANNED') {
        const remaining = Math.max(15, occ.durationMinutes - occ.actualMinutes);
        await prisma.$transaction([
          prisma.scheduledOccurrence.update({ where: { id: occ.id }, data: { status: 'MISSED' } }),
          prisma.scheduledOccurrence.create({
            data: {
              userId: occ.userId,
              taskId: occ.taskId,
              subjectId: occ.subjectId,
              topicId: occ.topicId,
              title: occ.title,
              shortLabel: occ.shortLabel,
              kind: occ.kind,
              dateKey: payload.targetDate!,
              startMinute: occ.startMinute,
              durationMinutes: remaining,
              status: 'PLANNED',
            },
          }),
        ]);
      }
    }

    await prisma.backgroundJob.update({
      where: { id: candidate.id },
      data: { status: 'SUCCEEDED', lockedAt: null, resultJson: JSON.stringify({ processedAt: new Date().toISOString() }) },
    });
    return true;
  } catch (err) {
    const attempts = candidate.attempts + 1;
    const exhausted = attempts >= candidate.maxAttempts;
    const backoffMs = Math.min(3600_000, 15_000 * Math.pow(2, attempts));
    await prisma.backgroundJob.update({
      where: { id: candidate.id },
      data: {
        status: exhausted ? 'FAILED' : 'PENDING',
        runAt: exhausted ? candidate.runAt : new Date(Date.now() + backoffMs),
        lockedAt: null,
        lastError: (err as Error).message,
      },
    });
    return true;
  }
}

async function runLoop() {
  console.log(`[worker] Started durable job worker (${WORKER_ID})`);
  let tick = 0;
  const step = async () => {
    try {
      if (tick % 12 === 0) {
        await schedulePeriodicChecks();
      }
      tick += 1;
      let more = true;
      let count = 0;
      while (more && count < 10) {
        more = await processNextJob();
        count += 1;
      }
    } catch (err) {
      console.error('[worker] Cycle error:', (err as Error).message);
    }
  };

  await step();
  const timer = setInterval(step, 5000);
  const stop = () => {
    clearInterval(timer);
    prisma.$disconnect().finally(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

const isDirectEntry =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  runLoop();
}
