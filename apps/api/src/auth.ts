import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from '@studyos/db';
import { env, isGoogleOAuthConfigured } from './env.js';
import { sendMail } from './mailer.js';

const trustedOrigins = Array.from(
  new Set(
    [
      env.APP_ORIGIN,
      env.BETTER_AUTH_URL,
      env.VERCEL_PREVIEW_ORIGIN,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:3001',
      'http://127.0.0.1:3001',
    ].filter(Boolean)
  )
);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  basePath: '/api/auth',
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false, // Users can verify via link; workspace remains usable offline/self-hosted
    async sendResetPassword({ user, url }) {
      const appUrl = url.replace(env.BETTER_AUTH_URL, env.APP_ORIGIN);
      await sendMail({
        to: user.email,
        subject: 'Reset your StudyOS password',
        text: `Hi ${user.name},\n\nReset your StudyOS password using this single-use link:\n${appUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      const appUrl = url.replace(env.BETTER_AUTH_URL, env.APP_ORIGIN);
      await sendMail({
        to: user.email,
        subject: 'Verify your StudyOS email address',
        text: `Hi ${user.name},\n\nVerify your StudyOS email address:\n${appUrl}`,
      });
    },
  },
  socialProviders: isGoogleOAuthConfigured()
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {},
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days when rememberMe=true
    updateAge: 60 * 60 * 24, // rotate daily
    cookieCache: {
      enabled: false, // always verify against DB so session revocation is immediate
    },
  },
  advanced: {
    useSecureCookies: (env.NODE_ENV === 'production' || env.IS_VERCEL) && env.APP_ORIGIN.startsWith('https://'),
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    },
  },
  databaseHooks: {
    user: {
      create: {
        async before(user) {
          // Owner-controlled registration policy: first user is always OWNER
          const totalUsers = await prisma.user.count();
          if (totalUsers > 0) {
            const ownerSettings = await prisma.userSettings.findFirst({
              where: { user: { role: 'OWNER' } },
              select: { allowRegistration: true },
            });
            const allowed = ownerSettings ? ownerSettings.allowRegistration : env.ALLOW_REGISTRATION;
            if (!allowed) {
              throw new Error('Registration is currently closed by the workspace owner.');
            }
          }
          return {
            data: {
              ...user,
            },
          };
        },
        async after(user) {
          const totalUsers = await prisma.user.count();
          if (totalUsers === 1) {
            await prisma.user.update({ where: { id: user.id }, data: { role: 'OWNER' } });
          }
          await prisma.userSettings.upsert({
            where: { userId: user.id },
            update: {},
            create: {
              userId: user.id,
              workspaceName: 'Personal workspace',
              theme: 'system',
              timeZone: 'Asia/Kolkata',
              weekStartDay: 0,
              weekdayTargetMinutes: 90,
              sundayTargetMinutes: 120,
              lightDayMinutes: 45,
              weeklyGoalMinutes: 660,
              allowRegistration: env.ALLOW_REGISTRATION,
            },
          });
          // Default rotating shift templates
          await prisma.shiftTemplate.createMany({
            skipDuplicates: true,
            data: [
              { userId: user.id, kind: 'MORNING', label: 'Morning', workStartMin: 7 * 60, workEndMin: 15 * 60, studyStartMin: 20 * 60, studyEndMin: 21 * 60 + 30 },
              { userId: user.id, kind: 'EVENING', label: 'Evening', workStartMin: 14 * 60, workEndMin: 22 * 60, studyStartMin: 9 * 60, studyEndMin: 10 * 60 + 30 },
              { userId: user.id, kind: 'NIGHT', label: 'Night', workStartMin: 22 * 60, workEndMin: 6 * 60, studyStartMin: 16 * 60, studyEndMin: 17 * 60 },
              { userId: user.id, kind: 'DAY_OFF', label: 'Day off', workStartMin: 0, workEndMin: 0, studyStartMin: 17 * 60, studyEndMin: 19 * 60 + 30 },
            ],
          });
        },
      },
    },
  },
});
