import 'dotenv/config';
import path from 'node:path';

const vercelProductionOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : '';
const vercelPreviewOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
const defaultPublicOrigin = vercelProductionOrigin || vercelPreviewOrigin;

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_VERCEL: Boolean(process.env.VERCEL),
  VERCEL_PREVIEW_ORIGIN: vercelPreviewOrigin,
  APP_ORIGIN: process.env.APP_ORIGIN || defaultPublicOrigin || 'http://localhost:5173',
  API_PORT: Number(process.env.PORT || process.env.API_PORT || 3001),
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/studyos?schema=public',
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || 'dev-only-secret-replace-in-production-32chars',
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || defaultPublicOrigin || 'http://localhost:3001',
  CRON_SECRET: process.env.CRON_SECRET || '',
  UPLOADS_DIR: process.env.UPLOADS_DIR
    ? path.resolve(process.cwd(), process.env.UPLOADS_DIR)
    : process.env.VERCEL
      ? '/tmp/studyos-uploads'
      : path.resolve(process.cwd(), '../../uploads'),
  MAX_UPLOAD_BYTES: Number(process.env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024),
  ALLOW_REGISTRATION: (process.env.ALLOW_REGISTRATION || 'true').toLowerCase() === 'true',

  SMTP_HOST: process.env.SMTP_HOST || '127.0.0.1',
  SMTP_PORT: Number(process.env.SMTP_PORT || 1025),
  SMTP_SECURE: (process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'StudyOS <no-reply@studyos.local>',

  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',

  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '',
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || 'mailto:admin@studyos.local',

  GITHUB_TOKEN: process.env.GITHUB_TOKEN || '',
  YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY || '',

  AI_PROVIDER: (process.env.AI_PROVIDER || 'none').toLowerCase(),
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  AI_MAX_DAILY_REQUESTS: Number(process.env.AI_MAX_DAILY_REQUESTS || 25),

  // Test harness ONLY — never enabled in production
  STUDYOS_TEST_MODE:
    process.env.NODE_ENV !== 'production' && (process.env.STUDYOS_TEST_MODE || 'false').toLowerCase() === 'true',
  STUDYOS_SHOW_ALL_LOGIN_PROVIDERS:
    process.env.NODE_ENV !== 'production' &&
    (process.env.STUDYOS_SHOW_ALL_LOGIN_PROVIDERS || 'false').toLowerCase() === 'true',
} as const;

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_PORT);
}

export function isWebPushConfigured(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

export function isAiProviderConfigured(): boolean {
  if (env.AI_PROVIDER === 'openai') return Boolean(env.OPENAI_API_KEY);
  if (env.AI_PROVIDER === 'gemini') return Boolean(env.GEMINI_API_KEY);
  return false;
}

/**
 * Resolve current instant. In test mode only, accepts X-StudyOS-Test-Clock ISO header
 * for deterministic visual comparison and time-sensitive E2E tests.
 */
export function resolveNow(headers?: Record<string, string | string[] | undefined>): Date {
  if (env.STUDYOS_TEST_MODE && headers) {
    const raw = headers['x-studyos-test-clock'];
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (val) {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return new Date();
}

/** Redact secrets/tokens/keys from arbitrary text before sending to external AI or logs */
export function redactSecrets(input: string): string {
  return input
    .replace(/(sk-[a-zA-Z0-9]{16,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/g, '[REDACTED_KEY]')
    .replace(/(password|passwd|secret|token|api[_-]?key)\s*[:=]\s*['"]?[^\s'"]+['"]?/gi, '$1=[REDACTED]')
    .replace(/-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (ip) => (ip.startsWith('127.') ? ip : '[REDACTED_IP]'));
}
