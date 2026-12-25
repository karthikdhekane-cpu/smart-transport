import { test,expect } from './fixtures';
import { attendanceTrip } from './live-notification-fixtures';
test('mark all read persists in the authenticated inbox after reload',async({browser,page})=>{
  test.setTimeout(180000);
  const events=await attendanceTrip(browser);await page.goto('/student/notifications');
  const inbox=page.getByRole('list',{name:'Live notifications'});
  await expect(inbox.getByTestId('notification-'+events.pickup).getByRole('heading',{name:'Student Picked Up',exact:true})).toBeVisible({timeout:20000});
  await expect(inbox.getByTestId('notification-'+events.dropoff).getByRole('heading',{name:'Student Dropped Off',exact:true})).toBeVisible({timeout:20000});
  await page.getByRole('button',{name:'Mark all read',exact:true}).last().click();
  await expect(page.getByText('0 unread notifications',{exact:true})).toBeVisible();
  await page.reload();
  await expect(inbox.getByTestId('notification-'+events.pickup).getByText('Read',{exact:true})).toBeVisible({timeout:20000});
  await expect(inbox.getByTestId('notification-'+events.dropoff).getByText('Read',{exact:true})).toBeVisible({timeout:20000});
  await expect(page.getByText('0 unread notifications',{exact:true})).toBeVisible();
});
