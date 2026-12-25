import { test,expect } from './fixtures';
test('student ETA uses assigned route data, not a fabricated route-change control',async({page})=>{
  await page.goto('/student/eta');
  await expect(page.getByRole('heading',{name:'AI ETA Engine ⏱️'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Change to Route/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Back to Route/})).toHaveCount(0);
  await expect(page.getByText(/Synthetic route/).first()).toBeVisible({timeout:20000});
});
