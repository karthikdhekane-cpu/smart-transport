const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,mkdirSync,writeFileSync,mkdtempSync,rmSync,existsSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const ts=require('typescript');
const {chromium}=require('@playwright/test');
const {webpack}=require('next/dist/compiled/webpack/webpack');
const postcss=require('postcss'),tailwind=require('tailwindcss');
const root=join(__dirname,'../..');
async function bundle(dir){
 const put=(path,code)=>{const file=join(dir,path);mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,code);};
 for(const file of [
  'components/layout/DashboardLayout.tsx','components/admin/AdminSidebarNavigation.tsx','components/admin/navigation.ts',
  'components/admin/operations.ts','components/admin/AdminOperationsPage.tsx','components/admin/TransportProfileForm.tsx','components/admin/StudentRecordEditor.tsx','components/journey/LiveAssignments.tsx',
  'lib/operation-id.ts','lib/campus-route.ts','lib/schedule-window.ts','features/gps-tracking/components/live/googleMaps.ts','app/admin/students/page.tsx','app/admin/bus-assignment/page.tsx','app/admin/driver-assignment/page.tsx'
 ])put(file.replace(/\.tsx?$/,'.js'),ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
 const nullComponent="exports.__esModule=true;exports.default=()=>null";
 put('components/ui/DashboardBg.js',nullComponent);
 put('components/admin/RouteStopMapPicker.js',nullComponent);
 put('features/notifications/live/useLiveNotifications.js',"exports.useLiveNotifications=()=>({items:[],loading:false,false:false,unreadCount:0,mark(){},markAll(){}})");
 put('lib/auth-context.js',"exports.useAuth=()=>({currentUser:{uid:'synthetic-admin'},role:'admin',displayName:'Synthetic Admin',roleLoaded:true})");
 put('lib/firebase.js','exports.auth={};');
 put('firebase-auth.js','exports.signOut=async()=>{};');
 put('lib/portal-session.js','exports.beginPortalSignOut=()=>{};exports.clearPortalSession=async()=>{};exports.readPortalSession=async()=>({status:401});exports.finishPortalSignOut=()=>{};');
 put('lib/api-client.js',`
 const data=()=>({limit:100,counts:{drivers:1},buses:[],routes:[],drivers:[{id:'driver-record',userId:'driver-id',name:'Synthetic Driver',licenseNumber:'OLD-123'}],students:[{id:'student-record',userId:'student-id',name:'Synthetic Student',rollNo:'111'}],parents:[],
 profiles:[{id:'student-id',name:'Synthetic Student',role:'student'},{id:'driver-id',name:'Synthetic Driver',role:'driver'},{id:'parent-id',name:'Synthetic Parent',role:'parent'}]});
 exports.apiRequest=async(path,options={})=>{if(options.method==='POST'){window.__navWrites.push(options.body);return {id:'synthetic'};}return data();};
 exports.busApi={getAll:async()=>({buses:[]}),create:async body=>{window.__navWrites.push(body);return {id:'synthetic'};}};
 exports.driverApi={getAll:async()=>({drivers:[]})}; exports.routeApi={getAll:async()=>({routes:[]})};
 exports.studentApi={getAll:async()=>({students:data().students})};exports.assignmentApi={};
 `);
 put('next-navigation.js',`const React=require('react');exports.usePathname=()=>React.useSyncExternalStore(cb=>{window.addEventListener('nav-change',cb);return()=>window.removeEventListener('nav-change',cb)},()=>window.__navPath);exports.useRouter=()=>({push:window.__navGo});`);
 put('next-link.js',`exports.__esModule=true;const React=require('react');exports.default=({children,prefetch,onClick,href,...props})=>React.createElement('a',{...props,href,onClick:e=>{e.preventDefault();onClick?.(e);window.__navGo(href);}},children);`);
 put('entry.js',`
 const React=require('react');const {createRoot}=require('react-dom/client');
 const Layout=require('./components/layout/DashboardLayout').default;
 const Ops=require('./components/admin/AdminOperationsPage').default;
 const Students=require('./app/admin/students/page').default;
 const Bus=require('./app/admin/bus-assignment/page').default;
 const Driver=require('./app/admin/driver-assignment/page').default;
 const {usePathname}=require('./next-navigation');
 window.__navGo=href=>{window.__navPath=href;window.dispatchEvent(new Event('nav-change'));};
 function App(){const path=usePathname();
 if(path==='/admin/students')return React.createElement(Students,{key:path});
 if(path==='/admin/drivers')return React.createElement(Ops,{key:path,mode:'drivers'});
 if(path==='/admin/bus-assignment')return React.createElement(Bus,{key:path});
 if(path==='/admin/driver-assignment')return React.createElement(Driver,{key:path});
 if(path.startsWith('/admin/records'))return React.createElement(Ops,{key:path,mode:'records',recordSection:path.split('/')[3]||'overview'});
 return React.createElement(Layout,{key:path,role:'admin',navItems:[{href:'/admin/obsolete',icon:'x',label:'Old duplicated nav'}]},React.createElement('h1',{},path));
 }
 createRoot(document.getElementById('root')).render(React.createElement(App));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir,'next/link':join(dir,'next-link.js'),'next/navigation':join(dir,'next-navigation.js'),'firebase/auth':join(dir,'firebase-auth.js')},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY':JSON.stringify(''),'process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE':JSON.stringify('true')})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
const compiled=ts.transpileModule(readFileSync(join(root,'components/admin/navigation.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const navExports={};new Function('exports',compiled)(navExports);
const navItems=navExports.adminNavigation;
test('one canonical Admin menu contains every actual page and each focused transport record path exactly once',()=>{
 const all=navItems.flatMap(i=>[i.href,...(i.children||[]).map(c=>c.href)]);
 assert.equal(new Set(all).size,all.length);
 const routes=readdirSync(join(root,'app/admin'),{withFileTypes:true}).filter(d=>d.isDirectory()&&existsSync(join(root,'app/admin',d.name,'page.tsx'))).map(d=>'/admin/'+d.name);
 assert.deepEqual(all.sort(),['/admin',...routes,...['bus','parent'].map(s=>'/admin/records/'+s)].sort());
 assert.equal(navItems.filter(i=>i.label==='Transport Setup').length,1);
});
test('real dashboard layout desktop: hover flyouts, direct main links, stable row positions, keyboard focus and Escape', {timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-nav-test-'));let browser;
 try{
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await mount(page,js,css);
  const nav=page.getByRole('navigation',{name:'admin navigation'});
  assert.equal(await nav.getByRole('link').count(),navItems.length);
  assert.equal(await nav.getByText('Old duplicated nav').count(),0);
  const rows=()=>nav.getByRole('link').evaluateAll(es=>es.map(el=>el.getBoundingClientRect().top));
  const initial=await rows();
  const trips=nav.getByRole('link',{name:'Trips',exact:true});
  await trips.hover();
  const menu=page.getByRole('region',{name:'Trips options'});
  await menu.waitFor();
  assert.deepEqual(await rows(),initial,'no lower rows expand or move');
  const sidebarBox=await nav.boundingBox(),menuBox=await menu.boundingBox();
  assert.ok(menuBox.x>sidebarBox.x+sidebarBox.width-40 && menuBox.x+menuBox.width<1280,'flyout is adjacent and in viewport');
  const schedules=menu.getByRole('link',{name:'Weekly Operating Windows',exact:true});
  await schedules.hover();await page.waitForTimeout(250);assert.equal(await menu.isVisible(),true,'pointer may move into flyout');
  await schedules.click();await page.getByRole('heading',{name:'/admin/route-scheduling',exact:true}).waitFor();
  assert.equal(await menu.count(),0);
  await nav.getByRole('link',{name:'Trips',exact:true}).click();
  await page.getByRole('heading',{name:'/admin/trips',exact:true}).waitFor();
  const primary=nav.getByRole('link',{name:'Fleet Monitor',exact:true});
  await primary.focus();await primary.press('ArrowRight');
  const fleetMenu=page.getByRole('region',{name:'Fleet Monitor options'});
  await fleetMenu.waitFor();
  // The visible flyout mounts before its keyboard-focus effect runs.
  await page.waitForFunction(()=>document.activeElement?.getAttribute('href')==='/admin/occupancy');
  assert.equal(await fleetMenu.getByRole('link',{name:'Live Occupancy'}).evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Escape');await fleetMenu.waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Show Fleet Monitor options');
  assert.equal(await nav.getByRole('button',{name:'Show Fleet Monitor options'}).evaluate(el=>document.activeElement===el),true);
  await nav.getByRole('link',{name:'Students',exact:true}).click();
  await page.getByRole('heading',{name:/Student Management/}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Open Transport Setup'}).count(),0);
  assert.equal(await nav.getByRole('link').count(),navItems.length,'same stable primary menu on Students');
  await page.getByRole('button',{name:'+ Add Student',exact:true}).click();
  await page.getByRole('heading',{name:'Add Student Record',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__navPath),'/admin/students');
  await page.getByLabel('Roll number').waitFor();
  assert.equal(await page.getByLabel('Driver license number').count(),0);
  assert.equal(await page.getByLabel('Bus number / registration').count(),0);
  await page.getByLabel('Existing user profile').selectOption('student-id');
  assert.equal(await page.getByLabel('Roll number').inputValue(),'111');
  await page.getByLabel('Roll number').fill('112');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__navWrites.length),0,'cancel does not save');
  await page.getByRole('button',{name:'+ Add Student',exact:true}).click();
  await page.getByLabel('Existing user profile').selectOption('student-id');
  await page.getByRole('button',{name:'Save transport record'}).click();
  await page.getByText('Student record saved to CampBus.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__navWrites),[{action:'link_student',userId:'student-id',rollNo:'111'}]);
  await page.getByRole('button',{name:'Edit record',exact:true}).click();
  await page.getByRole('heading',{name:'Edit Student Record',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Existing user profile').inputValue(),'student-id');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await nav.getByRole('link',{name:'Drivers',exact:true}).click();
  await page.getByRole('heading',{name:/Driver Management/}).waitFor();
  await page.getByRole('button',{name:'+ Add Driver',exact:true}).click();
  await page.getByRole('heading',{name:'Add Driver Record',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__navPath),'/admin/drivers');
  await page.getByLabel('Existing user profile').selectOption('driver-id');
  assert.equal(await page.getByLabel('Driver license number').inputValue(),'OLD-123');
  assert.equal(await page.getByLabel('Roll number').count(),0);
  await page.getByLabel('Driver license number').fill('NEW-456');
  await page.getByRole('button',{name:'Save transport record'}).click();
  await page.getByText('Saved to CampBus.',{exact:true}).waitFor();
  assert.deepEqual((await page.evaluate(()=>window.__navWrites)).at(-1),{action:'link_driver',userId:'driver-id',licenseNumber:'NEW-456'});
  await page.getByRole('button',{name:'Edit record',exact:true}).click();
  await page.getByRole('heading',{name:'Edit Driver Record',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Existing user profile').inputValue(),'driver-id');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await page.getByRole('link',{name:'Manage assignment'}).count(),0);
  await nav.getByRole('link',{name:'Transport Setup',exact:true}).hover();
  const setup=page.getByRole('region',{name:'Transport Setup options'});
  await setup.waitFor();
  assert.equal(await setup.getByRole('link').count(),2,'only register bus and link parent remain');
  for(const [name,field] of [['Register Bus','Bus number / registration'],['Link Parent Record','Linked students']]){
   await nav.getByRole('link',{name:'Transport Setup',exact:true}).hover();
   await page.getByRole('region',{name:'Transport Setup options'}).getByRole('link',{name,exact:true}).click();
   if(name==='Link Parent Record')await page.getByRole('group',{name:field}).waitFor();else await page.getByLabel(field).waitFor();
  }
  await nav.getByRole('link',{name:'Transport Setup',exact:true}).click();
  await page.getByRole('heading',{name:/Transport Setup/}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Register bus',exact:true}).count(),0,'overview no longer duplicates form');
  assert.equal(await page.getByRole('button',{name:'Save transport record'}).count(),0);
  assert.equal(await page.evaluate(()=>window.__navWrites.length),2,'only explicit student/driver saves write');
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
test('real layout phone touch: submenu is an overlay, Back works, selection closes drawer', {timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-nav-touch-'));let browser;
 try{
  const {js,css}=await bundle(dir);
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage();await mount(page,js,css);
  await page.getByRole('button',{name:'Open navigation'}).tap();
  const menu=page.getByRole('navigation',{name:'admin navigation'});
  const button=menu.getByRole('button',{name:'Show Trips options'});
  await button.tap();
  const panel=page.getByRole('region',{name:'Trips options'});
  await panel.waitFor();
  await page.waitForTimeout(200);const box=await panel.boundingBox();assert.equal(box.x,0);assert.ok(box.width<=390&&box.height<=844);
  await panel.getByRole('button',{name:'Back to main navigation'}).tap();
  await panel.waitFor({state:'hidden'});
  await button.tap();await panel.getByRole('link',{name:'Weekly Operating Windows'}).tap();
  await page.getByRole('heading',{name:'/admin/route-scheduling',exact:true}).waitFor();
  assert.equal(await panel.count(),0);
  await page.waitForTimeout(400);
  assert.ok((await menu.boundingBox()).x<0,'drawer closes and restores content');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.equal(await page.evaluate(()=>window.__navWrites.length),0);
  await page.getByRole('button',{name:'Open navigation'}).tap();
  await menu.getByRole('link',{name:'Students',exact:true}).tap();
  await page.getByRole('button',{name:'+ Add Student',exact:true}).tap();
  await page.getByLabel('Roll number').waitFor();
  assert.equal(await page.evaluate(()=>window.__navPath),'/admin/students');
  await page.getByRole('button',{name:'Cancel',exact:true}).tap();
  await page.getByRole('button',{name:'Open navigation'}).tap();
  await menu.getByRole('link',{name:'Drivers',exact:true}).tap();
  await page.getByRole('button',{name:'+ Add Driver',exact:true}).tap();
  await page.getByLabel('Driver license number').waitFor();
  assert.equal(await page.evaluate(()=>window.__navPath),'/admin/drivers');
  await page.getByRole('button',{name:'Cancel',exact:true}).tap();
  assert.equal(await page.evaluate(()=>window.__navWrites.length),0,'mobile cancel produces no writes');
  await context.close();
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
async function mount(page,js,css){
 await page.route('**/*',route=>route.abort());
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>');
 await page.addStyleTag({content:css});
 await page.evaluate(()=>{window.__navWrites=[];window.__navPath='/admin';});
 await page.addScriptTag({content:js});
 await page.getByRole('heading',{name:'/admin',exact:true}).waitFor();
}
