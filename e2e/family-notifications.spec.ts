import { test, expect } from './fixtures';
import { attendanceTrip,bearer,rolePage } from './live-notification-fixtures';

test('driver attendance produces shared persistent but separately read family notifications',async({browser,page})=>{
  test.setTimeout(180000);
  const parent=await rolePage(browser,'/parent/notifications');
  try{
    const studentHeaders=await bearer(page,'/student/notifications');
    const parentHeaders=await bearer(parent.page,'/parent/notifications');
    const events=await attendanceTrip(browser,async(driver,{pickup,headers})=>{
      const duplicate=await driver.request.post('/api/attendance',{headers,data:{studentId:'regression-student',status:'picked_up',method:'manual',scanId:'duplicate-'+pickup}});
      expect(duplicate.status()).toBe(409);
    });
    for(const view of [page,parent.page]){
      const pickupRow=view.getByTestId('notification-'+events.pickup);
      await expect(pickupRow.getByRole('heading',{name:'Student Picked Up',exact:true})).toBeVisible({timeout:20000});
      await expect(pickupRow.getByText('Unread',{exact:true})).toBeVisible();
      const dropoffRow=view.getByTestId('notification-'+events.dropoff);
      await expect(dropoffRow.getByRole('heading',{name:'Student Dropped Off',exact:true})).toBeVisible({timeout:20000});
      await expect(dropoffRow.getByText('Unread',{exact:true})).toBeVisible();
    }
    const studentResult=await (await page.request.get('/api/notifications',{headers:studentHeaders})).json();
    expect(studentResult.items.filter((item:{id:string})=>item.id===events.pickup)).toHaveLength(1);
    expect(studentResult.items.filter((item:{id:string})=>item.id===events.dropoff)).toHaveLength(1);
    await page.getByRole('button',{name:'Mark all read',exact:true}).last().click();
    await expect(page.getByText('0 unread notifications',{exact:true})).toBeVisible({timeout:20000});
    await expect(page.getByTestId('notification-'+events.pickup).getByText('Read',{exact:true})).toBeVisible();
    await expect(page.getByTestId('notification-'+events.dropoff).getByText('Read',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByText('0 unread notifications',{exact:true})).toBeVisible({timeout:20000});
    const parentResult=await (await parent.page.request.get('/api/notifications',{headers:parentHeaders})).json();
    expect(parentResult.items.find((item:{id:string})=>item.id===events.pickup)?.read).toBe(false);
    expect((await page.request.put('/api/notifications',{headers:studentHeaders,data:{ids:['not-an-authorized-event']}})).status()).toBe(403);
    expect((await page.request.get('/api/notifications')).status()).toBe(401);
  }finally{await parent.context.close();}
});

test('lost item report persists, assigned driver and admin recover it, student gets private notification',async({browser,page})=>{
  test.setTimeout(180000);
  const driver=await rolePage(browser,'/driver/lost-found');
  const admin=await rolePage(browser,'/admin/lost-found');
  const parent=await rolePage(browser,'/parent/notifications');
  try{
    const studentHeaders=await bearer(page,'/student/notifications');
    const parentHeaders=await bearer(parent.page,'/parent/notifications');
    await page.goto('/student/lost-found');
    const title='Test lost bag '+Date.now();
    await page.getByRole('button',{name:'+ Report Item'}).click();
    await page.getByLabel('Item name').fill(title);
    await page.getByLabel('Description').fill('Synthetic non-sensitive item');
    const created=page.waitForResponse(r=>r.url().endsWith('/api/lost-found')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Submit report'}).click();
    const response=await created;expect(response.status()).toBe(201);
    const {id}=await response.json();
    expect((await page.request.put('/api/lost-found',{headers:studentHeaders,data:{id,status:'found'}})).status()).toBe(403);
    expect((await parent.page.request.get('/api/lost-found',{headers:parentHeaders})).status()).toBe(403);
    await page.reload();
    const self=page.getByRole('listitem').filter({hasText:title});
    const driverRow=driver.page.getByRole('listitem').filter({hasText:title});
    const adminRow=admin.page.getByRole('listitem').filter({hasText:title});
    await expect(self).toContainText('reported',{timeout:20000});
    await expect(driverRow).toContainText('reported',{timeout:20000});
    await driverRow.getByRole('button',{name:'Mark found'}).click();
    await expect(adminRow).toContainText('found',{timeout:20000});
    await adminRow.getByRole('button',{name:'Mark returned'}).click();
    await expect(self).toContainText('returned',{timeout:20000});
    await page.goto('/student/notifications');
    await expect(page.getByRole('listitem').filter({hasText:title}).filter({hasText:'Lost item returned'})).toBeVisible({timeout:20000});
    const privateId='lostfound-'+id+'-returned';
    expect((await parent.page.request.put('/api/notifications',{headers:parentHeaders,data:{ids:[privateId]}})).status()).toBe(403);
    const parentItems=await(await parent.page.request.get('/api/notifications',{headers:parentHeaders})).json();
    expect(parentItems.items.some((item:{id:string})=>item.id===privateId)).toBe(false);
  }finally{await Promise.all([driver.context.close(),admin.context.close(),parent.context.close()]);}
});
