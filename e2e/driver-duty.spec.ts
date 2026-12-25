import {test,expect} from './fixtures';
test('driver selects and persists manual status and availability without implicitly starting or ending a trip',async({page})=>{
 test.setTimeout(120000);
 const driving=page.getByRole('button',{name:'Driving',exact:false});
 const idle=page.getByRole('button',{name:'Idle',exact:false});
 const rest=page.getByRole('button',{name:'Break',exact:false});
 const available=page.getByRole('button',{name:'✓ Available',exact:true});
 const unavailable=page.getByRole('button',{name:'✕ Unavailable',exact:true});
 await page.goto('/driver');
 await expect(idle).toBeEnabled();
 await rest.click();await expect(rest).toHaveAttribute('aria-pressed','true');
 await expect(available).toBeDisabled();
 await page.reload();await expect(rest).toHaveAttribute('aria-pressed','true');
 await idle.click();await expect(idle).toHaveAttribute('aria-pressed','true');
 await available.click();await expect(available).toHaveAttribute('aria-pressed','true');
 await unavailable.click();await expect(unavailable).toHaveAttribute('aria-pressed','true');
 await available.click();await expect(available).toHaveAttribute('aria-pressed','true');
 await driving.click();await expect(page).toHaveURL(/\/driver\/trip$/);
 await expect(page.getByRole('button',{name:'Start Trip',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Start Trip',exact:true}).click();
 await expect(page.getByRole('button',{name:'End Trip',exact:true})).toBeVisible();
 try{
   await page.goto('/driver');await expect(driving).toBeEnabled();
   await driving.click();await expect(driving).toHaveAttribute('aria-pressed','true');
   await expect(available).toBeDisabled();
   await rest.click();await expect(rest).toHaveAttribute('aria-pressed','true');
   await expect(page.getByTestId('journey-trip')).toHaveText('Active trip');
   await page.reload();await expect(rest).toHaveAttribute('aria-pressed','true');
 }finally{
   await page.goto('/driver/trip');
   await page.getByRole('button',{name:'End Trip',exact:true}).click();
   await expect(page.getByRole('button',{name:'Start Trip',exact:true})).toBeVisible();
 }
 await page.goto('/driver');await expect(idle).toHaveAttribute('aria-pressed','true');
 await expect(available).toHaveAttribute('aria-pressed','true');
});
