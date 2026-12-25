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
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
async function bundle(dir){
 const put=(path,code)=>{const file=join(dir,path);mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,code);};
 for(const file of ['app/admin/alerts/page.tsx','app/admin/broadcast/page.tsx','components/admin/PortalChat.tsx','lib/safety-incidents.ts'])put(file.replace(/\.tsx?$/,'.js'),compile(readFileSync(join(root,file),'utf8')));
 put('components/layout/DashboardLayout.js',`exports.__esModule=true;exports.default=({children})=>require('react').createElement('main',{className:'dashboard-shell'},children);`);
 put('lib/auth-context.js',"exports.useAuth=()=>({currentUser:{uid:'synthetic-admin'}});");
 put('components/admin/operations.js',`exports.adminNav=[];exports.dateLabel=()=> 'Fixture time';exports.busLabel=()=> 'Synthetic Bus';exports.useOperations=()=>({loading:false,error:'',refresh(){},data:{alerts:[{id:'alert-one',busId:'bus-one',title:'Synthetic stored alert',message:'Synthetic message',resolved:false,severity:'warning',createdAt:1700000000000}],buses:[{id:'bus-one',number:'Synthetic Bus'}]}});exports.perform=async body=>{window.__actionTest.writes.push(body);};`);
 put('lib/api-client.js',`exports.apiRequest=async(path,options={})=>{const t=window.__actionTest;if(options.method){t.writes.push({path,body:options.body});return {recipientCount:1};}if(path==='/api/safety/incidents')return {incidents:[{id:'incident-one',reporterUid:'private-fixture-id',reporterName:'Synthetic Student',reporterRole:'student',busId:'bus-one',busNumber:'Synthetic Bus',message:'Synthetic SOS message',status:'open',createdAt:1700000000000}],hasMore:false};if(path==='/api/admin/broadcast')return {buses:[{id:'bus-one',number:'Synthetic Bus'}],history:[]};if(path==='/api/chat')return {contacts:[{uid:'synthetic-student',name:'Synthetic Student',role:'student'}],hasMore:false};return {contact:{uid:'synthetic-student',name:'Synthetic Student',role:'student'},messages:[],hasMore:false};};`);
 put('entry.js',`const React=require('react');const {createRoot}=require('react-dom/client');const A=require('./app/admin/alerts/page').default,B=require('./app/admin/broadcast/page').default,C=require('./components/admin/PortalChat').default;const mode=window.__actionTest.mode;createRoot(document.getElementById('root')).render(React.createElement(mode==='alerts'?A:mode==='broadcast'?B:C,mode==='chat'?{role:'admin'}:{}));`);
 const output=join(dir,'out');
 await new Promise((resolve,reject)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(dir,'entry.js'),output:{path:output,filename:'bundle.js'},resolve:{alias:{'@':dir},modules:[join(root,'node_modules'),'node_modules'],extensions:['.js']},plugins:[new webpack.optimize.LimitChunkCountPlugin({maxChunks:1})]},(error,stats)=>error?reject(error):stats?.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
 const css=(await postcss([tailwind({config:join(root,'tailwind.config.ts')})]).process(readFileSync(join(root,'app/globals.css'),'utf8'),{from:join(root,'app/globals.css')})).css;
 return {js:readFileSync(join(output,'bundle.js'),'utf8'),css};
}
async function mount(page,js,css,mode){
 await page.route('**/*',route=>route.abort());
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><div id="landing-control"><button class="btn-primary">Landing primitive</button></div>');
 await page.addStyleTag({content:css});await page.evaluate(mode=>window.__actionTest={mode,writes:[]},mode);await page.addScriptTag({content:js});
}
async function assertButton(button,primary){
 await button.waitFor();if(primary)await button.evaluate(el=>new Promise((resolve,reject)=>{const end=Date.now()+2500;function poll(){if(!el.disabled&&getComputedStyle(el).color==='rgb(255, 255, 255)')return resolve();if(Date.now()>end)return reject(Error('Primary action did not become enabled and white'));requestAnimationFrame(poll);}poll();}));const style=await button.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {height:r.height,padding:parseFloat(s.paddingLeft),color:s.color,background:s.backgroundColor};});
 assert.ok(style.height>=44,'button has at least 44px touch target');assert.ok(style.padding>=16,'readable horizontal padding');
 if(primary)assert.equal(style.color,'rgb(255, 255, 255)');
}
test('operational Alerts, Broadcast and Support buttons are readable on desktop/mobile, sender labels remain truthful, destructive closes require confirm', {timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'campbus-action-buttons-'));let browser;
 try{
  const {js,css}=await bundle(dir);browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const mobile of [false,true]){
   const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await c.newPage();await mount(page,js,css,'alerts');
   await page.getByText(/Synthetic Student · Student/).waitFor();
   await page.getByText(/Bus Synthetic Bus/).waitFor();
   assert.equal(await page.getByText('private-fixture-id',{exact:true}).count(),0);
   await assertButton(page.getByRole('button',{name:'Refresh incidents'}),true);
   await assertButton(page.getByRole('button',{name:'Acknowledge'}),true);
   const resolve=page.getByRole('button',{name:'Resolve report',exact:true});
   await assertButton(resolve,false);page.once('dialog',d=>d.dismiss());await resolve.click();
   assert.equal(await page.evaluate(()=>window.__actionTest.writes.length),0);
   const stored=page.getByRole('button',{name:'Resolve stored alert'});
   await assertButton(stored,false);page.once('dialog',d=>d.dismiss());await stored.click();
   assert.equal(await page.evaluate(()=>window.__actionTest.writes.length),0);
   assert.equal(await page.getByRole('button',{name:'Landing primitive'}).evaluate(el=>getComputedStyle(el).paddingLeft),'0px','landing primitive unchanged');
   const b=await c.newPage();await mount(b,js,css,'broadcast');
   const send=b.getByRole('button',{name:'Send in-app broadcast'});await send.waitFor();assert.equal(await send.isDisabled(),true);
   await b.getByLabel('Title',{exact:true}).fill('Synthetic title');await b.getByLabel('Message',{exact:true}).fill('Synthetic content');
   await b.getByRole('checkbox',{name:'Synthetic Bus'}).check();await assertButton(send,true);
   b.once('dialog',d=>d.dismiss());await send.click();assert.equal(await b.evaluate(()=>window.__actionTest.writes.length),0);
   await assertButton(b.getByRole('button',{name:'Select up to 20 buses'}),true);await assertButton(b.getByRole('button',{name:'Clear selection'}),false);
   const chat=await c.newPage();await mount(chat,js,css,'chat');
   await chat.getByLabel('Choose an enabled transport profile').selectOption('synthetic-student');
   const submit=chat.getByRole('button',{name:'Send message'});await submit.waitFor();assert.equal(await submit.isDisabled(),true);
   await chat.getByLabel('Message',{exact:true}).fill('Synthetic support draft');
   await assertButton(submit,true);await assertButton(chat.getByRole('button',{name:'Refresh conversation'}),false);
   assert.equal(await chat.evaluate(()=>window.__actionTest.writes.length),0);
   await c.close();
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true});}
});
test('SOS GET only enriches missing labels from authenticated admin-scoped projected records; own reporter gets only own history and no additional profile lookup',async()=>{
 let role='admin',lookups=[],filter=null;
 const docs=[
  {id:'one',reporterUid:'student-user',reporterRole:'student',reporterName:'Reporter',busId:'bus-one',kind:'sos',message:'fixture',status:'open',createdAt:1,updatedAt:1},
  {id:'two',reporterUid:'driver-user',reporterRole:'driver',reporterName:'Stored Driver Name',busId:null,kind:'sos',message:'fixture2',status:'open',createdAt:2,updatedAt:2},
 ];
 const collection=name=>({doc:id=>({path:name+'/'+id}),where(_f,_op,v){filter=v;return this;},orderBy(){return this;},limit(){return this;},async get(){const visible=filter?docs.filter(d=>d.reporterUid===filter):docs;return {docs:visible.map(d=>({id:d.id,data:()=>d})),size:visible.length};}});
 const db={collection,async getAll(...args){lookups.push(args);const fields={'users/student-user':{name:'Verified Student',role:'student'},'buses/bus-one':{number:'Verified Bus'}};return args.slice(0,-1).map(ref=>({ref,exists:!!fields[ref.path],get:k=>fields[ref.path]?.[k]}));}};
 const apiAuth={authorizeRequest:async()=>({ok:true,user:{role,uid:'student-user'}}),validId:v=>typeof v==='string'&&/^[\w-]+$/.test(v),ApiRequestError:Error,apiFailure:()=>({status:503})};
 const mocked={'@/lib/firebase-admin':{adminFirestore:db},'@/lib/api-auth':apiAuth,'next/server':{NextResponse:{json:data=>data}}};
 const mod={exports:{}};new Function('require','module','exports',compile(readFileSync(join(root,'app/api/safety/incidents/route.ts'),'utf8')))(name=>mocked[name]??require(name),mod,mod.exports);
 const request={nextUrl:new URL('http://fixture.test/api/safety/incidents')};
 const result=await mod.exports.GET(request);
 assert.equal(result.incidents[0].reporterName,'Verified Student');assert.equal(result.incidents[0].busNumber,'Verified Bus');
 assert.equal(result.incidents[1].reporterName,'Stored Driver Name');
 assert.deepEqual(lookups[0].map(x=>x.path??x),['users/student-user','buses/bus-one',{fieldMask:['name','role','number']}]);
 lookups=[];filter=null;role='student';
 const own=await mod.exports.GET(request);assert.equal(own.incidents.length,1);assert.equal(own.incidents[0].reporterName,'Reporter');assert.equal(lookups.length,0);
});
