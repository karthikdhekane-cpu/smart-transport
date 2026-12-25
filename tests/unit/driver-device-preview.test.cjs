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
 for(const file of ['app/driver/trip/page.tsx','features/gps-tracking/components/live/DriverLocationSharing.tsx','lib/live-gps.ts','lib/live-eta.ts','components/map/MapMock.tsx','features/gps-tracking/components/live/GoogleMapToggle.tsx','features/gps-tracking/components/live/GoogleBusMap.tsx','features/gps-tracking/components/live/googleMaps.ts','lib/campus-route.ts']){
  put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 }
 put('components/layout/DashboardLayout.js',`exports.__esModule=true;exports.default=({children})=>children;`);
 put('features/gps-tracking/components/live/useGpsFeed.js',`const React=require('react');const stops=[{id:'a',name:'A',lat:15.36,lng:75.12},{id:'b',name:'B',lat:15.37,lng:75.13},{id:'c',name:'C',lat:15.38,lng:75.14}];exports.useGpsFeed=()=>{const [n,set]=React.useState(0);React.useEffect(()=>{const t=setInterval(()=>set(x=>x+1),100);return()=>clearInterval(t)},[]);const t=window.__mapTest;return {data:{busId:'bus',route:{id:'route',name:'Hosur',stops},tripId:t.active?'trip':null,active:t.active,location:t.remote??null,stale:t.stale?true:undefined,reason:t.remote?'tracking':'no-fix',estimates:[]},age:0};};`);
 put('lib/api-client.js',`class ApiResponseError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}exports.ApiResponseError=ApiResponseError;exports.apiRequest=async(url,opts={})=>{const t=window.__mapTest;if(url.startsWith('/api/gps?'))return {active:true,serverNow:Date.now(),tripStartedAt:Date.now()-60000};if(url==='/api/gps'&&opts.method==='POST'){t.uploads.push(opts.body);if(t.reject)throw new ApiResponseError(422,'GPS_PRE_TRIP_FIX');return {ok:true};}throw Error('Unexpected endpoint '+url);};exports.routeApi={getById:async()=>({route:{name:'Hosur',color:'#059669',stops:[{name:'A',lat:15.36,lng:75.12},{name:'B',lat:15.37,lng:75.13},{name:'C',lat:15.38,lng:75.14}]}})};exports.tripApi={update:async()=>{window.__mapTest.active=false;},create:async()=>{window.__mapTest.active=true;}};`);
 put('lib/auth-context.js',`exports.useAuth=()=>({currentUser:{uid:'synthetic',displayName:'Synthetic Driver'}});`);
 put('next-navigation.js',`exports.useRouter=()=>({push(){}});`);
 put('next-link.js',`exports.__esModule=true;const R=require('react');exports.default=({href,children})=>R.createElement('a',{href},children);`);
 put('next-dynamic.js',`exports.__esModule=true;const React=require('react');exports.default=(load,opts)=>{const Component=React.lazy(load);return props=>React.createElement(React.Suspense,{fallback:React.createElement(opts.loading)},React.createElement(Component,props))};`);
 put('components/driver/useDriverData.js',`const React=require('react');exports.usePortalPoll=()=>{const [n,set]=React.useState(0);React.useEffect(()=>{const timer=setInterval(()=>set(x=>x+1),100);return()=>clearInterval(timer)},[]);return {data:{bus:{id:'bus',number:'Synthetic Bus'},route:{id:'route',name:'Hosur',stops:[{id:'a',name:'A'}]},trip:window.__mapTest.active?{id:'trip',startTime:window.__mapTest.start}:null,attendance:[]},error:null,loading:false,refresh(){}}};`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./app/driver/trip/page').default;createRoot(document.getElementById('root')).render(React.createElement(Page));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/navigation':join(dir,'next-navigation.js'),'next/link':join(dir,'next-link.js'),'next/dynamic':join(dir,'next-dynamic.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify('SYNTHETIC-UNIT-TEST-KEY'),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('false')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
const sdk=`(()=>{class MapHandle{constructor(el,opt){window.__mapTest.maps++;el.style.background='#ddd';el.setAttribute('data-loaded-map','yes');}panTo(){}fitBounds(){}setZoom(){}}class Marker{constructor(opts){Object.assign(this,opts);window.__mapTest.markers++;window.__mapTest.placed.push(this);}append(node){this.node=node;}}class Polyline{constructor(opts){window.__mapTest.path=opts.path;window.__mapTest.strokeWeight=opts.strokeWeight;}setPath(path){window.__mapTest.path=path;}setMap(){}setOptions(){}}window.google={maps:{Map:MapHandle,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{extend(){}},event:{clearInstanceListeners(){}},importLibrary:async name=>({Route:{computeRoutes:async req=>{window.__mapTest.requests.push(req);if(window.__mapTest.failRoad)throw Error('429 quota exhausted');return {routes:[{path:[req.origin,{lat:15.354,lng:75.09},req.intermediates[0].location,{lat:15.365,lng:75.125},req.intermediates[1].location,req.intermediates[2].location,req.destination],legs:[{},{},{}]}]};}}})}};window.__campbusGoogleReady();})();`;

test('actual Driver trip shows only a fresh local device fix before matched remote acceptance, recovers timeout with coarse sensor request and hides diagnostics',{timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-driver-preview-'));let browser;
 try{
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage();
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js')return route.fulfill({status:200,contentType:'application/javascript',body:sdk});if(url.hostname==='localhost')return route.fulfill({status:200,contentType:'text/html',body:'<div id="root"></div>'});return route.abort();});
  await page.goto('http://localhost:43210/');await page.addStyleTag({content:css});
  await page.evaluate(()=>{window.__mapTest={maps:0,markers:0,path:[],requests:[],placed:[],active:true,start:Date.now()-60000,uploads:[],reject:true,options:[]};let watch,request,requestError;Object.defineProperty(navigator.geolocation,'watchPosition',{value:(ok,error,options)=>{watch=ok;window.__mapTest.options.push(options);return 42;}});Object.defineProperty(navigator.geolocation,'clearWatch',{value:()=>{watch=null;}});Object.defineProperty(navigator.geolocation,'getCurrentPosition',{value:(ok,error,options)=>{request=ok;requestError=error;window.__mapTest.options.push(options);}});window.timeout=()=>requestError({code:3});window.fix=(age=0)=>{const timestamp=Date.now()-age;const fix={timestamp,coords:{latitude:15.362,longitude:75.122,accuracy:34}};watch?.(fix);request?.(fix);return timestamp;};});
  await page.addScriptTag({content:js});
  await page.getByRole('button',{name:'Show Google Maps',exact:true}).click();
  await page.waitForFunction(()=>window.__mapTest.requests.length===1);
  await page.getByRole('button',{name:'Share location',exact:true}).click();
  await page.waitForFunction(()=>window.__mapTest.options.length>=2);
  assert.equal(await page.getByLabel('GPS diagnostic').isVisible(),false);
  await page.getByText('Location troubleshooting',{exact:true}).click();
  assert.equal(await page.getByLabel('GPS diagnostic').isVisible(),true);
  await page.evaluate(()=>window.timeout());
  await page.waitForFunction(()=>window.__mapTest.options.some(o=>o.enableHighAccuracy===false));
  // Fresh local fix should render long before server upload acceptance.
  const capture=await page.evaluate(()=>window.fix());
  await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  assert.equal(await page.evaluate(()=>window.__mapTest.placed.some(m=>m.map&&m.title.startsWith('Bus '))),false);
  await page.waitForFunction(()=>window.__mapTest.uploads.length===1);
  assert.equal(await page.evaluate(()=>window.__mapTest.uploads[0].capturedAt),capture);
  assert.equal(await page.evaluate(()=>window.__mapTest.uploads[0].accuracy),34);
  await page.getByText(/HTTP 422 · reading predates trip start/).waitFor();
  assert.equal(await page.evaluate(()=>window.__mapTest.placed.some(m=>m.map&&m.title.startsWith('Bus '))),false);
  await page.evaluate(()=>{window.__mapTest.reject=false;});
  // Rejected fix cannot be replaced by an older capture; verify a genuinely stale local fix clears on stop.
  await page.getByRole('button',{name:'Stop location sharing'}).click();
  await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  await page.getByRole('button',{name:'Share location',exact:true}).click();
  await page.waitForFunction(()=>window.__mapTest.options.length>=5);
  await page.evaluate(()=>window.fix(17500));
  await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  const fresh=await page.evaluate(()=>window.fix());await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  await page.waitForFunction(fresh=>window.__mapTest.uploads.some(x=>x.capturedAt===fresh),fresh);
  await page.evaluate(fresh=>{window.__mapTest.remote={lat:15.362,lng:75.122,accuracy:34,capturedAt:fresh,validForMs:20000};},fresh);
  await page.waitForFunction(()=>window.__mapTest.placed.some(m=>m.map&&m.title==='Bus Synthetic Bus')&&!window.__mapTest.placed.some(m=>m.map&&m.title.includes('Your device location')));
  assert.equal(await page.evaluate(()=>window.__mapTest.requests.length),1);
  await page.evaluate(()=>{window.__mapTest.stale=true;window.__mapTest.remote=null;});
  // A previously confirmed capture must not reappear as local when the remote feed expires.
  await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&(m.title.includes('Your device location')||m.title.startsWith('Bus '))));
  await page.getByRole('button',{name:'End Trip',exact:true}).click();
  await page.waitForFunction(()=>!window.__mapTest.placed.some(m=>m.map&&(m.title.includes('Your device location')||m.title.startsWith('Bus '))));
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
