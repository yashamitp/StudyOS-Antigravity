import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { prisma } from '@studyos/db';
import { env, redactSecrets } from '../env.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { sanitizeRichText, sanitizeSafeUrl } from '../sanitize.js';

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

export const LAB_TEMPLATES = [
  {
    kind: 'UBUNTU_VM',
    title: 'Isolated Ubuntu VM setup',
    environment: 'Ubuntu 24.04 LTS VM',
    objective: 'Provision a clean non-root Ubuntu VM with SSH key auth and UFW enabled.',
    checklist: ['Create non-root sudo user', 'Configure SSH key authentication', 'Enable UFW allowing SSH only', 'Take baseline snapshot'],
  },
  {
    kind: 'LINUX_PERMISSIONS',
    title: 'Linux file permissions',
    environment: 'Ubuntu VM',
    objective: 'Configure chmod/chown access rules and verify isolation as a second user.',
    checklist: ['Create a file in the lab directory', 'Set owner and group access with chmod', 'Change the group with chown', 'Verify access as a second user'],
  },
  {
    kind: 'DOCKER_COMPOSE',
    title: 'Docker Compose multi-service stack',
    environment: 'Docker Engine (local VM)',
    objective: 'Run an app + PostgreSQL stack with internal network, healthchecks, and persistent volumes.',
    checklist: ['Write multi-stage Dockerfile', 'Configure Compose internal network', 'Add PostgreSQL healthcheck', 'Verify volume survives recreate'],
  },
  {
    kind: 'NGINX_PROXY',
    title: 'Nginx reverse proxy & TLS',
    environment: 'Ubuntu VM + Nginx',
    objective: 'Proxy frontend and /api on one origin with security headers and upstream health checks.',
    checklist: ['Create server block config', 'Proxy /api to backend port', 'Run nginx -t validation', 'Verify headers with curl -I'],
  },
  {
    kind: 'BACKUP_RESTORE',
    title: 'PostgreSQL backup & restore drill',
    environment: 'Local PostgreSQL',
    objective: 'Run pg_dump and verify full restoration into a fresh isolated database.',
    checklist: ['Dump schema and data with pg_dump', 'Create clean verification database', 'Restore dump with pg_restore/psql', 'Verify row counts match'],
  },
  {
    kind: 'PROMETHEUS_GRAFANA',
    title: 'Prometheus & Grafana metrics',
    environment: 'Docker Compose',
    objective: 'Scrape node_exporter metrics and verify an alert rule in Prometheus.',
    checklist: ['Run node_exporter target', 'Verify UP status in /targets', 'Build CPU/memory dashboard panel', 'Test alert expression'],
  },
  {
    kind: 'LOCAL_K8S',
    title: 'Local Kubernetes deployment lab',
    environment: 'kind / k3s local cluster',
    objective: 'Deploy a 2-replica app with readiness probes and execute a rolling update + rollback.',
    checklist: ['Apply Deployment & Service YAML', 'Confirm pods Ready via kubectl get pods', 'Trigger rollout and verify zero downtime', 'Practice kubectl rollout undo'],
  },
] as const;

