import type { FastifyRequest, FastifyReply } from 'fastify';
import { prisma, type User, type UserSettings } from '@studyos/db';
import { auth } from '../auth.js';
import { resolveNow } from '../env.js';

export interface AuthContext {
  user: User;
  settings: UserSettings;
  sessionId: string;
  now: Date;
}

declare module 'fastify' {
  interface FastifyRequest {
    authCtx?: AuthContext;
  }
}

export function toWebHeaders(req: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else {
      headers.set(k, v);
    }
  }
  return headers;
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const session = await auth.api.getSession({
    headers: toWebHeaders(req),
  });

  if (!session?.user?.id) {
    return reply.status(401).send({
      code: 'UNAUTHORIZED',
      message: 'Authentication required',
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { settings: true },
  });

  if (!user) {
    return reply.status(401).send({
      code: 'UNAUTHORIZED',
      message: 'Account not found',
    });
  }

  let settings = user.settings;
  if (!settings) {
    settings = await prisma.userSettings.create({
      data: { userId: user.id },
    });
  }

  req.authCtx = {
    user,
    settings,
    sessionId: session.session.id,
    now: resolveNow(req.headers),
  };
}
