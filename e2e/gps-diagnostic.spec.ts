import {test,expect} from './fixtures';
test('driver diagnostics distinguish no sensor callback, stale/future/invalid data, sensor timeout, rejected upload and successful recovery',async({page})=>{
 test.setTimeout(100000);await page.goto('/driver/trip');
 await page.getByRole('button',{name:'Start Trip',exact:true}).click();await expect(page.getByRole('button',{name:'Share location'})).toBeVisible();
 await page.evaluate(()=>{
   let watch:PositionCallback;let watchError:PositionErrorCallback|undefined;
   Object.defineProperty(navigator.geolocation,'watchPosition',{configurable:true,value:(success:PositionCallback,error?:PositionErrorCallback)=>{watch=success;watchError=error;return 42;}});
   Object.defineProperty(navigator.geolocation,'clearWatch',{configurable:true,value:()=>{}});
   Object.defineProperty(navigator.geolocation,'getCurrentPosition',{configurable:true,value:()=>{}});
   (window as any).testGPS=(caseName:string)=>{
     if(caseName==='timeout'){watchError?.({code:3} as GeolocationPositionError);return;}
     const timestamp=caseName==='stale'?Date.now()-120000:caseName==='future'?Date.now()+60000:Date.now();
     watch({timestamp,coords:{latitude:12.35,longitude:76.54,accuracy:caseName==='invalid'?-1:8}} as GeolocationPosition);
   };
 });
 await page.getByRole('button',{name:'Share location'}).click();
 await page.getByText('Location troubleshooting',{exact:true}).click();
 const diagnostics=page.getByLabel('GPS diagnostic');
 await expect(diagnostics.getByText('Waiting for browser callback',{exact:true})).toBeVisible();
 await expect(page.getByText(/no browser callback yet/)).toBeVisible({timeout:15000});
 for(const [kind,text] of [['stale',/stale \(12[0-9]s old\)/],['future',/ahead of server clock/],['invalid',/invalid position or accuracy/],['timeout',/timed out \(15s\)/]] as const){
   await page.evaluate(kind=>(window as any).testGPS(kind),kind);
   await expect(diagnostics.getByText(text)).toBeVisible();
 }
 let rejected=false;
 await page.route('**/api/gps',async route=>{
   if(route.request().method()==='POST'&&!rejected){rejected=true;return route.fulfill({status:422,contentType:'application/json',json:{error:'Location fix is outside the accepted time window',code:'GPS_PRE_TRIP_FIX'}});}
   return route.continue();
 });
 await page.evaluate(()=>(window as any).testGPS('fresh'));
 await expect(diagnostics.getByText(/HTTP 422 · reading predates trip start/)).toBeVisible({timeout:15000});
 await page.evaluate(()=>(window as any).testGPS('fresh'));
 await expect(diagnostics.getByText(/accepted \(HTTP 200\)/)).toBeVisible({timeout:15000});
 await expect(page.getByRole('status').filter({hasText:'Sharing live location'})).toBeVisible();
 await page.getByRole('button',{name:'Stop location sharing'}).click();await page.getByRole('button',{name:'End Trip',exact:true}).click();
});
