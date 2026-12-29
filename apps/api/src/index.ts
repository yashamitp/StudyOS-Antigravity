import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { env } from './env.js';
import { auth } from './auth.js';
import { processNextJob, schedulePeriodicChecks } from './worker.js';
import { registerAuthMetaRoutes } from './routes/auth-meta.js';
import { registerDashboardRoutes } from './routes/dashboard.js';
import { registerPlanningRoutes } from './routes/planning.js';
import { registerTaskRoutes } from './routes/tasks.js';
import { registerFocusRoutes } from './routes/focus.js';
import { registerCurriculumRoutes } from './routes/curriculum.js';
import { registerKnowledgeRoutes } from './routes/knowledge.js';
import { registerPracticeRoutes } from './routes/practice.js';
import { registerAnalyticsProjectsOpsRoutes } from './routes/analytics-projects-ops.js';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'test' ? 'error' : 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    },
  });

  const allowedOrigins = Array.from(
    new Set(
      [
        env.APP_ORIGIN,
        env.BETTER_AUTH_URL,
        env.VERCEL_PREVIEW_ORIGIN,
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:4173',
      ].filter(Boolean)
    )
  );

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: env.MAX_UPLOAD_BYTES } });
  await app.register(rateLimit, {
    max: env.STUDYOS_TEST_MODE ? 2000 : 200,
    timeWindow: '1 minute',
  });

  // Security headers
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('X-Frame-Options', 'DENY');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    return payload;
  });

  // Mount Better Auth handler for /api/auth/*
  app.all('/api/auth/*', async (req, reply) => {
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || 'http';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host;
    const requestOrigin = host ? `${proto}://${host}` : env.BETTER_AUTH_URL;
    const url = new URL(req.url, requestOrigin);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
      else headers.set(k, v);
    }

    const body =
      req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined
        ? typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body)
        : undefined;

    const webReq = new Request(url.toString(), {
      method: req.method,
      headers,
      body,
    });

    const webRes = await auth.handler(webReq);
    reply.status(webRes.status);
    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        const existing = reply.getHeader('set-cookie');
        if (existing) {
          reply.header('set-cookie', Array.isArray(existing) ? [...existing, value] : [String(existing), value]);
        } else {
          reply.header('set-cookie', value);
        }
      } else {
        reply.header(key, value);
      }
    });
    const text = await webRes.text();
    return reply.send(text);
  });

  await registerAuthMetaRoutes(app);
  await registerDashboardRoutes(app);
  await registerPlanningRoutes(app);
  await registerTaskRoutes(app);
  await registerFocusRoutes(app);
  await registerCurriculumRoutes(app);
  await registerKnowledgeRoutes(app);
  await registerPracticeRoutes(app);
  await registerAnalyticsProjectsOpsRoutes(app);

  // Optional Vercel Cron / scheduled trigger for durable PostgreSQL worker jobs
  app.get('/api/internal/worker/run', async (req, reply) => {
    if (!env.CRON_SECRET) {
      return reply.status(503).send({ code: 'CRON_NOT_CONFIGURED', message: 'Set CRON_SECRET to enable HTTP worker triggers.' });
    }
    if (req.headers.authorization !== `Bearer ${env.CRON_SECRET}`) {
      return reply.status(401).send({ code: 'UNAUTHORIZED' });
    }
    await schedulePeriodicChecks();
    let processed = 0;
    while (processed < 25) {
      const ran = await processNextJob();
      if (!ran) break;
      processed += 1;
    }
    return { ok: true, processed };
  });

  return app;
}

let cachedAppPromise: Promise<FastifyInstance> | null = null;
function getReadyApp(): Promise<FastifyInstance> {
  if (!cachedAppPromise) {
    cachedAppPromise = buildApp().then(async (app) => {
      await app.ready();
      return app;
    });
  }
  return cachedAppPromise;
}

/** Serverless / Vercel Function entrypoint for Fastify */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getReadyApp();
  app.server.emit('request', req, res);
}

const isDirectEntry =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry && !env.IS_VERCEL && !process.env.VITEST) {
  buildApp()
    .then((app) => app.listen({ port: env.API_PORT, host: '0.0.0.0' }))
    .then(() => {
      console.log(`[api] StudyOS API listening on http://127.0.0.1:${env.API_PORT}`);
    })
    .catch((err) => {
      console.error('[api] Fatal startup error:', err);
      process.exit(1);
    });
}
