import { test, expect } from './fixtures';

test.describe('Student Portal Sidebar Navigation', () => {
  test('should navigate to Notifications page via sidebar', async ({ page }) => {
    // Start at student dashboard
    await page.goto('/student');
    await page.waitForLoadState('networkidle');

    // Click the Notifications link in the sidebar
    const notificationsLink = page.getByRole('navigation', {name:'student navigation'}).getByRole('link', {name:'Notifications', exact:true});
    await expect(notificationsLink).toBeVisible();
    await notificationsLink.click();

    // The prior page may already be idle before the client navigation commits.
    await expect(page).toHaveURL(/\/student\/notifications$/);

    // Verify the Notifications page renders
    await expect(page.locator('h1:has-text("Notifications")')).toBeVisible();
  });

  test('should navigate to Notifications page and return HTTP 200', async ({ page }) => {
    // Navigate directly to the notifications page
    const response = await page.goto('/student/notifications');
    await page.waitForLoadState('networkidle');

    // Verify HTTP 200 response
    expect(response?.status()).toBe(200);

    // Verify the page renders correctly
    await expect(page.locator('h1:has-text("Notifications")')).toBeVisible();
  });
});