export async function registerKnowledgeRoutes(app: FastifyInstance) {
  // --- Notes / Knowledge Base ---
  app.get('/api/notes', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = req.query as { folder?: string; search?: string; bookmarked?: string; topicId?: string };
    const docs = await prisma.document.findMany({
      where: {
        userId: user.id,
        archived: false,
        ...(q.folder ? { folder: q.folder } : {}),
        ...(q.bookmarked === 'true' ? { bookmarked: true } : {}),
        ...(q.topicId ? { topicId: q.topicId } : {}),
        ...(q.search
          ? {
              OR: [
                { title: { contains: q.search, mode: 'insensitive' } },
                { contentMd: { contains: q.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        incomingLinks: { include: { fromDoc: { select: { id: true, title: true } } } },
        outgoingLinks: { include: { toDoc: { select: { id: true, title: true } } } },
        attachments: true,
        _count: { select: { versions: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return {
      notes: docs.map((d) => ({
        ...d,
        tags: JSON.parse(d.tagsJson || '[]') as string[],
        backlinks: d.incomingLinks.map((l) => l.fromDoc),
        links: d.outgoingLinks.map((l) => l.toDoc),
      })),
    };
  });

  app.get('/api/notes/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const doc = await prisma.document.findFirst({
      where: { id, userId: user.id },
      include: {
        versions: { orderBy: { version: 'desc' }, take: 20 },
        incomingLinks: { include: { fromDoc: { select: { id: true, title: true } } } },
        outgoingLinks: { include: { toDoc: { select: { id: true, title: true } } } },
        attachments: true,
      },
    });
    if (!doc) return reply.status(404).send({ code: 'NOT_FOUND' });
    return {
      note: {
        ...doc,
        tags: JSON.parse(doc.tagsJson || '[]') as string[],
        backlinks: doc.incomingLinks.map((l) => l.fromDoc),
      },
    };
  });

  async function syncBacklinks(docId: string, userId: string, text: string) {
    const matches = Array.from(text.matchAll(/\[\[([^\]]+)\]\]/g)).map((m) => m[1]!.trim());
    await prisma.documentLink.deleteMany({ where: { fromDocId: docId } });
    if (matches.length === 0) return;
    const targets = await prisma.document.findMany({
      where: { userId, title: { in: matches }, id: { not: docId } },
      select: { id: true },
    });
    if (targets.length > 0) {
      await prisma.documentLink.createMany({
        skipDuplicates: true,
        data: targets.map((t) => ({ fromDocId: docId, toDocId: t.id })),
      });
    }
  }

  app.post('/api/notes', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      title: string;
      folder?: string;
      tags?: string[];
      contentHtml?: string;
      contentMd?: string;
      subjectId?: string;
      topicId?: string;
      taskId?: string;
      projectId?: string;
      labId?: string;
      videoTimestampSec?: number;
    };
    const safeHtml = sanitizeRichText(body.contentHtml ?? '');
    const md = body.contentMd ?? '';
    const doc = await prisma.document.create({
      data: {
        userId: user.id,
        title: body.title || 'Untitled note',
        folder: body.folder || 'General',
        tagsJson: JSON.stringify(body.tags ?? []),
        contentHtml: safeHtml,
        contentMd: md,
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        taskId: body.taskId ?? null,
        projectId: body.projectId ?? null,
        labId: body.labId ?? null,
        videoTimestampSec: body.videoTimestampSec ?? null,
      },
    });
    await prisma.documentVersion.create({
      data: { documentId: doc.id, userId: user.id, version: 1, title: doc.title, contentHtml: safeHtml, contentMd: md },
    });
    await syncBacklinks(doc.id, user.id, md || safeHtml);
    return reply.status(201).send({ note: doc });
  });

  app.patch('/api/notes/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.document.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });

    const body = req.body as {
      title?: string;
      folder?: string;
      tags?: string[];
      contentHtml?: string;
      contentMd?: string;
      bookmarked?: boolean;
      expectedVersion?: number;
      saveVersionSnapshot?: boolean;
    };

    if (body.expectedVersion !== undefined && body.expectedVersion !== existing.version) {
      return reply.status(409).send({
        code: 'VERSION_CONFLICT',
        message: 'This note was modified in another tab or session. Reload the latest version before overwriting.',
        serverVersion: existing.version,
        serverContentHtml: existing.contentHtml,
      });
    }

    const safeHtml = body.contentHtml !== undefined ? sanitizeRichText(body.contentHtml) : existing.contentHtml;
    const nextMd = body.contentMd !== undefined ? body.contentMd : existing.contentMd;
    const nextVersion = existing.version + 1;

    const updated = await prisma.document.update({
      where: { id: existing.id },
      data: {
        title: body.title ?? existing.title,
        folder: body.folder ?? existing.folder,
        tagsJson: body.tags ? JSON.stringify(body.tags) : existing.tagsJson,
        contentHtml: safeHtml,
        contentMd: nextMd,
        bookmarked: body.bookmarked !== undefined ? body.bookmarked : existing.bookmarked,
        version: nextVersion,
      },
    });

    if (body.saveVersionSnapshot || nextVersion % 5 === 0) {
      await prisma.documentVersion.create({
        data: {
          documentId: existing.id,
          userId: user.id,
          version: nextVersion,
          title: updated.title,
          contentHtml: safeHtml,
          contentMd: nextMd,
        },
      });
    }
    await syncBacklinks(existing.id, user.id, nextMd || safeHtml);

    return { note: updated };
  });

  app.post('/api/notes/:id/restore/:versionId', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id, versionId } = req.params as { id: string; versionId: string };
    const existing = await prisma.document.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const ver = await prisma.documentVersion.findFirst({ where: { id: versionId, documentId: existing.id, userId: user.id } });
    if (!ver) return reply.status(404).send({ code: 'VERSION_NOT_FOUND' });

    const restored = await prisma.document.update({
      where: { id: existing.id },
      data: {
        title: ver.title,
        contentHtml: sanitizeRichText(ver.contentHtml),
        contentMd: ver.contentMd,
        version: { increment: 1 },
      },
    });
    return { note: restored };
  });

  app.delete('/api/notes/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.document.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    await prisma.document.update({ where: { id: existing.id }, data: { archived: true } });
    return { ok: true };
  });

  // --- Private Ownership-Checked Uploads ---
  app.post('/api/uploads', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const data = await req.file();
    if (!data) return reply.status(400).send({ code: 'NO_FILE', message: 'No file uploaded' });

    if (!ALLOWED_UPLOAD_MIMES.has(data.mimetype)) {
      return reply.status(400).send({ code: 'UNSUPPORTED_MIME', message: `File type ${data.mimetype} is not allowed.` });
    }

    const buf = await data.toBuffer();
    if (buf.length > env.MAX_UPLOAD_BYTES) {
      return reply.status(413).send({ code: 'FILE_TOO_LARGE', message: `Max file size is ${Math.round(env.MAX_UPLOAD_BYTES / 1048576)}MB.` });
    }

    fs.mkdirSync(env.UPLOADS_DIR, { recursive: true });
    const ext = path.extname(data.filename || '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
    const objectKey = `${user.id}-${crypto.randomUUID()}${ext}`;
    fs.writeFileSync(path.join(env.UPLOADS_DIR, objectKey), buf);

    const q = req.query as { documentId?: string; taskId?: string; labId?: string };
    // Enforce ownership on optional foreign keys
    if (q.documentId) {
      const ok = await prisma.document.findFirst({ where: { id: q.documentId, userId: user.id } });
      if (!ok) return reply.status(403).send({ code: 'FORBIDDEN', message: 'Document ownership mismatch' });
    }
    if (q.labId) {
      const ok = await prisma.practicalLab.findFirst({ where: { id: q.labId, userId: user.id } });
      if (!ok) return reply.status(403).send({ code: 'FORBIDDEN', message: 'Lab ownership mismatch' });
    }

    const attachment = await prisma.attachment.create({
      data: {
        userId: user.id,
        documentId: q.documentId ?? null,
        taskId: q.taskId ?? null,
        labId: q.labId ?? null,
        originalName: (data.filename || 'upload').slice(0, 180),
        objectKey,
        mimeType: data.mimetype,
        sizeBytes: buf.length,
      },
    });
    return reply.status(201).send({ attachment });
  });

  app.get('/api/uploads/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const attachment = await prisma.attachment.findFirst({ where: { id, userId: user.id } });
    if (!attachment) return reply.status(404).send({ code: 'NOT_FOUND', message: 'Attachment not found' });

    const filePath = path.join(env.UPLOADS_DIR, attachment.objectKey);
    if (!fs.existsSync(filePath)) return reply.status(404).send({ code: 'FILE_MISSING' });

    reply.header('Content-Type', attachment.mimeType);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Disposition', `inline; filename="${attachment.originalName.replace(/"/g, '')}"`);
    return reply.send(fs.createReadStream(filePath));
  });

  // --- Practical Labs & Troubleshooting Log ---
  app.get('/api/labs/templates', { preHandler: requireAuth }, async () => {
    return { templates: LAB_TEMPLATES };
  });

  app.get('/api/labs', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const labs = await prisma.practicalLab.findMany({
      where: { userId: user.id },
      include: {
        subject: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true } },
        attempts: { orderBy: { attemptNumber: 'desc' } },
        attachments: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
    return {
      labs: labs.map((l) => ({
        ...l,
        checklist: JSON.parse(l.checklistJson || '[]'),
      })),
    };
  });

  app.post('/api/labs', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      title: string;
      templateKind?: string;
      objective: string;
      prerequisites?: string;
      environment?: string;
      expectedResult?: string;
      checklist?: Array<{ id: string; label: string; done: boolean }>;
      subjectId?: string;
      topicId?: string;
      estimatedMinutes?: number;
      repoUrl?: string;
    };
    const tpl = LAB_TEMPLATES.find((t) => t.kind === body.templateKind);
    const checklist =
      body.checklist ??
      (tpl ? tpl.checklist.map((label, i) => ({ id: `step-${i + 1}`, label, done: false })) : []);

    const lab = await prisma.practicalLab.create({
      data: {
        userId: user.id,
        subjectId: body.subjectId ?? null,
        topicId: body.topicId ?? null,
        title: body.title || tpl?.title || 'Practical lab',
        templateKind: body.templateKind ?? null,
        objective: body.objective || tpl?.objective || 'Complete and verify hands-on exercise.',
        prerequisites: body.prerequisites ?? null,
        environment: body.environment || tpl?.environment || 'Ubuntu VM',
        expectedResult: body.expectedResult ?? null,
        checklistJson: JSON.stringify(checklist),
        estimatedMinutes: body.estimatedMinutes ?? 45,
        repoUrl: sanitizeSafeUrl(body.repoUrl),
      },
    });
    return reply.status(201).send({ lab });
  });

  app.patch('/api/labs/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const existing = await prisma.practicalLab.findFirst({ where: { id, userId: user.id } });
    if (!existing) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as Record<string, unknown>;
    const updated = await prisma.practicalLab.update({
      where: { id: existing.id },
      data: {
        title: typeof body.title === 'string' ? body.title : existing.title,
        objective: typeof body.objective === 'string' ? body.objective : existing.objective,
        environment: typeof body.environment === 'string' ? body.environment : existing.environment,
        expectedResult: typeof body.expectedResult === 'string' ? body.expectedResult : existing.expectedResult,
        checklistJson: Array.isArray(body.checklist) ? JSON.stringify(body.checklist) : existing.checklistJson,
        commandsText: typeof body.commandsText === 'string' ? body.commandsText : existing.commandsText,
        outputsText: typeof body.outputsText === 'string' ? body.outputsText : existing.outputsText,
        observedErrors: typeof body.observedErrors === 'string' ? body.observedErrors : existing.observedErrors,
        reasoning: typeof body.reasoning === 'string' ? body.reasoning : existing.reasoning,
        fixApplied: typeof body.fixApplied === 'string' ? body.fixApplied : existing.fixApplied,
        verification: typeof body.verification === 'string' ? body.verification : existing.verification,
        lessonsLearned: typeof body.lessonsLearned === 'string' ? body.lessonsLearned : existing.lessonsLearned,
        repoUrl: typeof body.repoUrl === 'string' ? sanitizeSafeUrl(body.repoUrl) : existing.repoUrl,
        status: typeof body.status === 'string' ? body.status : existing.status,
        verifiedAt: body.status === 'VERIFIED' ? existing.verifiedAt ?? new Date() : existing.verifiedAt,
      },
    });
    return { lab: updated };
  });

  app.post('/api/labs/:id/attempts', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const lab = await prisma.practicalLab.findFirst({ where: { id, userId: user.id } });
    if (!lab) return reply.status(404).send({ code: 'NOT_FOUND' });
    const body = req.body as {
      status: string;
      commandsText?: string;
      outputsText?: string;
      observedErrors?: string;
      fixApplied?: string;
      verification?: string;
      durationMinutes?: number;
    };
    const count = await prisma.labAttempt.count({ where: { labId: lab.id } });
    const attempt = await prisma.labAttempt.create({
      data: {
        labId: lab.id,
        userId: user.id,
        attemptNumber: count + 1,
        status: body.status || 'VERIFIED',
        checklistJson: lab.checklistJson,
        commandsText: body.commandsText ?? lab.commandsText,
        outputsText: body.outputsText ?? lab.outputsText,
        observedErrors: body.observedErrors ?? lab.observedErrors,
        fixApplied: body.fixApplied ?? lab.fixApplied,
        verification: body.verification ?? lab.verification,
        durationMinutes: body.durationMinutes ?? 0,
        endedAt: new Date(),
      },
    });
    await prisma.practicalLab.update({
      where: { id: lab.id },
      data: {
        status: body.status || lab.status,
        verifiedAt: body.status === 'VERIFIED' ? new Date() : lab.verifiedAt,
      },
    });
    return reply.status(201).send({ attempt });
  });

  app.post('/api/labs/:id/portfolio-export', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const { id } = req.params as { id: string };
    const lab = await prisma.practicalLab.findFirst({ where: { id, userId: user.id } });
    if (!lab) return reply.status(404).send({ code: 'NOT_FOUND' });

    const rawMarkdown = [
      `# ${lab.title}`,
      '',
      `**Environment:** ${lab.environment}  `,
      `**Status:** ${lab.status}`,
      '',
      '## Objective',
      lab.objective,
      '',
      '## Commands & Implementation',
      '```bash',
      lab.commandsText || '# No commands recorded',
      '```',
      '',
      '## Verification',
      lab.verification || lab.outputsText || 'Verified locally.',
      '',
      '## Troubleshooting & Lessons Learned',
      lab.lessonsLearned || lab.fixApplied || 'Recorded during practice.',
    ].join('\n');

    return {
      markdown: redactSecrets(rawMarkdown),
      redactionApplied: true,
    };
  });

  app.get('/api/troubleshooting', { preHandler: requireAuth }, async (req) => {
    const { user } = req.authCtx!;
    const q = req.query as { search?: string };
    const entries = await prisma.troubleshootingEntry.findMany({
      where: {
        userId: user.id,
        ...(q.search
          ? {
              OR: [
                { title: { contains: q.search, mode: 'insensitive' } },
                { errorText: { contains: q.search, mode: 'insensitive' } },
                { fixSteps: { contains: q.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { resolvedAt: 'desc' },
    });
    return { entries };
  });

  app.post('/api/troubleshooting', { preHandler: requireAuth }, async (req, reply) => {
    const { user } = req.authCtx!;
    const body = req.body as {
      labId?: string;
      subjectName?: string;
      title: string;
      errorText: string;
      rootCause: string;
      fixSteps: string;
    };
    const entry = await prisma.troubleshootingEntry.create({
      data: {
        userId: user.id,
        labId: body.labId ?? null,
        subjectName: body.subjectName ?? 'Linux',
        title: body.title,
        errorText: body.errorText,
        rootCause: body.rootCause,
        fixSteps: body.fixSteps,
        verified: true,
      },
    });
    return reply.status(201).send({ entry });
  });
}
