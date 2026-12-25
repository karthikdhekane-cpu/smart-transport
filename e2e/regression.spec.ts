import { test, expect } from './fixtures';

test.describe('Regression Tests - Existing Routes', () => {
  const routes = [
    '/',
    '/login',
    '/student',
    '/student/eta',
    '/student/tracking',
    '/student/notifications',
    '/parent',
    '/parent/tracking',
    '/parent/notifications',
    '/driver',
    '/admin',
    '/tracking',
  ];

  for (const route of routes) {
    test(`should load ${route} without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.name));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const source = message.location().url;
        const browserNetworkError = message.text().startsWith('Failed to load resource:');
        const intentionalIsolation = browserNetworkError &&
          (source === 'http://127.0.0.1:3137/api/auth/logout' || (source && !source.startsWith('http://127.0.0.1:')));
        if (!intentionalIsolation) errors.push('Browser console error');
      });
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.locator('main, h1').first()).toBeVisible();
      // Auth refresh and demo polling can keep the connection active after render.
      await page.waitForTimeout(1000);

      expect(errors.length).toBe(0);
    });
  }
});
