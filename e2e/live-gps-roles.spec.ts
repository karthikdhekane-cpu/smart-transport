import { expect, preparePortalPage, test } from './fixtures';

const baseURL = 'http://127.0.0.1:3137';

test('Parent and Administrator receive real GPS updates from Driver Trip Control', async ({ browser, page }) => {
  test.setTimeout(150_000);
  const parentContext = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const adminContext = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    const parent = await parentContext.newPage();
    const admin = await adminContext.newPage();
    await Promise.all([preparePortalPage(parent), preparePortalPage(admin)]);
    await parent.goto('/parent/tracking');
    await expect(parent.getByText('Bus location unavailable')).toBeVisible();
    await admin.goto('/admin/fleet');
    const firstBus = admin.getByRole('article', { name: 'Synthetic bus', exact: true });
    const otherBus = admin.getByRole('article', { name: 'Synthetic bus two' });
    await expect(otherBus.getByText('No active trip')).toBeVisible();

    await page.context().setGeolocation(null);
    await page.context().grantPermissions(['geolocation']);
    await page.goto('/driver/trip');
    const started = page.waitForResponse(response =>
      response.url().endsWith('/api/trips') && response.request().method() === 'POST');
    await page.getByRole('button', { name: /Start Trip/ }).click();
    expect((await started).status()).toBe(201);
    const upload = () => page.waitForResponse(response =>
      response.url().endsWith('/api/gps') && response.request().method() === 'POST');
    await page.context().setGeolocation({ latitude: 4.12345, longitude: 5.23456, accuracy: 7 });
    const first = upload();
    await page.getByRole('button', { name: 'Share location' }).click();
    expect((await first).status()).toBe(200);
    await parent.bringToFront();
    await expect(parent.getByText('4.12345, 5.23456')).toBeVisible({ timeout: 15_000 });
    await admin.bringToFront();
    await expect(firstBus.getByText('4.12345, 5.23456')).toBeVisible({ timeout: 15_000 });
    await expect(firstBus.getByText('Active trip', { exact: true })).toBeVisible();
    await expect(otherBus.getByText('4.12345, 5.23456')).toHaveCount(0);

    await page.bringToFront();
    const second = upload();
    await page.context().setGeolocation({ latitude: 4.23456, longitude: 5.34567, accuracy: 7 });
    expect((await second).status()).toBe(200);
    await parent.bringToFront();
    await expect(parent.getByText('4.23456, 5.34567')).toBeVisible({ timeout: 15_000 });
    await parent.getByRole('combobox', { name: 'Linked student' }).selectOption('regression-student-two');
    await expect(parent.getByText('4.23456, 5.34567')).toHaveCount(0);
    await expect(parent.getByText('Bus Number: Synthetic bus two')).toBeVisible();
    await expect(parent.getByText('Bus location unavailable')).toBeVisible();

    // A genuinely unavailable sensor must not manufacture newer timestamps.
    await page.context().setGeolocation(null);
    await parent.getByRole('combobox', { name: 'Linked student' }).selectOption('regression-student');
    await expect(parent.getByText('Bus location is stale')).toBeVisible({ timeout: 30_000 });
    await admin.bringToFront();
    await expect(firstBus.getByText('Bus location is stale')).toBeVisible({ timeout: 15_000 });

    await page.bringToFront();
    const ended = page.waitForResponse(response =>
      new URL(response.url()).pathname.startsWith('/api/trips/') && response.request().method() === 'PUT');
    await page.getByRole('button', { name: /End Trip/ }).click();
    expect((await ended).status()).toBe(200);
    await parent.bringToFront();
    await expect(parent.getByText('Bus location unavailable')).toBeVisible({ timeout: 20_000 });

    await admin.route('**/api/gps?fleet=1', route => route.abort());
    await admin.bringToFront();
    await expect(admin.getByText('Disconnected from the location service')).toBeVisible({ timeout: 15_000 });
    await expect(admin.getByText('4.23456, 5.34567')).toHaveCount(0);

    await parent.bringToFront();
    await parent.getByRole('button', { name: 'Sign out' }).click();
    await parent.waitForURL('**/login');
    let requests = 0;
    parent.on('request', request => { if (new URL(request.url()).pathname === '/api/gps') requests++; });
    await parent.waitForTimeout(6_000);
    expect(requests).toBe(0);
  } finally {
    await Promise.all([parentContext.close(), adminContext.close()]);
  }
});

test('public tracking stays synthetic and does not retrieve protected GPS', async ({ page }) => {
  const gpsRequests: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/gps') gpsRequests.push(request.method());
  });
  await page.goto('/tracking');
  await expect(page.getByRole('heading', { name: 'CampBus tracking' })).toBeVisible();
  expect(gpsRequests).toEqual([]);
  const response = await page.request.get('/api/gps?fleet=1');
  expect(response.status()).toBe(401);
});
