import { test,expect } from './fixtures';
import { attendanceTrip } from './live-notification-fixtures';
test('parent inbox displays actual linked-student pickup and drop-off records',async({browser,page})=>{
  test.setTimeout(180000);
  await attendanceTrip(browser);await page.goto('/parent/notifications');
  const inbox=page.getByRole('list',{name:'Live notifications'});
  await expect(inbox.getByRole('heading',{name:'Student Picked Up',exact:true}).first()).toBeVisible({timeout:20000});
  await expect(inbox.getByRole('heading',{name:'Student Dropped Off',exact:true}).first()).toBeVisible();
  await expect(inbox.getByText('Synthetic student one was recorded as picked up.',{exact:true}).first()).toBeVisible();
  await expect(page.getByText('Bus Arriving Soon',{exact:true})).toHaveCount(0);
});
