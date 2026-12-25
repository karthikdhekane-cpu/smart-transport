import {test,expect} from './fixtures';
test('Weather at College card uses authenticated provider response and shows honest unavailable state',async({page})=>{
 const sample={temperatureC:27.5,humidityPct:63,apparentTemperatureC:28.2,windKmh:12.5,visibilityM:18500,uvIndex:2.6,weatherCode:3,validAt:Date.now(),fetchedAt:Date.now(),source:'Open-Meteo'};
 let calls=0;
 await page.route('**/api/admin/weather',route=>{calls++;expect(route.request().headers().authorization).toMatch(/^Bearer /);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({weather:sample})});});
 await page.goto('/admin');
 const card=page.getByRole('region',{name:'Weather at College'});
 for(const reading of ['27.5','63%','12.5 km/h','18.5 km','28.2°C','UV Index: 2.6','Overcast'])await expect(card.getByText(reading,{exact:true})).toBeVisible();
 await expect(card.getByText(/Model estimate/)).toBeVisible();
 await expect(card.getByRole('link',{name:'Open-Meteo'})).toBeVisible();expect(calls).toBe(1);
 await page.unroute('**/api/admin/weather');
 await page.route('**/api/admin/weather',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"Synthetic weather outage"}'}));
 await page.reload();await expect(card.getByText('Weather currently unavailable',{exact:true})).toBeVisible();
 await expect(card.getByText('27.5',{exact:true})).toHaveCount(0);
 await expect(card.getByText('UV Index: —',{exact:true})).toBeVisible();
});
