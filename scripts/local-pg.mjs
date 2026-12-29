import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const isTest = process.argv.includes('--test');
const port = Number(process.env.PG_PORT || (isTest ? 5433 : 5432));
const dbName = process.env.PG_DB || (isTest ? 'studyos_test' : 'studyos');
const dataDir = path.join(rootDir, isTest ? '.pgdata-test' : '.pgdata');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: !isTest,
});

async function main() {
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    console.log(`[local-pg] Initializing PostgreSQL cluster in ${dataDir}...`);
    await pg.initialise();
  }
  console.log(`[local-pg] Starting PostgreSQL on 127.0.0.1:${port}...`);
  await pg.start();

  try {
    await pg.createDatabase(dbName);
    console.log(`[local-pg] Created database "${dbName}".`);
  } catch (err) {
    if (!String(err?.message || err).includes('already exists')) {
      console.warn(`[local-pg] createDatabase notice: ${err?.message || err}`);
    }
  }

  console.log(`[local-pg] Ready: postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}?schema=public`);

  const shutdown = async () => {
    console.log('[local-pg] Stopping PostgreSQL...');
    try {
      await pg.stop();
    } catch {
      // ignore
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[local-pg] Fatal error:', err);
  process.exit(1);
});
