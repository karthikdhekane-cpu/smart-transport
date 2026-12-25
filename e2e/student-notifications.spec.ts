import { test,expect } from './fixtures';
test('student sidebar opens the authenticated notification inbox',async({page})=>{
  await page.goto('/student');
  const link=page.getByRole('navigation').getByRole('link',{name:'Notifications',exact:true});
  await expect(link).toHaveAttribute('href','/student/notifications');await link.click();
  await expect(page).toHaveURL(/\/student\/notifications$/);
  await expect(page.getByRole('heading',{name:'Notifications 🔔',exact:true})).toBeVisible();
  await expect(page.getByRole('list',{name:'Live notifications'})).toBeVisible();
  await expect(page.getByText('Bus Arriving Soon',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Delay Alert',{exact:true})).toHaveCount(0);
  expect((await page.request.get('/api/notifications')).status()).toBe(401);
});
