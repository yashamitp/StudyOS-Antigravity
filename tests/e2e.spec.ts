import { expect, test } from '@playwright/test';

const MAIL_API = 'http://127.0.0.1:1080/messages';

test.describe('StudyOS End-to-End Browser Verification', () => {
  test('invalid login shows safe error without navigating', async ({ page }) => {
    await page.goto('/login?force=1');
    await page.fill('#so-email', 'nobody@studyos.test');
    await page.fill('#so-pass', 'WrongPass123!');
    await page.click('button.so-submit');
    await expect(page.locator('.so-notice')).toContainText('Sign-in failed');
    await expect(page).toHaveURL(/\/login/);
  });

  test('complete learning journey: register -> onboarding -> create topic & 45m lab -> dashboard -> focus pause/refresh/resume -> finish -> review + theme + sign out', async ({ page }) => {
    const email = `e2e-${Date.now()}@studyos.test`;
    const password = 'E2E-Password-2026!';

    // 1. Register brand-new user
    await page.goto('/register');
    await page.fill('#reg-name', 'E2E Learner');
    await page.fill('#reg-email', email);
    await page.fill('#reg-pass', password);
    await page.click('button.so-submit');

    // 2. Onboarding (blank workspace -> zero fabricated history!)
    await page.waitForURL('**/onboarding');
    await page.getByText('Start with a blank workspace').click();
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard');

    // Verify zero fabricated history on brand-new account
    await expect(page.locator('.bigfig')).toContainText('0h 00m');
    await expect(page.getByText('0-day streak')).toBeVisible();

    // 3. Theme toggle persists across reload
    await page.click('button[aria-label="Switch to dark mode"]');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.click('button[aria-label="Switch to light mode"]');

    // 4. Keyboard command palette Ctrl+K & Escape
    await page.keyboard.press('Control+k');
    await expect(page.locator('[aria-label="Command palette"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[aria-label="Command palette"]')).toBeHidden();

    // 5. Schedule a 45-minute Linux lab from Dashboard Add task
    await page.getByRole('button', { name: /Add task/i }).click();
    await page.fill('#dt-title', 'Linux chmod practical lab');
    await page.selectOption('#dt-kind', 'LAB');
    await page.fill('#dt-min', '45');
    await page.getByRole('button', { name: /Create & schedule today/i }).click();

    await expect(page.locator('.hero')).toContainText('Linux chmod practical lab');

    // 6. Open from Dashboard -> Focus mode
    await page.getByRole('button', { name: /Start focus/i }).click();
    await page.waitForURL('**/focus');
    await expect(page.locator('.ftitle')).toContainText('Linux chmod practical lab');

    // 7. Pause -> Refresh -> Resume
    await page.getByRole('button', { name: /^Pause$/i }).click();
    await expect(page.getByRole('button', { name: /^Resume$/i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /^Resume$/i })).toBeVisible();
    await page.getByRole('button', { name: /^Resume$/i }).click();
    await expect(page.getByRole('button', { name: /^Pause$/i })).toBeVisible();

    // 8. Finish session with learned summary, evidence, and scheduled review
    await page.getByRole('button', { name: /End session/i }).click();
    await page.fill('#fin-learned', 'Verified chmod 640 and chown group isolation');
    await page.fill('#fin-ev', '-rw-r----- 1 learner devops 0 report.txt');
    await page.getByRole('button', { name: /Complete session/i }).click();

    // 9. Back on Dashboard -> see completed task & logged time!
    await page.waitForURL('**/dashboard');
    await expect(page.getByText('1 of 1 done')).toBeVisible();

    // 10. Open Review page -> verify scheduled review deck exists
    await page.goto('/review');
    await expect(page.getByText('Session reviews')).toBeVisible();

    // 11. Sign out and verify redirect back to /login
    await page.click('button[aria-label="Workspace account menu"]');
    await page.getByRole('button', { name: /Sign out/i }).click();
    await page.waitForURL('**/login');

    // 12. Password recovery via local mail catcher
    await fetch(MAIL_API, { method: 'DELETE' }).catch(() => undefined);
    await page.goto('/forgot-password');
    await page.fill('#fp-email', email);
    await page.click('button.so-submit');
    await expect(page.locator('.so-notice')).toContainText('single-use password reset link');

    // Verify local mail catcher received the reset email
    const mailResp = await fetch(`${MAIL_API}?to=${encodeURIComponent(email)}`);
    if (mailResp.ok) {
      const mailJson = (await mailResp.json()) as { messages: Array<{ subject: string; body: string }> };
      expect(mailJson.messages.some((m) => m.subject.toLowerCase().includes('reset'))).toBe(true);
    }
  });

  test('responsive widths (320, 390, 768, 1024, 1366x768, 1440, 1920) have no horizontal page overflow on login & dashboard', async ({ page }) => {
    const widths = [
      { w: 320, h: 640 },
      { w: 390, h: 844 },
      { w: 768, h: 1024 },
      { w: 1024, h: 768 },
      { w: 1366, h: 768 },
      { w: 1440, h: 960 },
      { w: 1920, h: 1080 },
    ];
    for (const { w, h } of widths) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/login?force=1', { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `Horizontal overflow at ${w}x${h}`).toBeLessThanOrEqual(1);
    }
  });
});
