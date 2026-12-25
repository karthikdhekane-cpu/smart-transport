import { expect, preparePortalPage } from './fixtures';
import type { Browser, Page } from '@playwright/test';
export async function rolePage(browser:Browser,path:string){
  const context=await browser.newContext({baseURL:'http://127.0.0.1:3137',serviceWorkers:'block'});
  const page=await context.newPage();await preparePortalPage(page);await page.goto(path);return {context,page};
}
export async function bearer(page:Page,path:string) {
  const result=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/notifications'&&r.method()==='GET');
  await page.goto(path);
  const token=(await (await result).allHeaders()).authorization;
  expect(token).toMatch(/^Bearer /);return {Authorization:token};
}
export async function attendanceTrip(browser:Browser,beforeEnd?:(driver:Page,ids:{pickup:string;dropoff:string;headers:{Authorization:string}})=>Promise<void>){
  const {context,page}=await rolePage(browser,'/driver/trip');
  let started=false;
  try{
    const start=page.waitForResponse(r=>r.url().endsWith('/api/trips')&&r.request().method()==='POST');
    await page.getByRole('button',{name:/Start Trip/}).click();expect((await start).status()).toBe(201);started=true;
    await page.goto('/driver/attendance');
    const pickupResponse=page.waitForResponse(r=>r.url().endsWith('/api/attendance')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Pick Up',exact:true}).click();
    const picked=await pickupResponse;expect(picked.status()).toBe(201);
    const pickup=(await picked.json()).attendance.id;
    const headers={Authorization:(await picked.request().allHeaders()).authorization};
    const dropResponse=page.waitForResponse(r=>r.url().endsWith('/api/attendance')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Drop Off',exact:true}).click();
    const dropped=await dropResponse;expect(dropped.status()).toBe(201);
    const dropoff=(await dropped.json()).attendance.id;
    if(beforeEnd) await beforeEnd(page,{pickup,dropoff,headers});
    return {pickup,dropoff,headers};
  }finally{
    await page.goto('/driver/trip');
    const endButton=page.getByRole('button',{name:/End Trip/});
    if(started){
      await endButton.waitFor({state:'visible',timeout:20000});
      const end=page.waitForResponse(r=>new URL(r.url()).pathname.startsWith('/api/trips/')&&r.request().method()==='PUT');
      await endButton.click();expect((await end).status()).toBe(200);
    }
    await context.close();
  }
}
