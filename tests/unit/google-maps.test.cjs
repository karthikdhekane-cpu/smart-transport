const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
require('sucrase/register/ts');
const campus=require('../../lib/campus-route.ts');
const source=fs.readFileSync(path.join(__dirname,'../../features/gps-tracking/components/live/googleMaps.ts'),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}}).outputText;
function sandbox(env={}){
  const scripts=[],events=[];
  const runtime={
    window:{setTimeout,clearTimeout,dispatchEvent:e=>events.push(e.type)},
    document:{
      createElement:()=>({style:{},remove(){this.removed=true}}),
      querySelector:()=>null,
      head:{appendChild:s=>scripts.push(s)},
    },
    Event:class{constructor(type){this.type=type}},
    URLSearchParams,
    process:{env},exports:{},require:name=>{if(name.endsWith('/lib/campus-route'))return campus;throw Error('Unexpected import');},
  };
  vm.runInNewContext(code,runtime);
  return {api:runtime.exports,runtime,scripts,events};
}
test('no key or isolated Firebase emulator never loads an external script',async()=>{
  for(const env of [{},{NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'your_key'},{NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'TEST-KEY',NEXT_PUBLIC_FIREBASE_EMULATOR_MODE:'true'}]){
    const {api,scripts}=sandbox(env);
    assert.equal(api.googleMapsEnabled(),false);
    await assert.rejects(api.loadGoogleMaps(),/not configured/);
    assert.equal(scripts.length,0);
  }
});
test('authorized Google Maps requests use one shared SDK script and failure is not retried',async()=>{
  const {api,runtime,scripts,events}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-ONLY'});
  const first=api.loadGoogleMaps(),second=api.loadGoogleMaps();
  assert.equal(first,second);
  assert.equal(scripts.length,1);
  const url=new URL(scripts[0].src);
  assert.equal(url.hostname,'maps.googleapis.com');assert.equal(url.searchParams.get('libraries'),'marker');
  const fakeApi={Map:class{},marker:{AdvancedMarkerElement:class{}}};
  runtime.window.google={maps:fakeApi};
  runtime.window.__campbusGoogleReady();
  assert.equal(await first,fakeApi);
  await api.loadGoogleMaps();assert.equal(scripts.length,1);
  runtime.window.gm_authFailure();
  assert.deepEqual(events,['campbus-google-maps-failed']);
  await assert.rejects(api.loadGoogleMaps(),/unavailable/);assert.equal(scripts.length,1);
});
test('script/network error does not create repeat requests',async()=>{
  const {api,scripts}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-ONLY'});
  const first=api.loadGoogleMaps();
  scripts[0].onerror();
  await assert.rejects(first,/unavailable/);await assert.rejects(api.loadGoogleMaps(),/unavailable/);
  assert.equal(scripts.length,1);
});
test('map only uses validated provided coordinates, no fabricated points',()=>{
  const {api}=sandbox();
  const data=api.mapMarkerData([{id:'real',lat:15,lng:75},{id:'invalid',lat:91,lng:75}],{
    stops:[{name:'Configured',lat:16,lng:76},{name:'invalid',lat:16,lng:181}]});
  assert.equal(data.length,2);
  assert.equal(data[0].key,'bus:real');assert.equal(data[1].key,'stop:0');
  assert.equal(api.mapMarkerData([],undefined).length,0);
});
test('fresh position updates existing marker; loss of freshness removes it without reload',()=>{
  const {api}=sandbox();
  let created=0;
  class Marker{
    constructor(options){Object.assign(this,options);created++;}
    append(node){this.node=node;}
  }
  const store=new Map(),map={};
  const fakeApi={marker:{AdvancedMarkerElement:Marker}};
  api.syncMapMarkers(fakeApi,map,store,api.mapMarkerData([{id:'bus1',lat:15,lng:75,color:'#059669'}]));
  const marker=store.get('bus:bus1');
  assert.equal(created,1);assert.equal(marker.position.lat,15);
  api.syncMapMarkers(fakeApi,map,store,api.mapMarkerData([{id:'bus1',lat:15.01,lng:75}]));
  assert.equal(store.get('bus:bus1'),marker);assert.equal(created,1);assert.equal(marker.position.lat,15.01);
  api.syncMapMarkers(fakeApi,map,store,[]);
  assert.equal(store.size,0);assert.equal(marker.map,null);
});
test('duplicate imports or hot module reload reuse the exact same window loader and script',async()=>{
 const {api,runtime,scripts}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-ONLY'});
 const first=api.loadGoogleMaps();
 const duplicate={...runtime,exports:{}};vm.runInNewContext(code,duplicate);
 const second=duplicate.exports.loadGoogleMaps();assert.equal(first,second);assert.equal(scripts.length,1);
 const maps={Map:class{},marker:{AdvancedMarkerElement:class{}}};
 runtime.window.google={maps};runtime.window.__campbusGoogleReady();
 assert.equal(await first,maps);assert.equal(await second,maps);
});
test('existing preloaded SDK is reused rather than injected a second time',async()=>{
 const {api,runtime,scripts}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-ONLY'});
 const maps={Map:class{},marker:{AdvancedMarkerElement:class{}}};runtime.window.google={maps};
 assert.equal(await api.loadGoogleMaps(),maps);assert.equal(scripts.length,0);
});

