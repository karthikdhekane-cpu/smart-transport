import { test, expect } from './fixtures';

test.describe('Parent Bus Tracking', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/parent/tracking');
    await expect(page.getByRole('combobox', { name: 'Linked student' })).toBeVisible();
  });

  test('shows the assigned vehicle location panel', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /Live Map/ })).toBeVisible();
  });

  test('displays the assigned bus from the emulator', async ({ page }) => {
    await expect(page.getByText('Bus Number: Synthetic bus', { exact: true })).toBeVisible();
  });

  test('does not invent speed for an unavailable fix', async ({ page }) => {
    await expect(page.getByText(/km\/h/)).toHaveCount(0);
  });

  test('shows the authenticated linked student selector', async ({ page }) => {
    await expect(page.getByRole('combobox', { name: 'Linked student' })).toHaveValue('regression-student');
  });

  test('reports the current trip state', async ({ page }) => {
    await expect(page.getByText('Bus Status: No active trip')).toBeVisible();
  });

  test('does not show a simulated route timeline as current', async ({ page }) => {
    await expect(page.getByRole('heading',{name:'Route Timeline'})).toBeVisible();
    await expect(page.getByRole('region',{name:'Route Timeline'}).getByText('Synthetic stop one',{exact:true})).toBeVisible();
    await expect(page.getByText('Bus is here now',{exact:true})).toHaveCount(0);
    await expect(page.getByText('Bus location unavailable')).toBeVisible();
  });

  test('does not infer arrival time from the assignment', async ({ page }) => {
    await expect(page.getByTestId('eta-value')).toHaveText('ETA unavailable');
  });

  test('distinguishes vehicle assignment from verified boarding', async ({ page }) => {
    await expect(page.getByText(/does not confirm boarding/)).toBeVisible();
  });
});
