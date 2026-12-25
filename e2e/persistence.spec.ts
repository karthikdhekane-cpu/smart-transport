import { test,expect } from './fixtures';
import { attendanceTrip,bearer } from './live-notification-fixtures';
test('attendance notifications remain after trip ends, reload and local storage removal',async({browser,page})=>{
  test.setTimeout(180000);
  const events=await attendanceTrip(browser);
  const headers=await bearer(page,'/student/notifications');
  await page.evaluate(()=>localStorage.clear());await page.reload();
  const result=await(await page.request.get('/api/notifications',{headers})).json();
  expect(result.items.some((e:{id:string})=>e.id===events.pickup)).toBe(true);
  expect(result.items.some((e:{id:string})=>e.id===events.dropoff)).toBe(true);
  await expect(page.getByRole('list',{name:'Live notifications'}).getByRole('heading',{name:'Student Dropped Off',exact:true}).first()).toBeVisible({timeout:20000});
});
