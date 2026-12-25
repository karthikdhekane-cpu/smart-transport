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
 for(const file of ['components/journey/FamilyTracking.tsx','components/journey/FamilyDashboard.tsx','features/gps-tracking/components/live/BusLocation.tsx','lib/live-eta.ts','features/gps-tracking/components/live/GoogleMapToggle.tsx','features/gps-tracking/components/live/GoogleBusMap.tsx','features/gps-tracking/components/live/googleMaps.ts','lib/campus-route.ts']){
  put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 }
 put('features/gps-tracking/components/live/ActualBusMap.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('features/gps-tracking/components/live/LiveEtaPanel.js',`exports.LiveEtaPanel=()=>null;`);
 put('features/notifications/live/useLiveNotifications.js',`exports.useLiveNotifications=()=>({});`);
 put('features/gps-tracking/components/live/useGpsFeed.js',`const React=require('react');exports.useGpsFeed=(url)=>{const [n,set]=React.useState(0);React.useEffect(()=>{const t=setInterval(()=>set(x=>x+1),100);return()=>clearInterval(t)},[]);const t=window.__mapTest;const route={id:'route',name:'North Route',stops:[{id:'one',name:'Pickup One',lat:15.37,lng:75.1,order:0,scheduledTime:null},{id:'two',name:'Pickup Two',lat:15.38,lng:75.12,order:1,scheduledTime:null}]};const bus={busId:'bus',busNumber:'Synthetic Bus',tripId:t.active?'trip':null,active:!!t.active,route,location:t.location??null,reason:t.location?'tracking':t.active?'no-fix':'no-trip',estimates:[],speedKmh:null,pickupStopId:'one',alarm:null};return {data:url.startsWith('/api/eta')||t.role==='student'?bus:{students:[{id:'s',name:'Synthetic Student'}],studentId:'s',bus},age:0};};`);
 put('lib/api-client.js',`exports.apiRequest=()=>Promise.reject(Error('Unexpected request in map test'));`);
 put('lib/auth-context.js',`exports.useAuth=()=>({role:window.__mapTest.role,currentUser:{uid:'synthetic'},displayName:'Synthetic'});`);
 put('next-navigation.js',`exports.useRouter=()=>({push(){}});`);
 put('next-dynamic.js',`exports.__esModule=true;const React=require('react');exports.default=(load,opts)=>{const Component=React.lazy(load);return props=>React.createElement(React.Suspense,{fallback:React.createElement(opts.loading)},React.createElement(Component,props))};`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./components/journey/FamilyTracking').FamilyTracking;createRoot(document.getElementById('root')).render(React.createElement(Page,{role:window.__mapTest.role}));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/navigation':join(dir,'next-navigation.js'),'next/dynamic':join(dir,'next-dynamic.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify('SYNTHETIC-UNIT-TEST-KEY'),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('false')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
const sdk=`(()=>{class MapHandle{constructor(el,opt){window.__mapTest.maps++;el.style.background='#ddd';el.setAttribute('data-loaded-map','yes');}panTo(){}fitBounds(){}setZoom(){}}class Marker{constructor(opts){Object.assign(this,opts);window.__mapTest.markers++;window.__mapTest.placed.push(this);}append(node){this.node=node;}}class Polyline{constructor(opts){window.__mapTest.path=opts.path;window.__mapTest.strokeWeight=opts.strokeWeight;}setPath(path){window.__mapTest.path=path;}setMap(){}setOptions(){}}window.google={maps:{Map:MapHandle,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{extend(){}},event:{clearInstanceListeners(){}},importLibrary:async name=>({Route:{computeRoutes:async req=>{window.__mapTest.requests.push(req);if(window.__mapTest.failRoad)throw Error('429 quota exhausted');return {routes:[{path:[req.origin,...req.intermediates.map(x=>x.location),req.destination],legs:[{},{},{}]}]};}}})}};window.__campbusGoogleReady();})();`;

test('Student and Parent tracking use campus roundtrip, keep original pickup stops, and only move live marker on GPS',{timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-family-roundtrip-'));let browser;
 try{
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const role of ['student','parent']){
   const mobile=role==='parent';
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await context.newPage();
   await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js')return route.fulfill({status:200,contentType:'application/javascript',body:sdk});return route.abort();});
   await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');await page.addStyleTag({content:css});await page.evaluate(role=>window.__mapTest={role,maps:0,markers:0,path:[],requests:[],placed:[],active:false,location:null},role);await page.addScriptTag({content:js});
   const open=page.getByRole('button',{name:'Show Google Maps',exact:true});
   await open.waitFor();
   const points=(await page.locator('polyline.route-line').getAttribute('points')).split(' ');
   assert.equal(points.length,4); assert.equal(points[0],points[3]);
   const timeline=page.getByRole('region',{name:'Route Timeline'});
   assert.equal(await timeline.getByText('Pickup One · Pickup stop',{exact:true}).count(),1);
   assert.equal(await timeline.getByText('Pickup Two',{exact:true}).count(),1);
   assert.equal(await timeline.getByText(/KLEIT/).count(),0);
   if(mobile)await open.tap();else await open.click();
   await page.waitForFunction(()=>window.__mapTest.path.length===4);
   const req=await page.evaluate(()=>window.__mapTest.requests[0]);
   const campus={lat:15.35154,lng:75.08188};
   assert.deepEqual(req.origin,campus);assert.deepEqual(req.destination,campus);
   assert.deepEqual(req.intermediates.map(x=>x.location),[{lat:15.37,lng:75.1},{lat:15.38,lng:75.12}]);
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('planned departure')));
   assert.equal(await page.evaluate(()=>window.__mapTest.placed.filter(m=>m.map&&m.title.startsWith('Bus ')).length),0);
   await page.evaluate(()=>{window.__mapTest.active=true;window.__mapTest.location={lat:15.362,lng:75.122,headingDeg:45,validForMs:20000,accuracy:12};});
   await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title==='Bus Synthetic Bus'&&m.position.lat===15.362));
   assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
   await context.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
