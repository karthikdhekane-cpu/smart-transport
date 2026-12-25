import { expect, preparePortalPage, test } from './fixtures';

test('an opted-in driver shares browser fixes with the assigned student until trip end', async ({ browser, page }) => {
  test.setTimeout(120_000);
  const studentContext = await browser.newContext({ baseURL: 'http://127.0.0.1:3137', serviceWorkers: 'block' });
  try {
    const student = await studentContext.newPage();
    await preparePortalPage(student);
    await student.goto('/student/tracking');
    await expect(student.getByText('Bus location unavailable', { exact: true })).toBeVisible({ timeout: 10_000 });

    await page.context().setGeolocation(null);
    await page.context().grantPermissions(['geolocation']);
    await page.goto('/driver/trip');
    await expect(page.getByRole('button', { name: 'Share location' })).toHaveCount(0);
    const started = page.waitForResponse(response =>
      response.url().endsWith('/api/trips') && response.request().method() === 'POST');
    await page.getByRole('button', { name: /Start Trip/ }).click();
    expect((await started).status()).toBe(201);
    await page.context().setGeolocation({ latitude: 12.34567, longitude: 76.54321, accuracy: 8 });

    const upload = () => page.waitForResponse(response =>
      response.url().endsWith('/api/gps') && response.request().method() === 'POST');
    const first = upload();
    await page.getByRole('button', { name: 'Share location' }).click();
    expect((await first).status()).toBe(200);
    await expect(page.getByRole('status').filter({ hasText: 'Sharing live location' })).toBeVisible();
    await expect(student.getByText('12.34567, 76.54321')).toBeVisible({ timeout: 10_000 });

    const next = upload();
    await page.context().setGeolocation({ latitude: 12.34678, longitude: 76.54432, accuracy: 8 });
    expect((await next).status()).toBe(200);
    await expect(student.getByText('12.34678, 76.54432')).toBeVisible({ timeout: 10_000 });

    // A genuinely unavailable sensor must not manufacture newer timestamps.
    await page.context().setGeolocation(null);
    await expect(student.getByText('Bus location is stale', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(student.getByText('12.34678, 76.54432')).toHaveCount(0);
    const recovered = upload();
    await page.context().setGeolocation({ latitude: 12.34789, longitude: 76.54543, accuracy: 8 });
    expect((await recovered).status()).toBe(200);
    await expect(student.getByText('12.34789, 76.54543')).toBeVisible({ timeout: 10_000 });

    await page.bringToFront();
    const completed = page.waitForResponse(response =>
      new URL(response.url()).pathname.startsWith('/api/trips/') && response.request().method() === 'PUT');
    await page.getByRole('button', { name: /End Trip/ }).click();
    expect((await completed).status()).toBe(200);
    await expect(page.getByRole('button', { name: 'Stop location sharing' })).toHaveCount(0);
    await student.bringToFront();
    await expect(student.getByText('Bus location unavailable', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(student.getByText('12.34789, 76.54543')).toHaveCount(0);

    await student.route('**/api/gps', route => route.abort());
    await expect(student.getByText('Disconnected from the location service', { exact: true }))
      .toBeVisible({ timeout: 10_000 });
  } finally {
    await studentContext.close();
  }
});
