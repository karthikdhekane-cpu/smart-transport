import { test, expect } from './fixtures';

test.describe('Parent Dashboard real records', () => {
  test.beforeEach(async ({ page }) => { await page.goto('/parent'); });

  test('displays only the assigned child and real shared journey', async ({ page }) => {
    const panel = page.getByRole('region', {name:'Live shared journey'});
    const card = panel.getByRole('article', {name:'Journey Synthetic bus',exact:true});
    await expect(card).toBeVisible();
    await expect(panel).toContainText('Synthetic student one');
    await expect(panel).toContainText('SYNTHETIC');
    await expect(card).toContainText('Route: Synthetic route');
    await expect(card).toContainText('Driver: Synthetic driver');
    await expect(card.getByTestId('journey-trip')).toHaveText('No active trip');
    await expect(card.getByTestId('journey-occupancy')).toContainText('Unavailable');
    await expect(page.getByText('Demo Student 09', {exact:true})).toHaveCount(0);
    await expect(page.getByText('Legacy simulation preview', {exact:false})).toHaveCount(0);
  });

  test('selects a second authorized child without exposing the first child’s status', async ({ page }) => {
    const panel = page.getByRole('region', {name:'Live shared journey'});
    await panel.getByRole('combobox', {name:'Linked student'}).selectOption('regression-student-two');
    await expect(panel.getByRole('article', {name:'Journey Synthetic bus two'})).toBeVisible();
    await expect(panel.getByRole('article', {name:'Journey Synthetic bus',exact:true})).toHaveCount(0);
    await expect(panel.getByTestId('journey-personal-status')).toHaveCount(0);
  });

  test('links to actual tracking and notifications, without simulated controls', async ({ page }) => {
    const nav = page.getByRole('navigation', {name:'parent navigation'});
    await expect(nav.getByRole('link', {name:'Notifications'})).toHaveAttribute('href','/parent/notifications');
    await expect(nav.getByRole('link', {name:'Bus Tracking'})).toHaveAttribute('href','/parent/tracking');
    await expect(page.getByRole('button', {name:'Picked Up',exact:true})).toHaveCount(0);
  });
});
