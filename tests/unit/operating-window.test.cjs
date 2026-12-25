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
 put('components/admin/operations.js',`exports.adminNav=[];exports.useOperations=()=>({data:{routes:[{id:'hosur',name:'Hosur',busId:'bus',stops:[{name:'Akshay Park',lat:15.36,lng:75.12,order:0},{name:'Hubli Central Bus Stand',lat:15.37,lng:75.13,order:1},{name:'Hosur',lat:15.38,lng:75.14,order:2}]}],buses:[{id:'bus',number:'Synthetic Bus',routeId:'hosur'}],schedules:[],limit:100},error:'',loading:false,refresh:()=>{}});exports.perform=async body=>{window.__routeTest.writes.push(body);return {id:'synthetic-route'};};exports.busLabel=()=> 'Synthetic Bus';exports.routeLabel=()=> 'Hosur';`);
 put('next-link.js',`exports.__esModule=true;exports.default=({children,...props})=>require('react').createElement('a',props,children);`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const Page=require('./components/admin/AdminOperationsPage').default;createRoot(document.getElementById('root')).render(React.createElement(Page,{mode:'schedules'}));`);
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
 window.google={maps:{Map:GoogleMap,marker:{AdvancedMarkerElement:Marker},Polyline,LatLngBounds:class{},event:{clearInstanceListeners(){}},importLibrary:async(name)=>name==='routes'?{Route:{computeRoutes:async request=>{t.roadRequests.push(request);if(t.fail)throw Error('429 quota exhausted');return {routes:[{path:[request.origin,{lat:15.36,lng:75.085},request.destination],legs:[{}],durationMillis:1800001}]};}}}:{Place}}};
 window.__campbusGoogleReady();
})();`;

test('Admin schedule uses Google driving duration automatically; no manual end, rollover and no save on failure',{timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-schedule-test-'));let browser;
 try{
  const bundle=await bundleHarness(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const fail of [false,true]){
   const page=await browser.newPage();await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname==='maps.googleapis.com'&&url.pathname==='/maps/api/js')return route.fulfill({status:200,contentType:'application/javascript',body:sdk});return route.abort();});
   await page.setContent('<div id="root"></div>');await page.evaluate(fail=>window.__routeTest={roadRequests:[],writes:[],fail},fail);await page.addScriptTag({content:bundle});
   const save=page.getByRole('button',{name:'Save operating window'});
   await page.getByRole('combobox',{name:'Route'}).selectOption('hosur');
   await page.getByRole('combobox',{name:'Weekday'}).selectOption('Sunday');
   await page.getByLabel('Window start').fill('23:45');
   assert.equal(await page.getByLabel('Window end',{exact:true}).count(),0);
   assert.equal(await page.locator('input[type=time]').count(),1);
   if(fail){await page.getByText(/Driving estimate unavailable/).waitFor();assert.equal(await save.isDisabled(),true);assert.equal(await page.evaluate(()=>window.__routeTest.writes.length),0);await page.close();continue;}
   await page.getByText('31 min estimated driving time').waitFor();await page.getByText('00:16 (+1 day)',{exact:true}).waitFor();
   assert.equal(await save.isDisabled(),false);await page.getByLabel('Window start').fill('07:30');await page.getByText('08:01',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.__routeTest.roadRequests.length),1);assert.deepEqual(await page.evaluate(()=>window.__routeTest.roadRequests[0].destination),{lat:15.35154,lng:75.08188});assert.equal(await page.evaluate(()=>window.__routeTest.roadRequests[0].intermediates.length),3);assert.equal(await page.evaluate(()=>window.__routeTest.writes.length),0);
   await save.click();await page.getByText('Saved to CampBus.').waitFor();
   const [body]=await page.evaluate(()=>window.__routeTest.writes);
   assert.equal(body.durationMinutes,31);assert.equal(body.startTime,'07:30');assert.equal(body.day,'Sunday');assert.equal('endTime' in body,false);assert.equal(body.routeKey,JSON.stringify([{lat:15.35154,lng:75.08188},{lat:15.36,lng:75.12},{lat:15.37,lng:75.13},{lat:15.38,lng:75.14},{lat:15.35154,lng:75.08188}]));
   await page.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
