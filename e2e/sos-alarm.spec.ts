import { test, expect } from './fixtures';

test('Student and Driver SOS require original three-second hold; local siren and modal do not submit an incident', async ({page})=>{
  const writes:string[]=[];
  page.on('request',request=>{
    if (new URL(request.url()).pathname==='/api/safety/incidents' && request.method()!=='GET') writes.push(request.method());
  });
  await page.addInitScript(()=>{
    const counter={started:0,stopped:0};
    (window as unknown as {sosAudioTest:typeof counter}).sosAudioTest=counter;
    const start=OscillatorNode.prototype.start, stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(when?:number){counter.started++; return start.call(this,when);};
    OscillatorNode.prototype.stop=function(when?:number){counter.stopped++; return stop.call(this,when);};
  });
  const count=()=>page.evaluate(()=> (window as unknown as {sosAudioTest:{started:number;stopped:number}}).sosAudioTest);
  for(const path of ['/student','/student/safety','/driver']) {
    await page.goto(path);
    const button=page.getByRole('button',{name:'SOS',exact:true});
    await expect(button).toBeVisible();
    expect((await count()).started).toBe(0);
    await button.click();
    await expect(page.getByRole('dialog',{name:'SOS Active'})).toHaveCount(0);
    expect((await count()).started).toBe(0);
    await button.dispatchEvent('focus');
    await button.focus();
    await page.keyboard.down('Space');
    await page.waitForTimeout(2000);
    expect((await count()).started).toBe(0);
    const modal=page.getByRole('dialog',{name:'SOS Active'});
    await expect(modal).toBeVisible({timeout:3000});
    await page.keyboard.up('Space');
    await expect.poll(async()=> (await count()).started).toBe(4);
    await expect(modal.getByText('Not submitted',{exact:true})).toBeVisible();
    expect(writes).toEqual([]);
    await modal.getByRole('button',{name:/Mute Alarm Only/}).click();
    await expect.poll(async()=> (await count()).stopped).toBe(4);
    await modal.getByRole('button',{name:/Stop Emergency Alert/}).click();
    await expect(page.getByRole('alertdialog',{name:'Stop Emergency Alert?'})).toBeVisible();
    await page.getByRole('button',{name:/Yes, Stop Local Alarm/}).click();
    await expect(page.getByText('Local SOS Alarm Stopped',{exact:true})).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0,{timeout:3500});
    expect(writes).toEqual([]);
  }
});
