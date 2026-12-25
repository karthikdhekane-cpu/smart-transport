const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync,mkdirSync,writeFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const ts=require('typescript');
const {chromium}=require('@playwright/test');
const {webpack}=require('next/dist/compiled/webpack/webpack');
const root=join(__dirname,'../..');
test('student Safety shows exactly college office, parent and police, no unverified private phone, verified 112 only', {timeout:60000},async()=>{
 const d=mkdtempSync(join(tmpdir(),'campbus-safety-contacts-'));let browser;
 try{
  const put=(p,s)=>{const t=join(d,p);mkdirSync(join(t,'..'),{recursive:true});writeFileSync(t,s);};
  put('page.js',ts.transpileModule(readFileSync(join(root,'app/student/safety/page.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText);
  put('components/layout/DashboardLayout.js',"exports.__esModule=true;exports.default=({children})=>children;");
  put('components/safety/IncidentReporter.js',"exports.__esModule=true;exports.default=()=>null;");
  put('components/sos/SOSButton.js',"exports.__esModule=true;exports.default=()=>null;");
  put('entry.js',"const React=require('react');const {createRoot}=require('react-dom/client');createRoot(document.getElementById('root')).render(React.createElement(require('./page').default));");
  const out=join(d,'out');await new Promise((res,rej)=>webpack({mode:'production',optimization:{minimize:false},target:'web',entry:join(d,'entry.js'),output:{path:out,filename:'bundle.js'},resolve:{alias:{'@':d},modules:[join(root,'node_modules'),'node_modules']}},(e,stats)=>e?rej(e):stats?.hasErrors()?rej(Error(stats.toString({all:false,errors:true}))):res()));
  browser=await chromium.launch({executablePath:process.env.CAMPBUS_BROWSER_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const p=await browser.newPage();await p.route('**/*',r=>r.abort());await p.setContent('<div id="root"></div>');await p.addScriptTag({content:readFileSync(join(out,'bundle.js'),'utf8')});
  const region=p.getByRole('region',{name:'Emergency Contacts'});await region.waitFor();
  for(const name of ['College Office','Parent','Police Control'])assert.equal(await region.getByText(name,{exact:true}).count(),1);
  assert.equal(await region.getByText('College Security',{exact:true}).count(),0);
  assert.equal(await region.getByText('Transport Office',{exact:true}).count(),0);
  assert.equal(await region.getByText('Not configured',{exact:true}).count(),2);
  const links=region.locator('a[href^="tel:"]');assert.equal(await links.count(),1);assert.equal(await links.first().getAttribute('href'),'tel:112');
 }finally{await browser?.close();rmSync(d,{recursive:true,force:true});}
});
