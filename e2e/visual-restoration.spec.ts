import {test, expect} from './fixtures';

const roles = [
  {role:'student',heading:/Good Morning,/,cards:['Live Bus Location','Route Progress','Bus Occupancy','Driver Info','Smart Alarm','Emergency SOS']},
  {role:'parent',heading:/Parent Dashboard/,cards:['Student Information','Student Status','Live Bus Location','Route Progress','Bus Occupancy','Driver Info']},
  {role:'driver',heading:/Today.s trip/,cards:['Current Status','Availability','Trip Control','Emergency SOS','Live GPS Location','Trip Event Log']},
  {role:'admin',heading:/Fleet Command Center/,cards:['Weather at College','Live GPS Map','Fleet Status','Weekly On-Time Performance','Driver Safety Rankings']},
] as const;
for(const entry of roles) test('restored '+entry.role+' visual hierarchy with genuine data and mobile layout',async({page},info)=>{
  await page.setViewportSize({width:1365,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/'+entry.role);
  await expect(page.getByRole('heading',{name:entry.heading})).toBeVisible();
  const panel=page.getByRole('article',{name:'Journey Synthetic bus',exact:true});
  await expect(panel).toBeVisible({timeout:20000});
  for(const name of entry.cards) await expect(page.getByRole('heading',{name:new RegExp(name,'i')})).toBeVisible();
  await expect(page.getByText('Legacy simulation preview',{exact:false})).toHaveCount(0);
  await page.waitForTimeout(1200);
  await page.screenshot({path:info.outputPath('restored-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('canvas').first()).toBeVisible();
  const dimensions=await page.evaluate(()=>({viewport:innerWidth,body:document.documentElement.scrollWidth,canvas:document.querySelectorAll('canvas').length}));
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport+2);
  expect(dimensions.canvas).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath('restored-mobile.png')});
});

test('restored landing uses original GitHub visual card layout',async({page},info)=>{
  await page.setViewportSize({width:1365,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Smart College Transport/})).toBeVisible();
  await expect(page.getByText('Fleet Operations Center',{exact:true})).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({path:info.outputPath('restored-landing.png')});
});
