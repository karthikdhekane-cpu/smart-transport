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
 for(const file of ['app/driver/page.tsx','components/map/MapMock.tsx','features/gps-tracking/components/live/GoogleMapToggle.tsx','features/gps-tracking/components/live/GoogleBusMap.tsx','features/gps-tracking/components/live/googleMaps.ts','lib/campus-route.ts']){
  put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 }
 put('components/layout/DashboardLayout.js',`exports.__esModule=true;exports.default=({children})=>children;`);
 put('components/sos/SOSButton.js',`exports.__esModule=true;exports.default=()=>null;`);
 for(const name of ['PageHeader','MetricCard'])put('components/ui/'+name+'.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('features/gps-tracking/components/live/useGpsFeed.js',`const React=require('react');exports.useGpsFeed=()=>{const [n,set]=React.useState(0);React.useEffect(()=>{const t=setInterval(()=>set(x=>x+1),100);return()=>clearInterval(t)},[]);const t=window.__mapTest;return {data:{busId:'bus',route:{id:'route',name:'Hosur'},tripId:t.active?'trip':null,active:!!t.active,location:t.location??null,stale:t.stale?true:undefined,reason:t.stale?'stale':t.location?'tracking':t.active?'no-fix':'no-trip'},age:0};};`);
 put('lib/api-client.js',`exports.apiRequest=()=>Promise.reject(Error('Unexpected mutation in map test'));`);
 put('lib/auth-context.js',`exports.useAuth=()=>({displayName:'Synthetic Driver'});`);
 put('next-navigation.js',`exports.useRouter=()=>({push(){}});`);
 put('next-dynamic.js',`exports.__esModule=true;const React=require('react');exports.default=(load,opts)=>{const Component=React.lazy(load);return props=>React.createElement(React.Suspense,{fallback:React.createElement(opts.loading)},React.createElement(Component,props))};`);
 put('components/driver/useDriverData.js',`const React=require('react');exports.usePortalPoll=(endpoint)=>{const [n,set]=React.useState(0);React.useEffect(()=>{const timer=setInterval(()=>set(x=>x+1),150);return()=>clearInterval(timer)},[]);const data=endpoint.startsWith('/api/routes/')?{route:{name:'Hosur',color:'#059669',stops:[{name:'Akshay Park',lat:15.36,lng:75.12},{name:'Hubli Central Bus Stand',lat:15.37,lng:75.13},{name:'Hosur',lat:15.38,lng:75.14}]}}:endpoint.includes('view=attendance')?{bus:{id:'bus',number:'Synthetic Bus',capacity:40},route:{id:'route',name:'Hosur'},trip:window.__mapTest.active?{id:'trip'}:null,students:[],attendance:[]}:endpoint==='/api/journey'?{buses:[{busId:'bus',busNumber:'Synthetic Bus',routeName:'Hosur',active:window.__mapTest.active,assignedCount:2,capacity:40}]}:endpoint.includes('history')?{trips:[]}: {incidents:[]};return {data,error:null,loading:false,refresh(){}}};`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./app/driver/page').default;createRoot(document.getElementById('root')).render(React.createElement(Page));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/navigation':join(dir,'next-navigation.js'),'next/dynamic':join(dir,'next-dynamic.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify('SYNTHETIC-UNIT-TEST-KEY'),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('false')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
const sdk=`(()=>{class MapHandle{constructor(el,opt){window.__mapTest.maps++;el.style.background='#ddd';el.setAttribute('data-loaded-map','yes');}panTo(){}fitBounds(){}setZoom(){}}class Marker{constructor(opts){Object.assign(this,opts);window.__mapTest.markers++;window.__mapTest.placed.push(this);}append(node){this.node=node;}}class Polyline{constructor(opts){window.__mapTest.path=opts.path;window.__mapTest.strokeWeight=opts.strokeWeight;}setPath(path){window.__mapTest.path=path;}setMap(){}setOptions(){}}window.google={maps:{Map:MapHandle,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{extend(){}},event:{clearInstanceListeners(){}},importLibrary:async name=>({Route:{computeRoutes:async req=>{window.__mapTest.requests.push(req);if(window.__mapTest.failRoad)throw Error('429 quota exhausted');return {routes:[{path:[req.origin,{lat:15.354,lng:75.09},req.intermediates[0].location,{lat:15.365,lng:75.125},req.intermediates[1].location,req.intermediates[2].location,req.destination],legs:[{},{},{}]}]};}}})}};window.__campbusGoogleReady();})();`;
test('actual Driver dashboard map selection is clickable at desktop and mobile, remains open under data polls, and reuses SDK on reopening',{timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-driver-map-'));let browser;
 try{
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const [mobile,failRoad] of [[false,false],[true,false],[false,true]]){
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await context.newPage();let scripts=0;
   await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js'){scripts++;return route.fulfill({status:200,contentType:'application/javascript',body:sdk});}return route.abort();});
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');await page.addStyleTag({content:css});await page.evaluate(failRoad=>window.__mapTest={maps:0,markers:0,path:[],requests:[],failRoad,placed:[],active:false,location:null,stale:false},failRoad);await page.addScriptTag({content:js});
   const open=page.getByRole('button',{name:'Show Google Maps',exact:true});
   await open.scrollIntoViewIfNeeded();await open.waitFor();
   assert.equal(await open.evaluate(el=>{const box=el.getBoundingClientRect();return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===el;}),true);
   assert.equal(scripts,0);if(mobile)await open.tap();else await open.click();
   const close=page.getByRole('button',{name:'Show route schematic',exact:true});
   await close.waitFor();assert.equal(await close.getAttribute('aria-pressed'),'true');
   if(failRoad){
    await page.getByText('Driving directions unavailable · stop markers only',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__mapTest.path.length),0);
    assert.ok(await page.evaluate(()=>window.__mapTest.markers>=4));
    assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
    await close.click();await open.click();
    await page.getByText('Driving directions unavailable · stop markers only',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
    await context.close();continue;
   }
   await page.waitForFunction(()=>window.__mapTest.maps===1&&window.__mapTest.path.length===7);
   await page.waitForTimeout(750);assert.equal(await close.getAttribute('aria-pressed'),'true');assert.equal(scripts,1);assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   assert.equal(await page.evaluate(()=>window.__mapTest.strokeWeight),7);
   assert.deepEqual(await page.evaluate(()=>window.__mapTest.requests[0].origin),{lat:15.35154,lng:75.08188});assert.deepEqual(await page.evaluate(()=>window.__mapTest.requests[0].destination),{lat:15.35154,lng:75.08188});assert.equal(await page.evaluate(()=>window.__mapTest.requests[0].intermediates.length),3);
   await page.getByText('Driving route · KLEIT → stops → KLEIT',{exact:true}).waitFor();
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('planned departure')));
   assert.equal(await page.evaluate(()=>window.__mapTest.placed.filter(m=>m.map&&m.title.startsWith('Bus ')).length),0);
   await page.evaluate(()=>{window.__mapTest.active=true;window.__mapTest.location={lat:15.362,lng:75.122,headingDeg:45,validForMs:20000};});
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title==='Bus Synthetic Bus'&&m.position.lat===15.362));
   const markerIndex=await page.evaluate(()=>window.__mapTest.placed.findIndex(m=>m.map&&m.title==='Bus Synthetic Bus'));
   await page.evaluate(()=>{window.__mapTest.location={lat:15.363,lng:75.123,headingDeg:90,validForMs:20000};});
   await page.waitForFunction(i=>window.__mapTest.placed[i].position.lat===15.363&&window.__mapTest.placed[i].node.querySelector('[data-testid="bus-heading"]')?.style.transform==='rotate(90deg)',markerIndex);
   await page.evaluate(()=>{window.__mapTest.stale=true;window.__mapTest.location=null;});
   await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&(m.title.startsWith('Bus ')||m.title.includes('planned departure'))));
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   await page.evaluate(()=>{window.__mapTest.active=false;window.__mapTest.stale=false;});
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('planned departure')));

   if(mobile)await close.tap();else await close.click();
   await open.waitFor();if(mobile)await open.tap();else await open.click();
   await page.waitForFunction(()=>window.__mapTest.maps===2);assert.equal(scripts,1);
   assert.equal(await close.getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   await context.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