test('every configured route starts and returns to KLEIT, preserving exact ordered stops and geometry cache',async()=>{
 const {api}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-KEY'});
 const stops=[{name:'Akshay Park',lat:15.36,lng:75.12},{name:'Hubli Central Bus Stand',lat:15.37,lng:75.13},{name:'Hosur',lat:15.38,lng:75.14}];
 const route={name:'Hosur',color:'#059669',stops};
 const reqs=[];
 const maps={importLibrary:async(lib)=>{assert.equal(lib,'routes');return {Route:{computeRoutes:async req=>{reqs.push(req);return {routes:[{path:[{lat:()=>15.35154,lng:()=>75.08188},{lat:15.355,lng:75.1},{lat:15.38,lng:75.14},{lat:15.35154,lng:75.08188}],legs:[{}, {}, {}, {}],durationMillis:1800123}]};}}};}};
 const first=api.getDrivingRoute(maps,route),same=api.getDrivingRoute(maps,{...route,color:'#d97706',stops:stops.map(s=>({...s}))});
 assert.equal(first,same);
 const result=await first;assert.equal(result.status,'road');assert.equal(result.path.length,4);assert.equal(result.durationMillis,1800123);assert.equal(reqs.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(reqs[0])),{origin:{lat:15.35154,lng:75.08188},destination:{lat:15.35154,lng:75.08188},intermediates:[{location:{lat:15.36,lng:75.12}},{location:{lat:15.37,lng:75.13}},{location:{lat:15.38,lng:75.14}}],travelMode:'DRIVING',routingPreference:'TRAFFIC_UNAWARE',fields:['path','legs','durationMillis']});
 assert.equal(api.configuredOrigin({...route,stops:stops.slice().reverse()}).lat,15.35154);
 assert.equal(api.configuredOrigin({...route,name:'Other route'}).lat,15.35154);
 assert.equal(api.mapMarkerData([],route).filter(x=>x.key==='origin').length,1);
 assert.equal(api.mapMarkerData([],route).filter(x=>x.key.startsWith('stop:')).length,3);
});
test('no fabricated road route on quota denial, missing routes, oversized routes, or invalid coordinates',async()=>{
 const {api}=sandbox({NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'SYNTHETIC-UNIT-TEST-KEY'});let calls=0;
 const mock={importLibrary:async()=>({Route:{computeRoutes:async()=>{calls++;throw Error('429 quota exhausted');}}})};
 const original={stops:[{name:'A',lat:15,lng:75},{name:'B',lat:16,lng:76}]};
 const failure=await api.getDrivingRoute(mock,original);assert.equal(failure.status,'unavailable');assert.equal(failure.path.length,0);
 await api.getDrivingRoute(mock,original);await api.getDrivingRoute(mock,{stops:[...original.stops,{name:'C',lat:17,lng:77}]});assert.equal(calls,1);
 assert.equal((await api.getDrivingRoute(mock,{stops:Array.from({length:13},(_,i)=>({name:String(i),lat:15+i/100,lng:75}))})).status,'limit');
 assert.equal((await api.getDrivingRoute(mock,{stops:[original.stops[0],{name:'Bad',lat:999,lng:75}]})).status,'unavailable');
});

