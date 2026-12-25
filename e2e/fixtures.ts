import { test as base, expect, type Page } from '@playwright/test';

const roles = ['student', 'parent', 'driver', 'admin'];

export async function preparePortalPage(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && ['3137', '9099', '8080'].includes(url.port)
      ? route.continue() : route.abort();
  });

  const goto = page.goto.bind(page);
  let currentRole: string | undefined;
  page.goto = async (url, options) => {
    const role = /^\/(student|parent|driver|admin)(?:\/|$)/.exec(new URL(url, 'http://127.0.0.1:3137').pathname)?.[1];
    if (role && roles.includes(role) && role !== currentRole) {
      const accounts = JSON.parse(process.env.CAMPBUS_E2E_ACCOUNTS || '{}');
      const account = accounts[role];
      if (!account) throw new Error('Synthetic portal fixture unavailable');
      await goto('/login', { waitUntil: 'commit' });
      await page.getByRole('button', { name: new RegExp('enter as ' + role, 'i') }).click();
      await page.locator('input[type=text]').fill(account.email);
      const password = page.locator('input[type=password]');
      await password.fill(account.password);
      const verification = page.waitForResponse((response) =>
        new URL(response.url()).pathname === '/api/auth/verify' && response.ok());
      await password.press('Enter');
      await verification;
      await page.waitForURL('http://127.0.0.1:3137/' + role, { waitUntil: 'commit' });
      currentRole = role;
    }
    return goto(url, options);
  };
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await preparePortalPage(page);
    await use(page);
  },
});

export { expect };
