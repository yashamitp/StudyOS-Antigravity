import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { env } from './env.js';
import { auth } from './auth.js';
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

  await app.register(cors, {
    origin: [env.APP_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'],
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
    const url = new URL(req.url, `${env.BETTER_AUTH_URL}`);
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

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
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
