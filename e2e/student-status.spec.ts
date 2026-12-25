import { test,expect } from './fixtures';
test('parent cannot manufacture student attendance in the authenticated dashboard',async({page})=>{
  await page.goto('/parent');
  await expect(page.getByRole('article',{name:'Journey Synthetic bus',exact:true})).toBeVisible({timeout:20000});
  await expect(page.getByRole('button',{name:'Picked Up',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Dropped Off',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'On Bus',exact:true})).toHaveCount(0);
});
