import { test, expect } from './fixtures';

async function assertSmoothLayout(page: import('@playwright/test').Page, label: string) {
  const result = await page.evaluate(async () => {
    const widths = { viewport: innerWidth, body: document.documentElement.scrollWidth };
    const motion = getComputedStyle(document.documentElement).scrollBehavior;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const start = performance.now();
    const frames:number[] = [];
    let previous = start;
    for (let i=0;i<14;i++) {
      await new Promise<void>(resolve => requestAnimationFrame(timestamp => {
        window.scrollBy(0,120);
        frames.push(timestamp-previous);
        previous=timestamp;
        resolve();
      }));
    }
    return {widths,motion,canvasCount:document.querySelectorAll('canvas').length,
      domContentLoadedMs:navigation?.domContentLoadedEventEnd ?? 0,
      medianFrameMs:frames.slice(1).sort((a,b)=>a-b)[6],
      maxFrameMs:Math.max(...frames.slice(1))};
  });
  console.log(label, JSON.stringify(result));
  expect(result.widths.body).toBeLessThanOrEqual(result.widths.viewport + 2);
  expect(result.canvasCount).toBe(0);
  expect(result.motion).toBe('auto');
}

test('mobile landing uses no private data, fake KPI or animated canvas', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const apiCalls:string[]=[];
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')) apiCalls.push(new URL(r.url()).pathname);});
  await page.goto('/');
  await expect(page.getByRole('heading', {name:/Smart College Transport/})).toBeVisible();
  await expect(page.getByText('480+', {exact:true})).toHaveCount(0);
  await expect(page.getByText('94.2%', {exact:true})).toHaveCount(0);
  expect(apiCalls).not.toContain('/api/journey');
  expect(apiCalls).not.toContain('/api/gps');
  await assertSmoothLayout(page,'landing 390px');
});

test('mobile authenticated student dashboard stays narrow, reads real journey, and avoids background canvas', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/student');
  const card=page.getByRole('article',{name:'Journey Synthetic bus',exact:true});
  await expect(card).toBeVisible({timeout:20000});
  await expect(page.getByText('Legacy simulation preview',{exact:false})).toHaveCount(0);
  await assertSmoothLayout(page,'student 390px');
  await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(page.getByRole('navigation',{name:'student navigation'})).toBeVisible();
  await page.getByRole('navigation',{name:'student navigation'}).getByRole('link',{name:'Live Tracking'}).click();
  await expect(page).toHaveURL(/\/student\/tracking$/);
});
