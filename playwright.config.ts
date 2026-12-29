import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const localDeps = path.join(os.homedir(), '.local/lib/playwright-deps/usr/lib/x86_64-linux-gnu');
const env: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined) env[k] = v;
}
if (fs.existsSync(localDeps)) {
  env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH ? `${localDeps}:${env.LD_LIBRARY_PATH}` : localDeps;
}

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  retries: 0,
  use: {
    baseURL: process.env.APP_URL || 'http://127.0.0.1:5173',
    headless: true,
    launchOptions: { env },
    viewport: { width: 1440, height: 960 },
  },
});
