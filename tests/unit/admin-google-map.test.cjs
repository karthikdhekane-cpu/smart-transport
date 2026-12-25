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
 for(const file of ['app/admin/page.tsx','lib/safety-incidents.ts','features/gps-tracking/components/live/GoogleBusMap.tsx','features/gps-tracking/components/live/googleMaps.ts','lib/campus-route.ts','features/gps-tracking/components/live/BusLocation.tsx']){
  put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 }
 put('components/layout/DashboardLayout.js',`exports.__esModule=true;exports.default=({children})=>children;`);
 put('components/sos/SOSButton.js',`exports.__esModule=true;exports.default=()=>null;`);
 for(const name of ['PageHeader','MetricCard'])put('components/ui/'+name+'.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('features/gps-tracking/components/live/useGpsFeed.js',`const React=require('react');exports.useGpsFeed=()=>{const [n,set]=React.useState(0);React.useEffect(()=>{const t=setInterval(()=>set(x=>x+1),100);return()=>clearInterval(t)},[]);const t=window.__mapTest;return {data:{buses:t.planned||t.active?[{busId:'bus',busNumber:'Synthetic Bus',active:t.active,location:t.location,stale:t.stale,awaitingFirstFix:t.active&&!t.location&&!t.stale}]:[],nextCursor:null},age:0};};`);
 put('features/gps-tracking/components/live/ActualBusMap.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('components/admin/CampusWeatherCard.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('lib/auth-context.js',`exports.useAuth=()=>({currentUser:{uid:'admin'}});`);
 put('next-dynamic.js',`exports.__esModule=true;const React=require('react');exports.default=(load,opts)=>{const Component=React.lazy(load);return props=>React.createElement(React.Suspense,{fallback:React.createElement(opts.loading)},React.createElement(Component,props))};`);
 put('components/driver/useDriverData.js',`const React=require('react');exports.usePortalPoll=(endpoint)=>{const [n,set]=React.useState(0);React.useEffect(()=>{const t=setInterval(()=>set(x=>x+1),150);return()=>clearInterval(t)},[]);const t=window.__mapTest;const data=endpoint.includes('/journey')?{buses:t.planned||t.active?[{busId:'bus',busNumber:'Synthetic Bus',active:t.active,plannedDeparture:{lat:15.35154,lng:75.08188,name:'KLEIT'},assignedCount:0,capacity:40,occupancy:null,routeName:'Hosur',mapRoute:t.route?{name:'Hosur',color:'#059669',stops:[{name:'Akshay Park',lat:15.36,lng:75.12},{name:'Hubli Central Bus Stand',lat:15.37,lng:75.13},{name:'Hosur',lat:15.38,lng:75.14}]}:null},...(t.second?[{busId:'second',busNumber:'Second Bus',active:false,routeName:'Other',mapRoute:{name:'Other',stops:[{name:'A',lat:15.39,lng:75.15},{name:'B',lat:15.4,lng:75.16}]}}]:[])]:[],nextCursor:null}:endpoint.includes('/summary')?{buses:1,students:0,routes:1,activeTrips:t.active?1:0}:endpoint.includes('/incidents')?{incidents:t.incidents??[]}:{alerts:[],activity:[]};return {data,error:null,loading:false,refresh(){}}};`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./app/admin/page').default;createRoot(document.getElementById('root')).render(React.createElement(Page));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/navigation':join(dir,'next-navigation.js'),'next/dynamic':join(dir,'next-dynamic.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify('SYNTHETIC-UNIT-TEST-KEY'),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('false')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
const sdk=`(()=>{class MapHandle{constructor(el,opt){window.__mapTest.maps++;window.__mapTest.initialCenter=opt.center;el.style.background='#ddd';el.setAttribute('data-loaded-map','yes');}panTo(p){window.__mapTest.center=p;}fitBounds(){}setZoom(){}}class Marker{constructor(opts){Object.assign(this,opts);window.__mapTest.markers++;window.__mapTest.placed.push(this);}append(node){this.node=node;}}class Polyline{constructor(opts){window.__mapTest.path=opts.path;window.__mapTest.strokeWeight=opts.strokeWeight;}setPath(path){window.__mapTest.path=path;}setMap(){}setOptions(){}}window.google={maps:{Map:MapHandle,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{extend(){}},event:{clearInstanceListeners(){}},importLibrary:async name=>({Route:{computeRoutes:async req=>{window.__mapTest.requests.push(req);if(window.__mapTest.failRoad)throw Error('429 quota exhausted');return {routes:[{path:[req.origin,...req.intermediates.map(w=>w.location),req.destination],legs:[{},{},{}]}]};}}})}};window.__campbusGoogleReady();})();`;

test('Admin default map opens on empty fleet at campus, adds only real fresh markers, retains map across polls and stale fixes',{timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-admin-map-'));let browser;
 try {
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const mobile of [false,true]) {
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await context.newPage();let scripts=0;
   await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js'){scripts++;return route.fulfill({status:200,contentType:'application/javascript',body:sdk});}return route.abort();});
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');
   await page.addStyleTag({content:css});await page.evaluate(()=>window.__mapTest={maps:0,markers:0,path:[],requests:[],placed:[],active:false,location:null,stale:false,planned:false});await page.addScriptTag({content:js});
   await page.getByText('Live GPS Map',{exact:true}).waitFor();await page.waitForFunction(()=>window.__mapTest.maps===1);
   await page.getByText('No current live GPS positions',{exact:true}).waitFor();
   await page.evaluate(()=>{window.__mapTest.incidents=[{id:'sos-test',reporterUid:'private-fixture-id',reporterName:'Synthetic Student',reporterRole:'student',busId:'synthetic-bus',busNumber:'Synthetic Bus',message:'Synthetic SOS message',status:'open',createdAt:1700000000000}];});
   await page.getByText('Synthetic Student · Student',{exact:true}).first().waitFor();
   assert.equal(await page.getByText('Synthetic Student · Student',{exact:true}).count(),2,'critical banner and Live Alerts both show authenticated reporter');
   assert.equal(await page.getByText('Bus Synthetic Bus · open',{exact:true}).count(),2);
   assert.equal(await page.getByText('Synthetic SOS message',{exact:true}).count(),2);
   assert.equal(await page.getByText('private-fixture-id',{exact:true}).count(),0);
   assert.equal(await page.getByRole('button',{name:'Show Google Maps'}).count(),0);
   assert.deepEqual(await page.evaluate(()=>window.__mapTest.initialCenter),{lat:15.35154,lng:75.08188});
   assert.equal(await page.evaluate(()=>window.__mapTest.placed.length),0);
   await page.evaluate(()=>{window.__mapTest.planned=true;window.__mapTest.route=true;});await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('planned departure')));
   assert.equal(await page.evaluate(()=>window.__mapTest.placed.filter(m=>m.map&&m.title.startsWith('Bus ')).length),0);
   await page.getByText('Driving route · KLEIT → stops → KLEIT',{exact:true}).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.__mapTest.requests[0].origin),{lat:15.35154,lng:75.08188});assert.deepEqual(await page.evaluate(()=>window.__mapTest.requests[0].destination),{lat:15.35154,lng:75.08188});
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   await page.getByText('0 active trips',{exact:true}).waitFor();
   await page.getByText('0 buses tracked',{exact:true}).waitFor();
   await page.evaluate(()=>{window.__mapTest.active=true;window.__mapTest.location=null;});
   await page.getByText('1 active trips',{exact:true}).waitFor();await page.getByText('0 buses tracked',{exact:true}).waitFor();
   await page.evaluate(()=>{window.__mapTest.location={lat:15.37,lng:75.13,validForMs:20000};});
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title==='Bus Synthetic Bus'));
   await page.getByText('1 buses tracked',{exact:true}).waitFor();
   const markerIndex=await page.evaluate(()=>window.__mapTest.placed.findIndex(m=>m.map&&m.title==='Bus Synthetic Bus'));
   await page.evaluate(()=>{window.__mapTest.location={lat:15.371,lng:75.131,validForMs:20000,headingDeg:90};});
   await page.waitForFunction(i=>window.__mapTest.placed[i].position.lat===15.371,markerIndex);
   await page.evaluate(()=>{window.__mapTest.stale=true;window.__mapTest.location=null;});
   await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&(m.title.startsWith('Bus ')||m.title.includes('planned departure'))));
   await page.getByText('No current live GPS positions',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.__mapTest.maps),1);assert.equal(scripts,1);assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   await page.evaluate(()=>{window.__mapTest.second=true;});
   const selector=page.getByLabel('Configured route bus');await selector.selectOption('second');
   await page.waitForFunction(()=>window.__mapTest.requests.length===2&&window.__mapTest.path.length===4);
   await page.getByText('Driving route · KLEIT → stops → KLEIT',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),2);
   await selector.selectOption('bus');
   await page.getByText('Driving route · KLEIT → stops → KLEIT',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),2);
   assert.equal(await page.evaluate(()=>window.__mapTest.maps),1);assert.equal(scripts,1);
   await context.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
