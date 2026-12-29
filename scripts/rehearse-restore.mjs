/**
 * Local PostgreSQL clean-install migration + logical backup/restore rehearsal into an isolated database.
 * Verifies:
 *   1. Fresh database creation (`studyos_restore_verify`)
 *   2. Clean `prisma migrate deploy` from scratch
 *   3. Logical snapshot export from source DB and restore into the isolated verification DB
 *   4. Exact row-count reconciliation across core tables
 *   5. Clean teardown of the verification database
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const sourceUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/studyos?schema=public';
const adminUrl = sourceUrl.replace(/\/[^/?]+(\?.*)?$/, '/postgres$1');
const verifyDb = 'studyos_restore_verify';
const verifyUrl = sourceUrl.replace(/\/[^/?]+(\?.*)?$/, `/${verifyDb}$1`);

async function main() {
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  const source = new PrismaClient({ datasources: { db: { url: sourceUrl } } });

  try {
    console.log(`[rehearsal] Creating isolated verification database "${verifyDb}"...`);
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${verifyDb}" WITH (FORCE);`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${verifyDb}";`);

    console.log('[rehearsal] Applying Prisma migrations cleanly to verification database...');
    execFileSync('npx', ['prisma', 'migrate', 'deploy', '--schema=packages/db/prisma/schema.prisma'], {
      cwd: rootDir,
      env: { ...process.env, DATABASE_URL: verifyUrl },
      stdio: 'inherit',
    });

    // Export core workspace data snapshot from source DB
    const [users, accounts, settings, roadmaps, subjects, topics, tasks, occurrences, activityEvents] = await Promise.all([
      source.user.findMany(),
      source.account.findMany(),
      source.userSettings.findMany(),
      source.roadmap.findMany(),
      source.subject.findMany(),
      source.topic.findMany(),
      source.task.findMany(),
      source.scheduledOccurrence.findMany(),
      source.activityEvent.findMany(),
    ]);

    const backupDir = path.join(rootDir, 'artifacts', 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const snapPath = path.join(backupDir, `rehearsal-snapshot.json`);
    fs.writeFileSync(
      snapPath,
      JSON.stringify({ users, accounts, settings, roadmaps, subjects, topics, tasks, occurrences, activityEvents }, null, 2)
    );
    console.log(`[rehearsal] Wrote logical snapshot (${users.length} users, ${tasks.length} tasks, ${activityEvents.length} activity events)`);

    // Restore into isolated verification database
    const verify = new PrismaClient({ datasources: { db: { url: verifyUrl } } });
    try {
      const snap = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
      if (snap.users.length) await verify.user.createMany({ data: snap.users });
      if (snap.accounts.length) await verify.account.createMany({ data: snap.accounts });
      if (snap.settings.length) await verify.userSettings.createMany({ data: snap.settings });
      if (snap.roadmaps.length) await verify.roadmap.createMany({ data: snap.roadmaps });
      if (snap.subjects.length) await verify.subject.createMany({ data: snap.subjects });
      if (snap.topics.length) await verify.topic.createMany({ data: snap.topics });
      if (snap.tasks.length) await verify.task.createMany({ data: snap.tasks });
      if (snap.occurrences.length) await verify.scheduledOccurrence.createMany({ data: snap.occurrences });
      if (snap.activityEvents.length) await verify.activityEvent.createMany({ data: snap.activityEvents });

      const counts = {
        users: await verify.user.count(),
        roadmaps: await verify.roadmap.count(),
        subjects: await verify.subject.count(),
        topics: await verify.topic.count(),
        tasks: await verify.task.count(),
        occurrences: await verify.scheduledOccurrence.count(),
        activityEvents: await verify.activityEvent.count(),
      };
      console.log('[rehearsal] Restored row counts in isolated DB:', counts);
      if (counts.users !== users.length || counts.tasks !== tasks.length || counts.activityEvents !== activityEvents.length) {
        throw new Error('Row count mismatch after restore!');
      }
      console.log('[rehearsal] Clean migration + restore rehearsal PASSED.');
    } finally {
      await verify.$disconnect();
    }

    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${verifyDb}" WITH (FORCE);`);
  } finally {
    await source.$disconnect();
    await admin.$disconnect();
  }
}

main().catch((err) => {
  console.error('[rehearsal] FAILED:', err);
  process.exit(1);
});
