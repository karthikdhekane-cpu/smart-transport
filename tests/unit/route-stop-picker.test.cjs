const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,mkdirSync,writeFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const ts=require('typescript');
const {chromium}=require('@playwright/test');
const {webpack}=require('next/dist/compiled/webpack/webpack');
const root=join(__dirname,'../..');
async function bundleHarness(dir){
 for(const path of ['components/admin/AdminOperationsPage.tsx','components/admin/RouteStopMapPicker.tsx','features/gps-tracking/components/live/googleMaps.ts','lib/campus-route.ts','lib/operation-id.ts','lib/schedule-window.ts']){
  const file=join(dir,path.replace(/\.tsx?$/,'.js'));mkdirSync(join(file,'..'),{recursive:true});
  const code=ts.transpileModule(readFileSync(join(root,path),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  writeFileSync(file,code);
 }
 const put=(path,code)=>{const file=join(dir,path);mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,code);};
 put('components/layout/DashboardLayout.js',`exports.__esModule=true;exports.default=({children})=>children;`);
 put('lib/auth-context.js',`exports.useAuth=()=>({currentUser:{uid:'synthetic-admin'}});`);
 put('lib/api-client.js',`exports.busApi={};`);
 put('components/admin/TransportProfileForm.js',`exports.__esModule=true;exports.default=()=>null;`);
 put('components/admin/operations.js',`exports.adminNav=[];exports.useOperations=()=>({data:{routes:[],buses:[],limit:100},error:'',loading:false,refresh:()=>{}});exports.perform=async body=>{window.__routeTest.writes.push(body);return {id:'synthetic-route'};};exports.busLabel=()=>'';`);
 put('next-link.js',`exports.__esModule=true;exports.default=({children,...props})=>require('react').createElement('a',props,children);`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./components/admin/AdminOperationsPage').default;createRoot(document.getElementById('root')).render(React.createElement(Page,{mode:'routes'}));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/link':join(dir,'next-link.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify('SYNTHETIC-UNIT-TEST-KEY'),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('false')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 return readFileSync(join(output,'bundle.js'),'utf8');
}
const sdk=`(()=>{
 const t=window.__routeTest;
 class GoogleMap{
  constructor(element,options){t.maps++;t.center=options.center;this.element=element;this.handlers={};element.style.height='300px';element.addEventListener('click',()=>{const p=t.nextPoint;this.handlers.click?.({latLng:{lat:()=>p.lat,lng:()=>p.lng},placeId:p.placeId,stop(){}});});}
  addListener(name,handler){this.handlers[name]=handler;return {remove:()=>delete this.handlers[name]};}
  panTo(point){t.center=point;}fitBounds(){}setZoom(){}
 }
 class Marker{constructor(options){Object.assign(this,options);t.markers.push(this);}append(node){this.node=node;}}
 class Polyline{constructor(options){Object.assign(this,options);t.line=this;}setPath(path){this.path=path;}setMap(map){this.map=map;}setOptions(options){Object.assign(this,options);}}
 class Place{constructor({id}){this.id=id;}static async searchByText(request){t.searches.push(request);if(request.textQuery.includes('Quota'))throw Error('429 quota exhausted');if(request.textQuery.includes('Unknown'))return {places:[]};const park={id:'akshay',displayName:'Synthetic Akshay Park',formattedAddress:'Synthetic Hubballi address',location:{lat:()=>15.366789,lng:()=>75.096543}};return {places:request.textQuery.includes('Multiple')?[park,{id:'outside',displayName:'Outside Hubballi',formattedAddress:'Synthetic other city',location:{lat:()=>12,lng:()=>77}}]:[park]};}async fetchFields(){t.lookups.push(this.id);if(this.id==='missing')throw Error('not supported');if(this.id==='late')await new Promise(r=>setTimeout(r,650));this.displayName='Synthetic POI '+this.id;this.formattedAddress='Synthetic address '+this.id;}}
 window.google={maps:{Map:GoogleMap,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{},event:{clearInstanceListeners(){}},importLibrary:async(name)=>name==='routes'?{Route:{computeRoutes:async request=>{t.roadRequests.push(request);return {routes:[{path:[request.origin,...request.intermediates.map(i=>i.location),request.destination],legs:[{}]}]};}}}:{Place}}};
 window.__campbusGoogleReady();
})();`;
test('actual Admin route editor selects map points, updates draft fields and color, confirms place name, and writes only on explicit Save', {timeout:60000}, async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-picker-test-'));let browser;
 try{
  const bundle=await bundleHarness(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage();
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js')return route.fulfill({status:200,contentType:'application/javascript',body:sdk});
   return route.abort();
  });
  await page.setContent('<style>[aria-label="Google Maps stop selection"]{height:300px;width:600px;} input{margin:4px}</style><div id="root"></div>');
  await page.evaluate(()=>{window.__routeTest={maps:0,lookups:[],searches:[],writes:[],markers:[],center:null,nextPoint:null,line:null,roadRequests:[]};});
  await page.addScriptTag({content:bundle});
  const observed=()=>page.evaluate(()=>({
   maps:window.__routeTest.maps,lookups:window.__routeTest.lookups.slice(),searches:window.__routeTest.searches.slice(),writes:window.__routeTest.writes.slice(),center:window.__routeTest.center,line:window.__routeTest.line?.strokeColor,roadRequests:window.__routeTest.roadRequests.slice(),roadPath:window.__routeTest.line?.path,
   colors:window.__routeTest.markers.filter(m=>m.map&&!m.node?.hasAttribute('data-testid')&&!m.title?.startsWith('KLEIT')).map(m=>m.node?.style.backgroundColor),
   pins:window.__routeTest.markers.filter(m=>m.map&&m.node?.getAttribute('data-testid')==='route-stop-red-pin').map(m=>({point:m.position,fill:m.node.firstElementChild.getAttribute('fill')}))
  }));
  await page.getByLabel('Route name').fill('Synthetic map route');
  await page.getByRole('button',{name:'Add stop',exact:true}).click();
  assert.equal((await observed()).maps,0);
  assert.equal(await page.getByLabel('Latitude',{exact:true}).count(),0);
  assert.equal(await page.getByLabel('Longitude',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Save route',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Pick stop 1 on map'}).click();
  await page.getByRole('heading',{name:'Choose map point for Stop 1'}).waitFor();
  await page.waitForFunction(()=>window.__routeTest.maps===1);
  assert.deepEqual((await observed()).center,{lat:15.35154,lng:75.08188});
  const map=page.getByLabel('Google Maps stop selection');
  async function clickPoint(point){
   await page.evaluate(p=>{window.__routeTest.nextPoint=p;},point);
   await map.click({position:{x:75,y:75}});
  }
  await clickPoint({lat:15.3523456,lng:75.0812347,placeId:'one'});
  await page.getByText('Synthetic address one',{exact:true}).waitFor();
  assert.deepEqual((await observed()).pins,[{point:{lat:15.3523456,lng:75.0812347},fill:'#dc2626'}]);
  assert.equal(await page.getByLabel('Stop 1',{exact:true}).inputValue(),'','preview must not commit to form');
  assert.equal(await page.getByLabel('Stop 1 location status').textContent(),'Select a location');
  assert.equal(await page.getByLabel('Pickup location name').inputValue(),'Synthetic POI one');
  await clickPoint({lat:15.3523456,lng:75.0812347,placeId:'one'});
  await page.getByText('Synthetic address one',{exact:true}).waitFor();
  assert.equal((await observed()).lookups.filter(x=>x==='one').length,1);
  await page.getByRole('button',{name:'Use This Location',exact:true}).click();
  await page.getByRole('region',{name:'Route stop map picker'}).waitFor({state:'hidden'});
  assert.equal(await page.getByLabel('Stop 1',{exact:true}).inputValue(),'Synthetic POI one');
  assert.equal(await page.getByLabel('Stop 1 location status').textContent(),'Location selected');
  assert.equal(await page.getByLabel('Scheduled time',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Add stop',exact:true}).click();
  await page.getByRole('button',{name:'Pick stop 2 on map'}).click();
  await page.getByRole('heading',{name:'Choose map point for Stop 2'}).waitFor();
  await page.waitForFunction(()=>window.__routeTest.maps===2);
  const query=page.getByLabel('Search location',{exact:true});
  await query.fill('Akshay Park, Hubballi');await page.waitForTimeout(300);
  assert.equal((await observed()).searches.length,0,'typing does not send search');
  await query.press('Enter');
  await page.getByText('Synthetic Hubballi address',{exact:true}).waitFor();
  assert.deepEqual((await observed()).center,{lat:15.366789,lng:75.096543});
  assert.deepEqual((await observed()).pins,[{point:{lat:15.366789,lng:75.096543},fill:'#dc2626'}]);
  assert.equal(await page.getByLabel('Pickup location name').inputValue(),'Synthetic Akshay Park');
  assert.equal(await page.getByLabel('Stop 2',{exact:true}).inputValue(),'','single result previews, not saved until confirmation');
  assert.equal(await page.getByRole('button',{name:'Save route',exact:true}).isDisabled(),true);
  const request=(await observed()).searches[0];
  assert.deepEqual(request.fields,['id','displayName','formattedAddress','location']);
  assert.equal(request.textQuery,'Akshay Park, Hubballi');
  assert.deepEqual(request.locationBias,{center:{lat:15.35154,lng:75.08188},radius:20000});
  await query.press('Enter');
  await page.getByText('Synthetic Hubballi address',{exact:true}).waitFor();
  assert.equal((await observed()).searches.length,1);
  await query.fill('Multiple Bengaluru');await query.press('Enter');
  await page.getByRole('list',{name:'Map search results'}).waitFor();
  assert.equal((await observed()).searches[1].textQuery,'Multiple Bengaluru','explicit other city is not rewritten');
  assert.equal(await page.getByRole('button',{name:/Synthetic Akshay Park/}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:/Outside Hubballi/}).click();
  assert.deepEqual((await observed()).pins,[{point:{lat:12,lng:77},fill:'#dc2626'}]);
  assert.deepEqual((await observed()).center,{lat:12,lng:77});
  assert.equal(await page.getByLabel('Stop 2',{exact:true}).inputValue(),'','alternate result also only previews');
  await query.fill('Unknown');await query.press('Enter');
  await page.getByText(/No matching mapped places/).waitFor();
  await query.fill('Quota');await query.press('Enter');
  await page.getByText(/Place search unavailable. You can still pick/).waitFor();
  await query.fill('Try again');await query.press('Enter');
  await page.getByText(/Place search unavailable or session limit/).waitFor();
  assert.equal((await observed()).searches.length,4);
  await clickPoint({lat:15.36,lng:75.09,placeId:'late'});
  await clickPoint({lat:15.365,lng:75.095});
  await page.waitForTimeout(800);
  assert.deepEqual((await observed()).pins,[{point:{lat:15.365,lng:75.095},fill:'#dc2626'}]);
  assert.equal(await page.getByText('Synthetic address late',{exact:true}).count(),0,'late lookup cannot overwrite new pin');
  await page.getByLabel('Pickup location name').fill('Synthetic manual pickup');
  await page.getByRole('button',{name:'Use This Location',exact:true}).click();
  await page.getByRole('region',{name:'Route stop map picker'}).waitFor({state:'hidden'});
  assert.equal(await page.getByLabel('Stop 2',{exact:true}).inputValue(),'Synthetic manual pickup');
  assert.equal(await page.getByLabel('Scheduled time',{exact:true}).count(),0);
  await page.getByLabel('Map color',{exact:true}).fill('#d97706');
  assert.equal(await page.getByLabel('Map color',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(217, 119, 6)');
  assert.equal(await page.getByLabel('Map color',{exact:true}).count(),1);
  assert.equal(await page.getByLabel('Route color preview').count(),0);
  assert.equal(await page.getByText('#D97706',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Pick stop 2 on map'}).click();
  await page.waitForFunction(()=>window.__routeTest.line?.strokeColor==='#d97706');
  assert.equal((await observed()).roadRequests.length,0);
  await page.getByRole('button',{name:'Preview driving route'}).click();
  await page.getByText('Driving route · KLEIT → stops → KLEIT',{exact:true}).waitFor();
  assert.equal((await observed()).roadRequests.length,1);
  assert.equal((await observed()).roadPath.length,4);assert.deepEqual((await observed()).roadRequests[0].origin,{lat:15.35154,lng:75.08188});assert.deepEqual((await observed()).roadRequests[0].destination,{lat:15.35154,lng:75.08188});
  assert.ok((await observed()).colors.every(c=>c==='rgb(217, 119, 6)'),'route markers colored separately');
  assert.deepEqual((await observed()).pins,[{point:{lat:15.365,lng:75.095},fill:'#dc2626'}]);
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal((await observed()).writes.length,0);
  await page.getByRole('button',{name:'Save route',exact:true}).click();
  await page.getByText('Saved to CampBus.',{exact:true}).waitFor();
  const writes=(await observed()).writes;
  assert.equal(writes.length,1);assert.equal(writes[0].name,'Synthetic map route');
  assert.equal(writes[0].color,'#d97706');
  assert.deepEqual(writes[0].stops.map(({id,...stop})=>stop),[
   {name:'Synthetic POI one',lat:15.352346,lng:75.081235,scheduledTime:null,order:0},
   {name:'Synthetic manual pickup',lat:15.365,lng:75.095,scheduledTime:null,order:1},
  ]);
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
