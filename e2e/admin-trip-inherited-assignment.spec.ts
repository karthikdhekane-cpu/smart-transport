import {test,expect} from './fixtures';

test('Admin trip form inherits reciprocal driver and route, blocks unavailable assignments and creates explicit pending or active trip',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/admin/trips');const open=page.getByRole('button',{name:'+ Schedule Trip',exact:true});
 const modal=page.getByRole('dialog',{name:'Schedule Trip'});const select=modal.getByLabel('Bus',{exact:true});
 const create=modal.getByRole('button',{name:'Create Trip',exact:true});
 await open.click();await expect(select).toBeEnabled();
 await select.selectOption('regression-bus-two');
 await expect(modal.getByText(/Complete the bus.s driver and route assignments/)).toBeVisible();await expect(create).toBeDisabled();
 await select.selectOption('regression-bus');await expect(modal.getByText('Synthetic driver',{exact:true})).toBeVisible();await expect(modal.getByText('Synthetic route',{exact:true})).toBeVisible();
 await expect(modal.getByRole('combobox')).toHaveCount(2);await expect(modal.getByLabel('Initial Status')).toHaveValue('scheduled');
 await modal.getByRole('button',{name:'Cancel',exact:true}).click();
 // Corrupt a synthetic response only, not database state.
 await page.route('**/api/routes',async route=>{const response=await route.fetch();const data=await response.json();data.routes=data.routes.map((r:{id:string})=>r.id==='regression-route'?{...r,busId:'wrong'}:r);await route.fulfill({response,json:data});});
 await open.click();await expect(select).toBeEnabled();await select.selectOption('regression-bus');
 await expect(modal.getByText(/Complete the bus.s driver and route assignments/)).toBeVisible();await expect(create).toBeDisabled();
 await modal.getByRole('button',{name:'Cancel',exact:true}).click();await page.unroute('**/api/routes');
 await open.click();await expect(select).toBeEnabled();await select.selectOption('regression-bus');
 await expect(create).toBeEnabled();
 const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/trips'&&r.request().method()==='POST');await create.click();const scheduled=await pending;expect(scheduled.status()).toBe(201);
 const scheduledBody=scheduled.request().postDataJSON();expect(scheduledBody).toMatchObject({busId:'regression-bus',routeId:'regression-route',status:'scheduled'});expect(typeof scheduledBody.driverId==='string'&&scheduledBody.driverId!=='regression-driver').toBeTruthy();expect(scheduledBody).not.toHaveProperty('startTime');const scheduledTrip=(await scheduled.json()).trip;expect(scheduledTrip.status).toBe('scheduled');
 await expect(modal).toBeHidden();
 await open.click();await expect(select).toBeEnabled();await select.selectOption('regression-bus');await modal.getByLabel('Initial Status').selectOption('active');
 const immediate=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/trips'&&r.request().method()==='POST');await create.click();const started=await immediate;expect(started.status()).toBe(201);
 const request=started.request().postDataJSON();expect(request).toMatchObject({busId:'regression-bus',driverId:scheduledBody.driverId,routeId:'regression-route',status:'active'});expect(request).not.toHaveProperty('startTime');
 const {trip}=await started.json();expect(trip.status).toBe('active');expect(typeof trip.startTime).toBe('number');
 await expect(modal).toBeHidden();await open.click();await expect(select).toBeEnabled();await select.selectOption('regression-bus');await modal.getByLabel('Initial Status').selectOption('active');await expect(create).toBeDisabled();await expect(modal.getByText(/already has an active trip/)).toBeVisible();
 const headers={Authorization:(await started.request().allHeaders()).authorization};
 expect((await page.request.put('/api/trips',{headers,data:{tripId:trip.id,status:'completed'}})).ok()).toBeTruthy();
 for(const id of [scheduledTrip.id,trip.id])expect((await page.request.delete('/api/trips/'+encodeURIComponent(id),{headers})).ok()).toBeTruthy();
});
