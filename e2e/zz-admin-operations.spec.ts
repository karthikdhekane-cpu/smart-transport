import { expect,preparePortalPage,test } from './fixtures';

test('admin persists vehicles, real route stops, maintenance and operating windows',async({page})=>{
  test.setTimeout(120_000);
  await page.goto('/admin/records/bus');
  await page.getByLabel('Bus number / registration').fill('Synthetic operations bus');
  await page.getByLabel('Seating capacity').fill('36');
  await page.getByRole('button',{name:'Register bus'}).click();
  await expect(page.getByRole('cell',{name:'Synthetic operations bus',exact:true})).toBeVisible();
  const r=page.waitForResponse(res=>res.url().includes('/api/admin/operations?view=routes')&&res.ok());
  await page.goto('/admin/routes');const routesResponse=await r;
  const headers={Authorization:(await routesResponse.request().allHeaders()).authorization};
  // Google Maps stays disabled in the isolated emulator. Its real UI selection
  // is exercised by the browser harness with a mocked SDK; use fixture points
  // here to verify actual authenticated route persistence and editing.
  await page.getByLabel('Route name').fill('Synthetic operations route');
  await page.getByRole('button',{name:'Add stop'}).click();
  await page.getByLabel('Stop 1',{exact:true}).fill('Synthetic Stop');
  await expect(page.getByLabel('Scheduled time')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Save route'})).toBeDisabled();
  await expect(page.getByLabel('Latitude',{exact:true})).toHaveCount(0);
  await expect(page.getByLabel('Longitude',{exact:true})).toHaveCount(0);
  const unscheduled=await page.request.post('/api/admin/operations',{headers,data:{action:'save_route',name:'Synthetic no schedule route',color:'#059669',stops:[{id:'no-schedule-stop',name:'Unscheduled stop',lat:15.365,lng:75.124}]}});
  expect(unscheduled.ok()).toBeTruthy();
  const unscheduledId=(await unscheduled.json()).id;
  const unscheduledRoutes=await page.request.get('/api/admin/operations?view=routes',{headers});
  expect((await unscheduledRoutes.json()).routes.find((item:{id:string})=>item.id===unscheduledId).stops[0].scheduledTime).toBeNull();
  const created=await page.request.post('/api/admin/operations',{headers,data:{action:'save_route',name:'Synthetic operations route',color:'#059669',stops:[{id:'synthetic-pickup',name:'Synthetic Stop',lat:15.365,lng:75.124,scheduledTime:'08:10'}]}});
  expect(created.ok()).toBeTruthy();
  const {id}=await created.json();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Synthetic operations route'})).toBeVisible();
  await page.getByRole('article',{name:'Synthetic operations route',exact:true}).getByRole('button',{name:'Edit route'}).click();
  await expect(page.getByLabel('Stop 1',{exact:true})).toHaveValue('Synthetic Stop');
  await expect(page.getByLabel('Stop 1 location status')).toHaveText('Location selected');
  await expect(page.getByLabel('Scheduled time')).toHaveCount(0);
  await page.getByRole('button',{name:'Save route'}).click();
  await expect(page.getByText('Saved to CampBus.')).toBeVisible();
  const saved=await page.request.get('/api/admin/operations?view=routes',{headers});
  const route=(await saved.json()).routes.find((item:{id:string})=>item.id===id);
  expect(route.stops[0]).toMatchObject({lat:15.365,lng:75.124,scheduledTime:'08:10'});
  await page.goto('/admin/maintenance');
  await page.getByRole('combobox',{name:'Bus',exact:true}).selectOption({label:'Synthetic operations bus'});
  await page.getByLabel('Maintenance description').fill('Synthetic brake inspection');
  await page.getByLabel('Due date').fill('2027-01-05');
  await page.getByRole('button',{name:'Create maintenance record'}).click();
  await expect(page.getByText('Synthetic brake inspection')).toBeVisible();
  // Real routing API is disabled in the isolated emulator, so form blocks
  // saving without an estimate. The mocked browser exercises its Google SDK.
  const schedRoute=await page.request.post('/api/admin/operations',{headers,data:{action:'save_route',name:'Synthetic schedule route',stops:[{id:'s-a',name:'A',lat:15.365,lng:75.124},{id:'s-b',name:'B',lat:15.38,lng:75.14}]}});
  expect(schedRoute.ok()).toBeTruthy();const routeId=(await schedRoute.json()).id;
  const routeKey=JSON.stringify([{lat:15.35154,lng:75.08188},{lat:15.365,lng:75.124},{lat:15.38,lng:75.14},{lat:15.35154,lng:75.08188}]);
  await page.goto('/admin/route-scheduling');
  await page.getByRole('combobox',{name:'Route',exact:true}).selectOption({label:'Synthetic schedule route'});
  await page.getByLabel('Window start').fill('23:30');
  await expect(page.getByLabel('Window end')).toHaveCount(0);
  await expect(page.getByText(/Driving estimate unavailable/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Save operating window'})).toBeDisabled();
  const create=(data:Record<string,unknown>)=>page.request.post('/api/admin/operations',{headers,data:{action:'create_schedule',routeId,day:'Sunday',startTime:'23:30',durationMinutes:60,routeKey,...data}});
  expect((await create({endTime:'23:45'})).status()).toBe(400);
  expect((await create({durationMinutes:0})).status()).toBe(400);
  expect((await create({routeKey:'stale'})).status()).toBe(409);
  expect((await create({})).ok()).toBeTruthy();
  expect((await create({day:'Monday',startTime:'00:05',durationMinutes:20})).status()).toBe(409);
  expect((await create({day:'Monday',startTime:'00:30',durationMinutes:20})).ok()).toBeTruthy();
  expect((await create({day:'Sunday',startTime:'23:00',durationMinutes:45})).status()).toBe(409);
  await page.reload();
  await expect(page.getByRole('cell',{name:'23:30 – 00:30 (+1 day) (estimated)',exact:true})).toBeVisible();
  await expect(page.getByRole('cell',{name:'00:30 – 00:50 (estimated)',exact:true})).toBeVisible();
  await page.goto('/admin/activity-logs');
  await expect(page.getByText('Synthetic operations bus · scheduled')).toBeVisible();
  expect((await page.request.get('/api/admin/operations')).status()).toBe(401);
});

test('support conversation persists, replies synchronize, and unrelated roles cannot access thread or admin API',async({browser,page})=>{
  test.setTimeout(120_000);
  const contexts=await Promise.all([1,2].map(()=>browser.newContext({baseURL:'http://127.0.0.1:3137',serviceWorkers:'block'})));
  try{
    const [student,parent]=await Promise.all(contexts.map(c=>c.newPage()));
    await Promise.all([student,parent].map(preparePortalPage));
    await page.goto('/admin/chat');
    const contact=page.getByLabel('Choose an enabled transport profile');
    await contact.selectOption({label:'Synthetic student (student)'});
    const uid=await contact.inputValue();
    await page.getByLabel('Message',{exact:true}).fill('Synthetic support question');
    await page.getByRole('button',{name:'Send message'}).click();
    await expect(page.getByText('Synthetic support question',{exact:true})).toBeVisible();
    await student.goto('/student/chat');
    await expect(student.getByText('Synthetic support question',{exact:true})).toBeVisible();
    await student.getByLabel('Message',{exact:true}).fill('Synthetic support reply');
    await student.getByRole('button',{name:'Send message'}).click();
    await expect(student.getByText('Synthetic support reply',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Refresh conversation'}).click();
    await expect(page.getByText('Synthetic support reply',{exact:true})).toBeVisible();
    const observed=parent.waitForRequest(req=>req.url().includes('/api/chat?thread=')&&req.headers().authorization!==undefined);
    await parent.goto('/parent/chat');
    const token=(await observed).headers().authorization;
    const forbidden=await parent.request.get('/api/chat?thread='+encodeURIComponent(uid),{headers:{Authorization:token}});
    expect(forbidden.status()).toBe(403);
    const forbiddenWrite=await parent.request.post('/api/chat',{headers:{Authorization:token},data:{thread:uid,message:'Unauthorized'}});
    expect(forbiddenWrite.status()).toBe(403);
    expect((await parent.request.get('/api/admin/operations',{headers:{Authorization:token}})).status()).toBe(403);
    expect((await parent.request.post('/api/admin/broadcast',{headers:{Authorization:token},data:{busIds:['regression-bus'],title:'Unauthorized',message:'Unauthorized'}})).status()).toBe(403);
  }finally{await Promise.all(contexts.map(c=>c.close()))}
});

test('broadcast creates real notices for assigned family and driver',async({browser,page})=>{
  test.setTimeout(120_000);
  const contexts=await Promise.all([1,2,3].map(()=>browser.newContext({baseURL:'http://127.0.0.1:3137',serviceWorkers:'block'})));
  try{
    const [student,parent,driver]=await Promise.all(contexts.map(c=>c.newPage()));
    await Promise.all([student,parent,driver].map(preparePortalPage));
    await page.goto('/admin/broadcast');
    await page.getByLabel('Title',{exact:true}).fill('Synthetic operations notice');
    await page.getByLabel('Message',{exact:true}).fill('Synthetic assigned fleet message.');
    await page.getByRole('checkbox',{name:'Synthetic bus',exact:true}).check();
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Send in-app broadcast'}).click();
    await expect(page.getByText('Stored for 3 assigned recipients.')).toBeVisible();
    for(const [viewer,role] of [[student,'student'],[parent,'parent'],[driver,'driver']] as const){
      const observed=viewer.waitForRequest(req=>req.url().includes('/api/chat?thread=')&&req.headers().authorization!==undefined);
      await viewer.goto('/'+role+'/chat');
      const token=(await observed).headers().authorization;
      const result=await viewer.request.get('/api/notifications',{headers:{Authorization:token}});
      expect(result.status()).toBe(200);
      expect((await result.json()).items.some((event:{title:string})=>event.title==='Synthetic operations notice')).toBe(true);
    }
  }finally{await Promise.all(contexts.map(c=>c.close()))}
});
