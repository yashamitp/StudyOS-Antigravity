/**
 * Captures all 12 desktop visual-reference screenshots at 1440 x 960 CSS pixels, DPR 2 (2880 x 1920 PNG)
 * using real routes, real Better Auth session, and deterministic Dec-17 PostgreSQL fixture data.
 *
 * Prerequisites:
 *   - PostgreSQL running on DATABASE_URL
 *   - API running with STUDYOS_TEST_MODE=true STUDYOS_SHOW_ALL_LOGIN_PROVIDERS=true
 *   - Web app running on APP_URL (default http://127.0.0.1:5173)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'artifacts', 'actual');
const APP_URL = process.env.APP_URL || 'http://127.0.0.1:5173';
const FIXTURE_EMAIL = process.env.FIXTURE_EMAIL || 'yash@studyos.test';
const FIXTURE_PASSWORD = process.env.FIXTURE_PASSWORD || 'StudyOS-Test-2026!';

const CLOCK_DEFAULT = '2026-12-17T19:45:00+05:30';
const CLOCK_FOCUS = '2026-12-17T20:18:00+05:30';

fs.mkdirSync(outDir, { recursive: true });

function seedFixture(withFocus) {
  const args = ['tsx', 'packages/db/src/seed-dec17.ts', ...(withFocus ? ['--with-focus'] : [])];
  console.log(`[capture] Seeding fixture (withFocus=${withFocus})...`);
  execFileSync('npx', args, { cwd: rootDir, stdio: 'inherit' });
}

async function waitForReady(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.addEventListener('load', res, { once: true });
              img.addEventListener('error', res, { once: true });
            })
      )
    );
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    localStorage.setItem('studyos-theme', t);
    window.dispatchEvent(new StorageEvent('storage', { key: 'studyos-theme', newValue: t }));
    const isDark = t === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);
    const art = isDark ? 'url("/assets/Lookout-Night.png")' : 'url("/assets/Lookout-Day.png")';
    document.documentElement.style.setProperty('--art', art);
    document.body?.style.setProperty('--art', art);
  }, theme);
  await page.waitForTimeout(150);
}

async function createConfiguredContext(browser, testClock) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 2,
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
  });
  await context.addInitScript((clock) => {
    window.__STUDYOS_TEST_CLOCK__ = clock;
  }, testClock);
  return context;
}

async function signIn(page) {
  await page.goto(`${APP_URL}/login?force=1`, { waitUntil: 'networkidle' });
  await page.fill('#so-email', FIXTURE_EMAIL);
  await page.fill('#so-pass', FIXTURE_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => u.pathname === '/dashboard', { timeout: 15000 }),
    page.click('button.so-submit'),
  ]);
  await waitForReady(page);
}

async function captureScreen(page, route, filename, theme, waitSelector) {
  await page.goto(`${APP_URL}${route}`, { waitUntil: 'networkidle' });
  if (waitSelector) {
    await page.waitForSelector(waitSelector, { timeout: 15000 });
  }
  await setTheme(page, theme);
  await waitForReady(page);
  // Ensure no focus ring on screenshot
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  const target = path.join(outDir, filename);
  await page.screenshot({ path: target, fullPage: false });
  console.log(`[capture] Saved ${filename}`);
}

async function main() {
  const localDeps = path.join(os.homedir(), '.local/lib/playwright-deps/usr/lib/x86_64-linux-gnu');
  const env = { ...process.env };
  if (fs.existsSync(localDeps)) {
    env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH ? `${localDeps}:${env.LD_LIBRARY_PATH}` : localDeps;
  }
  const browser = await chromium.launch({ headless: true, env });
  try {
    // 1. Seed without active focus -> Login, Dashboard, Calendar, Roadmap, Analytics
    seedFixture(false);

    // 06 Login (unauthenticated context)
    {
      const ctx = await createConfiguredContext(browser, CLOCK_DEFAULT);
      const page = await ctx.newPage();
      await captureScreen(page, '/login?force=1', '06-Login-Light.png', 'light', '#so-welcome');
      await captureScreen(page, '/login?force=1', '06-Login-Dark.png', 'dark', '#so-welcome');
      await ctx.close();
    }

    // 01 Dashboard, 02 Calendar, 03 Roadmap, 05 Analytics (authenticated context)
    {
      const ctx = await createConfiguredContext(browser, CLOCK_DEFAULT);
      const page = await ctx.newPage();
      await signIn(page);

      await captureScreen(page, '/dashboard', '01-Dashboard-Light.png', 'light', '.dashgrid');
      await captureScreen(page, '/dashboard', '01-Dashboard-Dark.png', 'dark', '.dashgrid');

      await captureScreen(page, '/calendar', '02-Calendar-Light.png', 'light', '.calgrid');
      await captureScreen(page, '/calendar', '02-Calendar-Dark.png', 'dark', '.calgrid');

      await captureScreen(page, '/roadmap', '03-Roadmap-Light.png', 'light', '.roadwork');
      await captureScreen(page, '/roadmap', '03-Roadmap-Dark.png', 'dark', '.roadwork');

      await captureScreen(page, '/analytics', '05-Analytics-Light.png', 'light', '.analysisgrid');
      await captureScreen(page, '/analytics', '05-Analytics-Dark.png', 'dark', '.analysisgrid');

      await ctx.close();
    }

    // 2. Seed WITH active focus session at 20:00 IST, capture at 20:18 IST -> 27:00 left
    seedFixture(true);
    {
      const ctx = await createConfiguredContext(browser, CLOCK_FOCUS);
      const page = await ctx.newPage();
      await signIn(page);

      await captureScreen(page, '/focus', '04-Focus-Mode-Light.png', 'light', '.focusgrid');
      await captureScreen(page, '/focus', '04-Focus-Mode-Dark.png', 'dark', '.focusgrid');
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[capture] Fatal error:', err);
  process.exit(1);
});
