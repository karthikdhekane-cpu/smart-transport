import {test, expect} from './fixtures';
const byRole = {
  driver:['trip','analytics','attendance','safety','trip-history'],
  student:['tracking','eta','notifications','lost-found','safety'],
  parent:['tracking','notifications'],
  admin:['activity-logs','alerts','analytics','broadcast','bus-assignment','chat','driver-assignment','drivers','fleet','maintenance','occupancy','route-scheduling','routes','students','trips']
};
for (const [role,slugs] of Object.entries(byRole)) test('original '+role+' subpage layouts with genuine data',async({page},info)=>{
 test.setTimeout(240000);
 const problems:string[]=[];
 page.on('pageerror',error=>problems.push(error.name));
 await page.setViewportSize({width:1365,height:900});
 await page.emulateMedia({reducedMotion:'no-preference'});
 for (const slug of slugs) {
  const result=await page.goto('/'+role+'/'+slug,{waitUntil:'domcontentloaded'});
  expect(result?.status(),slug).toBe(200);
  await expect(page.getByRole('navigation',{name:role+' navigation'})).toBeVisible({timeout:15000});
  await expect(page.locator('main h1').first(),slug).toBeVisible({timeout:20000});
  await page.waitForTimeout(1000);
  await page.screenshot({path:info.outputPath(role+'-'+slug+'.png')});
  console.log('RESTORED',role+'/'+slug,await page.locator('main h1').first().textContent());
  if (['trip','tracking','eta','notifications','fleet','students','routes','analytics'].includes(slug)) {
   await page.setViewportSize({width:390,height:844});
   const widths=await page.evaluate(()=>({viewport:innerWidth,body:document.documentElement.scrollWidth}));
   expect.soft(widths.body,role+'/'+slug+' mobile width').toBeLessThanOrEqual(widths.viewport+2);
   await page.screenshot({path:info.outputPath(role+'-'+slug+'-mobile.png')});
   await page.setViewportSize({width:1365,height:900});
  }
 }
 expect(problems).toEqual([]);
});
