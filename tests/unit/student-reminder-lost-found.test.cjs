const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,mkdirSync,writeFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const ts=require('typescript');
const {chromium}=require('@playwright/test');
const {webpack}=require('next/dist/compiled/webpack/webpack');
const postcss=require('postcss'),tailwind=require('tailwindcss');
const root=join(__dirname,'../..');
async function bundle(dir){
 const put=(path,code)=>{const file=join(dir,path);mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,code);};
 for(const file of ['components/journey/FamilyEtaPage.tsx','features/lost-found/LiveLostFoundPage.tsx','lib/live-eta.ts'])
  put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 put('lib/auth-context.js',"exports.useAuth=()=>({currentUser:{uid:'synthetic-student'},role:'student'});");
 put('features/gps-tracking/components/live/useGpsFeed.js',"exports.useGpsFeed=()=>({data:window.__studentTest.eta,age:0});");
 put('lib/api-client.js',`
 exports.apiRequest=async(path,options={})=>{
  const t=window.__studentTest;
  if(path==='/api/lost-found'&&!options.method){t.reads++;if(t.fail)throw Error('Synthetic database error');return {items:[],assignedBus:t.bus};}
  t.writes.push({path,method:options.method,body:options.body});
  if(path==='/api/eta'&&options.method==='PUT'){t.eta.alarm={routeId:'route',...options.body};return {alarm:t.eta.alarm};}
  if(path==='/api/eta'&&options.method==='DELETE'){t.eta.alarm=null;return {};}
  return {id:'synthetic-report'};
 }; `);
 put('entry.js',`
 const React=require('react');const {createRoot}=require('react-dom/client');
 const Eta=require('./components/journey/FamilyEtaPage').FamilyEtaPage;
 const Lost=require('./features/lost-found/LiveLostFoundPage').default;
 createRoot(document.getElementById('root')).render(React.createElement(window.__studentTest.mode==='eta'?Eta:Lost,window.__studentTest.mode==='eta'?{enableAlarm:true}:{role:'student'}));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
async function mount(page,js,css,mode,fail=false,bus={id:'assigned-bus',number:'Synthetic Bus'}){
 await page.route('**/*',route=>route.abort());
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div class="dashboard-shell"><div id="root"></div></div>');
 await page.addStyleTag({content:css});
 await page.evaluate(({mode,fail,bus})=>{window.__studentTest={mode,fail,bus,reads:0,writes:[],eta:{busId:'synthetic-bus',busNumber:'Synthetic Bus',tripId:null,active:false,route:{id:'route',name:'Synthetic Route',stops:[{id:'stop-one',name:'Synthetic Stop',lat:15,lng:75,order:0,scheduledTime:null}]},location:null,speedKmh:null,estimates:[],alarm:null,reason:'no-trip'}};},{mode,fail,bus});
 await page.addScriptTag({content:js});
}
test('actual Student reminder CTA is visually sized, responsive, disabled without stop, accessible and still saves/removes', {timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-student-reminder-'));let browser;
 try{
  const {js,css}=await bundle(dir);browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const mobile of [false,true]){
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await context.newPage();await mount(page,js,css,'eta');
   const reminder=page.getByRole('region',{name:'Arrival reminder'}),save=reminder.getByRole('button',{name:'Save reminder',exact:true});
   await save.waitFor();assert.equal(await save.isDisabled(),true);
   assert.ok((await save.boundingBox()).height>=44,'accessible touch target');
   assert.equal(await save.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(226, 232, 240)');
   await page.getByLabel('Select a route stop').selectOption('stop-one');
   const ten=reminder.getByRole('button',{name:'10 min before',exact:true});
   if(mobile)await ten.tap();else await ten.click();
   assert.equal(await ten.getAttribute('aria-pressed'),'true');
   assert.equal(await reminder.getByLabel('Lead time').inputValue(),'10');
   assert.equal(await save.isDisabled(),false);
   await page.waitForFunction(()=>{const el=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Save reminder');return !!el&&getComputedStyle(el).backgroundColor==='rgb(4, 120, 87)';});
   assert.equal(await save.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(4, 120, 87)');
   assert.equal(await save.evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
   assert.equal(await save.locator('svg[aria-hidden=true]').count(),1);
   if(mobile){const b=await save.boundingBox(),r=await reminder.boundingBox();assert.ok(b.width>r.width-55&&b.width<390);await save.tap();}
   else{assert.ok((await save.boundingBox()).width>=172);await save.focus();await save.press('Enter');}
   await page.getByTestId('saved-eta-alarm').waitFor();
   assert.equal(await page.getByTestId('saved-eta-alarm').textContent(),'Saved: 10 minutes before Synthetic Stop');
   assert.deepEqual(await page.evaluate(()=>window.__studentTest.writes[0]),{path:'/api/eta',method:'PUT',body:{stopId:'stop-one',minutes:10}});
   await reminder.getByRole('button',{name:'Remove reminder'}).click();
   await page.getByText('Arrival reminder removed',{exact:true}).waitFor();
   assert.equal(await page.getByTestId('saved-eta-alarm').count(),0);
   await context.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
test('actual Lost & Found page distinguishes real load error from successful empty, retries and auto-selects only the authorized assigned bus', {timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-student-lost-'));let browser;
 try{
  const {js,css}=await bundle(dir);browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});await mount(page,js,css,'lost',true);
  await page.getByRole('heading',{name:'Couldn’t load lost & found'}).waitFor();
  assert.equal(await page.getByText(/Reconnecting/).count(),0);
  assert.equal(await page.getByText('No lost item reports.',{exact:true}).count(),0);
  assert.equal(await page.getByRole('heading',{name:'Report lost item'}).count(),0);
  await page.evaluate(()=>window.__studentTest.fail=false);
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await page.getByRole('heading',{name:'No lost item reports.',exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Couldn’t load lost & found'}).count(),0);
  const bus=page.getByLabel('Bus for this report');
  assert.equal(await bus.inputValue(),'assigned-bus');assert.equal(await bus.locator('option').count(),1);
  assert.equal(await bus.isDisabled(),false);
  await page.getByLabel('Item name').fill('Synthetic item');
  await page.getByLabel('Description').fill('Synthetic description');
  await page.getByRole('button',{name:'Submit report'}).click();
  await page.getByText(/Report saved/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__studentTest.writes[0]),{path:'/api/lost-found',method:'POST',body:{item:'Synthetic item',description:'Synthetic description'}});
  const unassigned=await browser.newPage();await mount(unassigned,js,css,'lost',false,null);
  await unassigned.getByRole('heading',{name:'No lost item reports.',exact:true}).waitFor();
  assert.equal(await unassigned.getByLabel('Bus for this report').isDisabled(),true);
  assert.equal(await unassigned.getByRole('button',{name:'Submit report'}).isDisabled(),true);
  assert.equal(await unassigned.evaluate(()=>window.__studentTest.writes.length),0);
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
