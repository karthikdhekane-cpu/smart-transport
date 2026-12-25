import { test,expect } from './fixtures';
import { attendanceTrip } from './live-notification-fixtures';
test('filters show real attendance notifications instead of simulated ETA alerts',async({browser,page})=>{
  test.setTimeout(180000);
  await attendanceTrip(browser);await page.goto('/student/notifications');
  const filters=page.getByLabel('Notification filters'),inbox=page.getByRole('list',{name:'Live notifications'});
  for(const filter of ['All','Unread','Pickup','Drop-off','Announcements','Lost & Found']) await expect(filters.getByRole('button',{name:filter,exact:true})).toBeVisible();
  await filters.getByRole('button',{name:'Pickup'}).click();
  await expect(inbox.getByRole('heading',{name:'Student Picked Up',exact:true}).first()).toBeVisible({timeout:20000});
  await expect(inbox.getByRole('heading',{name:'Student Dropped Off',exact:true})).toHaveCount(0);
  await filters.getByRole('button',{name:'Drop-off'}).click();
  await expect(inbox.getByRole('heading',{name:'Student Dropped Off',exact:true}).first()).toBeVisible();
  await expect(inbox.getByRole('heading',{name:'Student Picked Up',exact:true})).toHaveCount(0);
});