test('planned KLEIT departure is visually distinct, a real bus fix suppresses planned marker, and stale removes actual bus',()=>{
 const {api}=sandbox();
 const route={name:'Hosur',stops:[{name:'Akshay Park',lat:15.36,lng:75.12},{name:'Hubli Central Bus Stand',lat:15.37,lng:75.13},{name:'Hosur',lat:15.38,lng:75.14}],plannedDeparture:true};
 let data=api.mapMarkerData([],route);assert.equal(data.filter(p=>p.bus).length,0);assert.ok(data.find(p=>p.key==='origin').planned);
 data=api.mapMarkerData([{id:'CampBus',lat:15.36,lng:75.12,headingDeg:45}],route);
 assert.equal(data.filter(p=>p.bus).length,1);assert.equal(data.find(p=>p.bus).headingDeg,45);assert.equal(data.find(p=>p.key==='origin').planned,false);
 data=api.mapMarkerData([],{...route,plannedDeparture:false});assert.equal(data.some(p=>p.bus||p.planned),false);
 const fleet=api.mapMarkerData([{id:'bus-1',lat:15,lng:75}],undefined,[{id:'bus-1',lat:16,lng:76},{id:'bus-2',lat:16,lng:76}]);assert.equal(fleet.filter(p=>p.planned).length,1);assert.equal(fleet.find(p=>p.planned).key,'planned:bus-2');
});

test('explicit campus stops at either end are not duplicated and a coincident start/return uses one marker',()=>{
 const {api}=sandbox();
 const gate={name:'KLEIT main gate',lat:15.35160,lng:75.08190};
 const pickup={name:'Other pickup',lat:15.40,lng:75.13};
 const route={name:'Any route',stops:[gate,pickup,gate]};
 assert.deepEqual(JSON.parse(JSON.stringify(api.configuredRoadPoints(route))),[{lat:gate.lat,lng:gate.lng},{lat:pickup.lat,lng:pickup.lng},{lat:gate.lat,lng:gate.lng}]);
 const markerList=api.mapMarkerData([],route);
 assert.equal(markerList.filter(m=>m.key==='origin').length,1);
 assert.equal(markerList.filter(m=>m.key==='return').length,0);
 assert.equal(markerList.find(m=>m.key==='origin').title,'KLEIT campus start & return');
 assert.deepEqual(JSON.parse(JSON.stringify(markerList.filter(m=>m.key.startsWith('stop:')).map(m=>m.title))),['Other pickup']);
 for(const stops of [[gate,pickup],[pickup,gate]]){
  const points=api.configuredRoadPoints({name:'Other',stops});
  assert.equal(points.length,3);assert.equal(points[0].lat,gate.lat);assert.equal(points.at(-1).lat,gate.lat);
 }
 const single=api.configuredRoadPoints({name:'Single',stops:[pickup]});
 assert.equal(single.length,3);assert.equal(single[0].lat,15.35154);assert.equal(single[2].lat,15.35154);
 assert.equal(api.drivingRouteKey({stops:[gate]}),'');
 assert.equal(campus.scheduleRouteKey({name:'Any route',stops:[pickup]}),JSON.stringify(single));
});
