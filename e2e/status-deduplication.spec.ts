import { test,expect } from './fixtures';
import { attendanceTrip,bearer } from './live-notification-fixtures';
test('duplicate attendance submission is rejected and only one notification per recorded event exists',async({browser,page})=>{
  test.setTimeout(180000);
  const event=await attendanceTrip(browser,async(driver,{pickup,headers})=>{
    expect((await driver.request.post('/api/attendance',{headers,data:{studentId:'regression-student',status:'picked_up',method:'manual',scanId:'repeat-'+pickup}})).status()).toBe(409);
  });
  const headers=await bearer(page,'/student/notifications');
  const result=await(await page.request.get('/api/notifications',{headers})).json();
  expect(result.items.filter((item:{id:string})=>item.id===event.pickup)).toHaveLength(1);
  expect(result.items.filter((item:{id:string})=>item.id===event.dropoff)).toHaveLength(1);
});
