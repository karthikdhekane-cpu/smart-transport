import { test, expect } from '@playwright/test';
const roles = ['student','admin','driver','parent','student','admin'] as const;
const accountData=JSON.parse(process.env.CAMPBUS_E2E_ACCOUNTS||'{}');
test('same browser repeatedly switches roles, reloads, and survives a transient role verification failure', async ({page})=>{
  test.setTimeout(210000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.hostname==='127.0.0.1'&&['3137','9099','8080'].includes(url.port)
      ? route.continue():route.abort();
  });
  await page.goto('/login');
  for(const [index,role] of roles.entries()){
    await page.getByRole('button',{name:new RegExp('enter as '+role,'i')}).click();
    const credentials=accountData[role];
    await page.locator('input[type=text]').fill(credentials.email);
    await page.locator('input[type=password]').fill(credentials.password);
    await page.locator('input[type=password]').press('Enter');
    await expect(page).toHaveURL(new RegExp('/'+role+'$'),{timeout:20000});
    await expect(page.getByRole('navigation',{name:role+' navigation'})).toBeVisible({timeout:20000});
    const session=await page.request.get('/api/auth/verify');
    expect(session.status()).toBe(200);
    expect((await session.json()).role).toBe(role);
    // During a portal reload, the client role-check gets one transient 503.
    let injected=false;
    await page.route('**/api/auth/verify',route=>{
      if(!injected && route.request().method()==='POST') {
        injected=true;
        return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Injected temporary connection failure"}'});
      }
      return route.fallback();
    });
    await page.reload();
    await expect(page.getByRole('navigation',{name:role+' navigation'})).toBeVisible({timeout:20000});
    expect(injected).toBe(true);
    await expect(page).toHaveURL(new RegExp('/'+role+'$'));
    await page.unroute('**/api/auth/verify');
    await page.getByRole('button',{name:'Sign out'}).click();
    await expect(page).toHaveURL(/\/login$/,{timeout:15000});
    expect((await page.request.get('/api/auth/verify')).status()).toBe(401);
    // A protected URL must not reopen the old portal after sign-out.
    if(index===1) {
      await page.goto('/admin');
      await expect(page).toHaveURL(/\/login$/);
    }
  }
});

test('Admin to Driver in two existing tabs survives verification and old-token refresh cannot replace new session',async({browser})=>{
 test.setTimeout(90000);
 const context=await browser.newContext({baseURL:'http://127.0.0.1:3137',serviceWorkers:'block'});
 try{
   const old=await context.newPage(), driver=await context.newPage();
   const login=async(page:typeof old,role:'admin'|'driver')=>{
     await page.goto('/login');
     await page.getByRole('button',{name:new RegExp('enter as '+role,'i')}).click();
     await page.locator('input[type=text]').fill(accountData[role].email);
     await page.locator('input[type=password]').fill(accountData[role].password);
     await page.locator('input[type=password]').press('Enter');
     await expect(page).toHaveURL(new RegExp('/'+role+'$'),{timeout:25000});
     await expect(page.getByRole('navigation',{name:role+' navigation'})).toBeVisible({timeout:20000});
   };
   let oldToken='';
   await old.route('**/api/auth/verify',route=>{
     if(route.request().method()==='POST'){
       const body=route.request().postDataJSON();
       if(body.expectedRole==='admin')oldToken=body.token;
     }
     return route.continue();
   });
   await login(old,'admin');expect(!!oldToken).toBe(true);
   let temporary=false,cookieDelay=false;
   await driver.route('**/api/auth/verify',route=>{
     const method=route.request().method();
     if(method==='POST'&&!temporary&&route.request().postDataJSON().expectedRole==='driver'){
       temporary=true;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Synthetic outage"}'});
     }
     if(method==='GET'&&temporary&&!cookieDelay){cookieDelay=true;return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Synthetic delayed cookie"}'});}
     return route.continue();
   });
   await login(driver,'driver');
   expect(temporary).toBe(true);expect(cookieDelay).toBe(true);
   const stale=await driver.request.post('/api/auth/verify',{headers:{'sec-fetch-site':'same-origin'},data:{token:oldToken,refreshOnly:true}});
   expect(stale.status()).toBe(409);expect(stale.headers()['set-cookie']).toBeUndefined();
   const session=await driver.request.get('/api/auth/verify');expect(session.status()).toBe(200);expect((await session.json()).role).toBe('driver');
   await driver.reload();await expect(driver.getByRole('navigation',{name:'driver navigation'})).toBeVisible({timeout:20000});
   await driver.getByRole('button',{name:'Sign out'}).click();await expect(driver).toHaveURL(/\/login$/);
   expect((await driver.request.get('/api/auth/verify')).status()).toBe(401);
 }finally{await context.close();}
});
