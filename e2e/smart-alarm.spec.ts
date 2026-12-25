import { test, expect } from './fixtures';

test('Student saves, reloads, changes and removes a real stop reminder', async ({ page }) => {
  await page.goto('/student/eta');
  const region = page.getByRole('region', { name:'Arrival reminder' });
  await expect(region).toBeVisible();
  await expect(page.getByRole('button',{name:'Save reminder'})).toBeDisabled();
  await page.getByLabel('Select a route stop').selectOption('regression-stop-one');
  await page.getByLabel('Lead time').selectOption('10');
  const response = page.waitForResponse(r => r.url().endsWith('/api/eta') && r.request().method() === 'PUT');
  await page.getByRole('button',{name:'Save reminder'}).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByTestId('saved-eta-alarm')).toHaveText('Saved: 10 minutes before Synthetic stop one');
  await page.reload();
  await expect(page.getByTestId('saved-eta-alarm')).toHaveText('Saved: 10 minutes before Synthetic stop one');
  await expect(page.getByText('Arrival reminder: the GPS estimate is within your saved lead time.')).toHaveCount(0);
  await page.getByLabel('Lead time').selectOption('15');
  await page.getByRole('button',{name:'Save reminder'}).click();
  await expect(page.getByTestId('saved-eta-alarm')).toHaveText('Saved: 15 minutes before Synthetic stop one');
  await page.getByRole('button',{name:'Remove reminder'}).click();
  await expect(page.getByTestId('saved-eta-alarm')).toHaveCount(0);
  await expect(page.getByText('Arrival reminder removed',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region',{name:'Arrival reminder'})).toBeVisible();
  await expect(page.getByTestId('saved-eta-alarm')).toHaveCount(0);
});

test('An authenticated student cannot save an unrelated route stop', async ({ page }) => {
  await page.goto('/student/eta');
  await page.getByLabel('Select a route stop').selectOption('regression-stop-one');
  await page.route('**/api/eta', route => route.request().method() === 'PUT'
    ? route.continue({ postData: JSON.stringify({ stopId: 'unauthorized-stop', minutes: 5 }) })
    : route.continue());
  const response = page.waitForResponse(r => r.url().endsWith('/api/eta') && r.request().method() === 'PUT');
  await page.getByRole('button',{name:'Save reminder'}).click();
  expect((await response).status()).toBe(403);
  await expect(page.getByText('Could not save reminder. Check your current bus assignment.',{exact:true})).toBeVisible();
});
