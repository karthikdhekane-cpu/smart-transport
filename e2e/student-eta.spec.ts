import { test, expect, preparePortalPage } from './fixtures';

test('Student ETA shows the actual configured route and does not invent predictions', async ({ page }) => {
  await page.goto('/student/eta');
  await expect(page.getByRole('heading', { name:'AI ETA Engine ⏱️' })).toBeVisible();
  await expect(page.getByText('Bus: Synthetic bus · Synthetic route', { exact:true })).toBeVisible();
  await expect(page.getByLabel('Select a route stop')).toBeVisible();
  await page.getByLabel('Select a route stop').selectOption('regression-stop-one');
  await expect(page.getByTestId('eta-value')).toHaveText('ETA unavailable');
  await expect(page.getByText('No verified active trip', { exact:true })).toBeVisible();
  await expect(page.getByText('Synthetic stop one · Starts with trip', { exact:true })).toBeVisible();
  await expect(page.getByText('Change to Route B', { exact:true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name:'📊 Historical ETA Accuracy' })).toBeVisible();
  await expect(page.getByText('Historical ETA accuracy unavailable without verified arrival records.')).toBeVisible();
});

test('Parent tracking provides only linked student route estimates and no student preferences', async ({ page }) => {
  await page.goto('/parent/tracking');
  const eta = page.getByRole('region', { name:'Live arrival estimate' });
  await expect(eta.getByText('Bus: Synthetic bus · Synthetic route', { exact:true })).toBeVisible();
  await expect(eta.getByTestId('eta-value')).toHaveText('ETA unavailable');
  await page.getByLabel('Linked student').selectOption('regression-student-two');
  await expect(eta.getByText('No route assigned to this bus', { exact:true })).toBeVisible();
  await expect(eta.getByRole('button', { name:'Save reminder' })).toHaveCount(0);
});

test('Fresh real GPS fixes produce a live approach estimate, then trip completion clears it', async ({ browser, page }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ baseURL:'http://127.0.0.1:3137', serviceWorkers:'block' });
  let started = false;
  try {
    const student = await context.newPage();
    await preparePortalPage(student);
    await student.goto('/student/eta');
    await student.getByLabel('Select a route stop').selectOption('regression-stop-one');
    await page.context().grantPermissions(['geolocation']);
    await page.goto('/driver/trip');
    const start = page.waitForResponse(r => r.url().endsWith('/api/trips') && r.request().method() === 'POST');
    await page.getByRole('button',{name:/Start Trip/}).click();
    expect((await start).status()).toBe(201);
    started = true;
    await page.context().setGeolocation({latitude:12.9677, longitude:77.59, accuracy:3});
    const upload = () => page.waitForResponse(r => r.url().endsWith('/api/gps') && r.request().method() === 'POST');
    const first = upload();
    await page.getByRole('button',{name:'Share location'}).click();
    expect((await first).status()).toBe(200);
    await student.bringToFront();
    await expect(student.getByText('Rough estimate uses an assumed 25 km/h until reliable motion is measured',{exact:true})).toBeVisible({timeout:15_000});
    await page.bringToFront();
    const second = upload();
    await page.context().setGeolocation({latitude:12.968, longitude:77.59, accuracy:3});
    expect((await second).status()).toBe(200);
    await student.bringToFront();
    await expect(student.getByTestId('eta-value')).toHaveText(/About [0-9]+ min/,{timeout:15_000});
    await expect(student.getByText(/Measured bus speed:/)).toBeVisible();
    await expect(student.getByText(/Synthetic stop two · ETA/)).toBeVisible();
    await page.bringToFront();
    const completion = page.waitForResponse(r => /\/api\/trips\//.test(new URL(r.url()).pathname) && r.request().method() === 'PUT');
    await page.getByRole('button',{name:/End Trip/}).click();
    expect((await completion).status()).toBe(200);
    started = false;
    await student.bringToFront();
    await expect(student.getByTestId('eta-value')).toHaveText('ETA unavailable',{timeout:20_000});
  } finally {
    if (started) {
      await page.bringToFront().catch(() => {});
      await page.getByRole('button',{name:/End Trip/}).click({timeout:3000}).catch(() => {});
    }
    await context.close();
  }
});
