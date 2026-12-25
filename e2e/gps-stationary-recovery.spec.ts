import { expect, test } from './fixtures';

test('stationary stale watch fixes recover via a fresh platform measurement without rewriting timestamps', async ({ page }) => {
  test.setTimeout(80_000);
  await page.goto('/driver/trip');
  await page.getByRole('button', {name: /Start Trip/}).click();
  await expect(page.getByRole('button',{name:'Share location',exact:true})).toBeVisible();
  await page.evaluate(() => {
    let freshCount = 0;
    const staleAt=Date.now()-120000;
    const fix=(timestamp:number)=>({timestamp,coords:{latitude:12.35,longitude:76.54,accuracy:8}} as GeolocationPosition);
    Object.defineProperty(navigator.geolocation,'watchPosition',{configurable:true,value:(success:PositionCallback)=>{queueMicrotask(()=>success(fix(staleAt)));return 42;}});
    Object.defineProperty(navigator.geolocation,'clearWatch',{configurable:true,value:()=>{}});
    Object.defineProperty(navigator.geolocation,'getCurrentPosition',{configurable:true,value:(success:PositionCallback)=>{
      const timestamp=++freshCount===1?staleAt:Date.now();
      queueMicrotask(()=>success(fix(timestamp)));
    }});
  });
  const uploads:number[]=[];
  page.on('request',request=>{
    if(new URL(request.url()).pathname==='/api/gps'&&request.method()==='POST')uploads.push(request.postDataJSON().capturedAt);
  });
  const first=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/gps'&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Share location',exact:true}).click();
  expect((await first).status()).toBe(200);
  await expect(page.getByRole('status').filter({hasText:'Sharing live location'})).toBeVisible();
  expect(uploads[0]).toBeGreaterThan(Date.now()-20000);
  const second=await page.waitForResponse(r=>new URL(r.url()).pathname==='/api/gps'&&r.request().method()==='POST');
  expect(second.status()).toBe(200);
  expect(uploads[1]).toBeGreaterThan(uploads[0]);
  await page.getByRole('button',{name:'Stop location sharing'}).click();
  const count=uploads.length;
  await page.waitForTimeout(6000);
  expect(uploads.length).toBe(count);
  await page.getByRole('button',{name:/End Trip/}).click();
});
