import {test,expect,preparePortalPage} from './fixtures';
test('Admin Trip Management reflects driver Start and End Trip while preserving unsaved schedule form',async({page,browser})=>{
 test.setTimeout(90000);
 const context=await browser.newContext({baseURL:'http://127.0.0.1:3137',serviceWorkers:'block'});
 const driver=await context.newPage();await preparePortalPage(driver);
 try{
  await page.goto('/admin/trips');
  await expect(page.getByText('No trips scheduled',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'+ Schedule Trip',exact:true}).click();
  const busSelect=page.locator('select').filter({has:page.getByRole('option',{name:'Select Bus',exact:true})});
  await busSelect.selectOption('regression-bus');
  await driver.goto('/driver/trip');await driver.getByRole('button',{name:'Start Trip',exact:true}).click();
  await expect(driver.getByRole('button',{name:'End Trip',exact:true})).toBeVisible();
  await page.bringToFront();
  await expect(page.getByText('active',{exact:true})).toBeVisible({timeout:15000});
  await expect(busSelect).toHaveValue('regression-bus');
  await page.getByRole('dialog',{name:'Schedule Trip'}).getByRole('button',{name:'Cancel',exact:true}).click();
  await driver.bringToFront();
  await driver.getByRole('button',{name:'End Trip',exact:true}).click();
  await expect(driver.getByRole('button',{name:'Start Trip',exact:true})).toBeVisible();
  await page.bringToFront();await expect(page.getByText('completed',{exact:true})).toBeVisible({timeout:15000});
 }finally{await context.close();}
});
