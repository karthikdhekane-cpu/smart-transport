const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const ts = require('typescript');
const { chromium } = require('@playwright/test');
const { webpack } = require('next/dist/compiled/webpack/webpack');
const root = join(__dirname, '../..');

// Bundle the actual role-mounted SOS components, with only the incident transport stubbed.
// No Next server, Firebase service, user account, or live incident is accessed.
async function buildHarness(workspace) {
  for(const name of ['components/sos/SOSButton.tsx','components/sos/SOSModal.tsx','lib/sosAlarm.ts','lib/operation-id.ts']){
    const dest=join(workspace,name.replace(/\.tsx?$/,'.js'));
    mkdirSync(join(dest,'..'),{recursive:true});
    const {outputText}=ts.transpileModule(readFileSync(join(root,name),'utf8'),{
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
    });
    writeFileSync(dest,outputText);
  }
  writeFileSync(join(workspace,'lib/api-client.js'),`exports.apiRequest=async function(path,options={}) {
    const state=window.__sosTest;
    if(path!=='/api/safety/incidents') throw Error('Unexpected application endpoint');
    if(options.method==='POST') {
      state.posts.push(options.body);
      return {incident:{id:'mock-incident',reporterName:'Synthetic student',status:'open'}};
    }
    return {incidents:[]};
  };`);
  writeFileSync(join(workspace,'entry.js'),`const React=require('react');
    const {createRoot}=require('react-dom/client');
    const SOSButton=require('./components/sos/SOSButton').default;
    createRoot(document.getElementById('root')).render(React.createElement(SOSButton,{userName:'Synthetic student',busId:'Synthetic bus',size:'lg'}));`);
  const output=join(workspace,'out');
  await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(workspace,'entry.js'),
    output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':workspace},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']}},
    (error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
  return readFileSync(join(output,'bundle.js'),'utf8');
}
async function instrument(page,bundle){
  await page.route('**/*',route=>route.abort());
  await page.setContent('<style>#root { padding: 40px; } #root button {width:144px;height:144px;}</style><div id="root"></div>');
  await page.evaluate(()=>{
    window.__sosTest={starts:0,stops:0,analyser:null,posts:[]};
    const state=window.__sosTest;
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(destination,...args){
      if(destination instanceof AudioDestinationNode && !state.analyser){
        state.analyser=this.context.createAnalyser();connect.call(this,state.analyser);
      }
      return connect.call(this,destination,...args);
    };
    const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(...args){state.starts++;return start.apply(this,args);};
    OscillatorNode.prototype.stop=function(...args){state.stops++;return stop.apply(this,args);};
  });
  await page.addScriptTag({content:bundle});
  await page.getByRole('button',{name:'SOS',exact:true}).waitFor();
}
const observed=page=>page.evaluate(()=>({starts:window.__sosTest.starts,stops:window.__sosTest.stops,posts:window.__sosTest.posts.length}));
const peak=page=>page.evaluate(()=>{
  const analyser=window.__sosTest.analyser;
  if(!analyser)return 0;
  const samples=new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(samples);
  return Math.max(...samples.map(Math.abs));
});
test('original SOS component: three-second hold, actual siren, cancel, mute, explicit report, confirm/close and touch', {timeout:60000}, async()=>{
  const workspace=mkdtempSync(join(tmpdir(),'campbus-sos-harness-'));
  let browser;
  try {
    const bundle=await buildHarness(workspace);
    browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--mute-audio']});
    const page=await browser.newPage();
    await instrument(page,bundle);
    const sos=page.getByRole('button',{name:'SOS',exact:true});
    const center=await sos.boundingBox();
    const x=center.x+center.width/2,y=center.y+center.height/2;
    await sos.click(); // short tap
    await page.waitForTimeout(340);
    assert.equal((await observed(page)).starts,0);
    assert.equal((await observed(page)).posts,0);
    await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(850);
    assert.equal((await observed(page)).starts,0);
    await page.mouse.move(x+center.width*2,y);await page.mouse.up(); // cancelled by leaving the target
    await page.waitForTimeout(2400);
    assert.equal((await observed(page)).starts,0);assert.equal(await page.getByRole('dialog').count(),0);
    await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(2500);
    assert.equal((await observed(page)).starts,0);
    assert.equal(await page.getByRole('dialog').count(),0);
    await page.getByRole('dialog').waitFor({timeout:1500});
    await page.mouse.up();await page.waitForTimeout(300);
    assert.equal((await observed(page)).starts,4);assert.equal((await observed(page)).posts,0);
    assert.ok(await peak(page)>0.005,'actual Web Audio waveform audible after hold');
    await page.getByText('No incident submitted.',{exact:false}).waitFor();
    await page.getByRole('button',{name:/Stop Emergency Alert/}).click();
    await page.getByRole('alertdialog').waitFor();
    await page.getByRole('button',{name:/Continue Alert/}).click(); // cancelling stop leaves alarm running
    assert.equal((await observed(page)).stops,0);
    await page.getByRole('button',{name:/Mute Alarm Only/}).click();
    await page.waitForTimeout(700);
    assert.equal((await observed(page)).stops,4);
    assert.ok(await peak(page)<0.005,'mute ends audio waveform');
    assert.equal((await observed(page)).posts,0);
    await page.getByLabel('Describe the incident').fill('Synthetic hold test report');
    await page.getByRole('button',{name:'Send SOS report',exact:true}).click();
    await page.getByText(/Report saved to the administrator inbox/).waitFor();
    assert.equal((await observed(page)).posts,1);
    await page.getByRole('button',{name:/Stop Emergency Alert/}).click();
    await page.getByRole('button',{name:/Yes, Stop Local Alarm/}).click();
    await page.getByText('Local SOS Alarm Stopped',{exact:true}).waitFor();
    await page.getByRole('dialog').waitFor({state:'hidden',timeout:3500});
    assert.equal((await observed(page)).posts,1,'stop never resolves or sends another report');

    // Touch input uses real Chromium DevTools touch events (not a click simulation).
    const touch=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    await instrument(touch,bundle);
    const box=await touch.getByRole('button',{name:'SOS',exact:true}).boundingBox();
    const point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
    const cdp=await touch.context().newCDPSession(touch);
    const startTouch=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    const cancelTouch=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    const endTouch=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await startTouch();await touch.waitForTimeout(500);await cancelTouch();await touch.waitForTimeout(2700);
    assert.equal((await observed(touch)).starts,0);assert.equal((await observed(touch)).posts,0);
    await startTouch();await touch.waitForTimeout(2500);
    assert.equal((await observed(touch)).starts,0);
    await touch.getByRole('dialog').waitFor({timeout:1500});await endTouch();await touch.waitForTimeout(300);
    assert.equal((await observed(touch)).starts,4);assert.equal((await observed(touch)).posts,0);
    assert.ok(await peak(touch)>0.005,'touch hold produces nonzero audio signal');
    await touch.getByRole('button',{name:/Stop Emergency Alert/}).click();
    await touch.getByRole('button',{name:/Yes, Stop Local Alarm/}).click();
    await touch.getByRole('dialog').waitFor({state:'hidden',timeout:3500});
    assert.equal((await observed(touch)).posts,0);
  }finally{await browser?.close();rmSync(workspace,{recursive:true,force:true});}
});
