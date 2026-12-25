// Google Maps JS API is deliberately loaded only on user request. This module is
// shared by all authorized map views, so one browser page requests the SDK once.
import {configuredOrigin,KLEIT_CAMPUS_DEPARTURE,configuredRoadPoints,drivingRouteKey,configuredMapStops,configuredCampusMarkers,CAMPUS_ROUND_TRIP_LABEL,type Point,type StopPoint,type ConfiguredRoute} from '../../../../lib/campus-route';
export {configuredOrigin,KLEIT_CAMPUS_DEPARTURE,configuredRoadPoints,drivingRouteKey,configuredMapStops,configuredCampusMarkers,CAMPUS_ROUND_TRIP_LABEL,type Point,type StopPoint,type ConfiguredRoute};
export type BusPoint=Point&{id:string;label?:string;color?:string;headingDeg?:number};
export type DevicePoint=Point&{accuracy:number};
export type PlannedBusPoint=Point&{id:string;label?:string};
type RouteLocation=Point|{lat:()=>number;lng:()=>number};
type GoogleRouteClass={computeRoutes:(request:{origin:Point;destination:Point;intermediates:{location:Point}[];travelMode:'DRIVING';routingPreference:'TRAFFIC_UNAWARE';fields:string[]})=>Promise<{routes?:{path?:RouteLocation[];legs?:unknown[];durationMillis?:number}[]}>};
export type RoadRouteResult={path:Point[];status:'road'|'unavailable'|'limit';durationMillis?:number};
type RoadCache={results:Map<string,Promise<RoadRouteResult>>;blocked:boolean};

export type MapClick = {latLng?: {lat:()=>number;lng:()=>number}|null;placeId?:string;stop?:()=>void};
export type MapListener = {remove:()=>void};
export type PlaceResult = {id?:string;displayName?:string|null;formattedAddress?:string|null;location?:{lat:()=>number;lng:()=>number}|null};
export type PlaceDetails = PlaceResult & {fetchFields:(request:{fields:string[]})=>Promise<unknown>};
export type PlaceTextSearchRequest = {textQuery:string;fields:string[];locationBias:{center:Point;radius:number};region:string;maxResultCount:number};
export type PlaceClass = {new(options:{id:string}):PlaceDetails;searchByText?:(request:PlaceTextSearchRequest)=>Promise<{places?:PlaceResult[]}>};
export type MapHandle = {
  panTo: (point: Point) => void;
  fitBounds: (bounds: unknown, padding?: number) => void;
  setZoom: (zoom: number) => void;
  addListener?: (event: string, callback: (event: MapClick) => void) => MapListener;
};
type MarkerHandle = { map: MapHandle | null; position: Point; title: string; zIndex?:number; append: (...nodes: Node[]) => void };
type PolylineHandle = { setPath: (path: Point[]) => void; setMap: (map: MapHandle | null) => void; setOptions: (options: object) => void };
export type GoogleMapsApi = {
  Map: new (element: HTMLElement, options: object) => MapHandle;
  LatLngBounds: new () => { extend: (point: Point) => void };
  Polyline: new (options: object) => PolylineHandle;
  marker: { AdvancedMarkerElement: new (options: object) => MarkerHandle };
  event: { clearInstanceListeners: (instance: object) => void };
  importLibrary?: { (name:"places"):Promise<{Place?:PlaceClass}>; (name:"routes"):Promise<{Route?:GoogleRouteClass}> };
};
type MapsWindow = Window & {
  google?: { maps?: GoogleMapsApi };
  __campbusGoogleReady?: () => void;
  gm_authFailure?: () => void;
  __campbusGoogleLoader?: {promise?:Promise<GoogleMapsApi>;failed:boolean};
  __campbusRoadCache?:RoadCache;
};
const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
export const MAP_FAILURE_EVENT = 'campbus-google-maps-failed';

export function googleMapsEnabled() {
  return process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE !== 'true' &&
    Boolean(API_KEY && !/^(?:your[_ -]|replace[_ -]|placeholder|demo[_ -]key$)/i.test(API_KEY));
}
export function validPoint(point: Point | null | undefined): point is Point {
  return !!point && Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}
export function loadGoogleMaps(): Promise<GoogleMapsApi> {
  if (!googleMapsEnabled() || typeof window === 'undefined') return Promise.reject(new Error('Google Maps not configured'));
  const browser=window as MapsWindow;
  const state=browser.__campbusGoogleLoader??(browser.__campbusGoogleLoader={failed:false});
  if(state.failed)return Promise.reject(new Error('Google Maps unavailable'));
  if(state.promise)return state.promise;
  const readyApi=()=>{const api=browser.google?.maps;return api?.Map&&api.marker?.AdvancedMarkerElement?api:undefined;};
  const existing=readyApi();
  if(existing){state.promise=Promise.resolve(existing);return state.promise;}
  state.promise=new Promise<GoogleMapsApi>((resolve,reject)=>{
    // Recover across hot-module replacement: if an older loader already
    // injected the SDK, wait for its existing callback instead of adding a script.
    const prior=document.querySelector<HTMLScriptElement>('script[src^="https://maps.googleapis.com/maps/api/js?"]');
    const script=prior??document.createElement('script');
    let settled=false;
    let poll:number|undefined;
    const timer=window.setTimeout(fail,15000);
    const previousFailure=browser.gm_authFailure;
    function finish(){window.clearTimeout(timer);if(poll!==undefined)window.clearTimeout(poll);if(!prior)delete browser.__campbusGoogleReady;}
    function fail(){
      state.failed=true;
      if(!settled){settled=true;finish();if(!prior)script.remove();reject(new Error('Google Maps unavailable'));}
      window.dispatchEvent(new Event(MAP_FAILURE_EVENT));
    }
    function accept(){
      const api=readyApi();if(!api)return false;
      if(!settled){settled=true;finish();resolve(api);}
      return true;
    }
    browser.gm_authFailure=()=>{try{previousFailure?.();}finally{fail();}};
    if(prior){
      const wait=()=>{if(!settled&&!accept())poll=window.setTimeout(wait,100);};
      wait();return;
    }
    browser.__campbusGoogleReady=()=>{if(!accept())fail();};
    const params=new URLSearchParams({key:API_KEY!,v:'weekly',loading:'async',libraries:'marker',callback:'__campbusGoogleReady'});
    script.src='https://maps.googleapis.com/maps/api/js?'+params.toString();
    script.async=true;
    script.referrerPolicy='strict-origin-when-cross-origin';
    const nonce=document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
    if(nonce)script.nonce=nonce;
    script.onerror=fail;
    document.head.appendChild(script);
  });
  return state.promise;
}

/** One bounded request per stable, explicitly configured ordered stop path.
 * Only configured points leave the app, never current device/bus GPS. */
export function getDrivingRoute(api:GoogleMapsApi,route?:ConfiguredRoute):Promise<RoadRouteResult>{
  const points=configuredRoadPoints(route),key=drivingRouteKey(route);
  if(points.length>12)return Promise.resolve({path:[],status:'limit'});
  if(!key||typeof window==='undefined'||!googleMapsEnabled())return Promise.resolve({path:[],status:'unavailable'});
  const browser=window as MapsWindow;
  const cache=browser.__campbusRoadCache??(browser.__campbusRoadCache={results:new Map(),blocked:false});
  const cached=cache.results.get(key);
  if(cached)return cached;
  if(cache.blocked||cache.results.size>=12)return Promise.resolve({path:[],status:'limit'});
  const pending=(async():Promise<RoadRouteResult>=>{
    try{
      const lib=await api.importLibrary?.('routes');if(!lib?.Route)throw Error('Routes library unavailable');
      const {routes}=await lib.Route.computeRoutes({origin:points[0],destination:points[points.length-1],intermediates:points.slice(1,-1).map(location=>({location})),travelMode:'DRIVING',routingPreference:'TRAFFIC_UNAWARE',fields:['path','legs','durationMillis']});
      const raw=routes?.[0]?.path;
      if(!Array.isArray(raw)||raw.length<2||raw.length>100000)return {path:[],status:'unavailable'};
      const path=raw.map(p=>({lat:typeof p.lat==='function'?p.lat():p.lat,lng:typeof p.lng==='function'?p.lng():p.lng}));
      const duration=routes?.[0]?.durationMillis;
      return path.every(validPoint)?{path,status:'road',...(typeof duration==='number'&&Number.isFinite(duration)&&duration>0?{durationMillis:duration}:{})}:{path:[],status:'unavailable'};
    }catch(error){
      if(/quota|resource.exhausted|over.query.limit|429|403|denied|not enabled|unavailable/i.test(String(error)))cache.blocked=true;
      return {path:[],status:'unavailable'};
    }
  })();
  cache.results.set(key,pending);return pending;
}
type MarkerData = Point & { key: string; title: string; bus: boolean; color: string; badge?:string;headingDeg?:number;planned?:boolean;device?:boolean };
export function mapMarkerData(buses: BusPoint[], route?: ConfiguredRoute, plannedBuses:PlannedBusPoint[]=[],localDevice?:DevicePoint): MarkerData[] {
  return [
    ...(localDevice&&validPoint(localDevice)?[{key:"device",title:"Your device location · awaiting live confirmation · accuracy "+Math.round(localDevice.accuracy)+" m",lat:localDevice.lat,lng:localDevice.lng,color:"#2563eb",bus:false,device:true,badge:"●"}]:[]),
    ...buses.filter(validPoint).map(bus => ({ key: 'bus:' + bus.id, title: 'Bus ' + (bus.label ?? bus.id), lat: bus.lat, lng: bus.lng, color: bus.color ?? '#059669', bus: true,headingDeg:bus.headingDeg })),
    ...plannedBuses.filter(validPoint).filter(p=>!buses.some(b=>validPoint(b)&&b.id===p.id)).map(p=>({...p,key:'planned:'+p.id,title:(p.label??p.id)+' · planned departure · awaiting GPS (not live)',bus:false,planned:true,color:'#64748b',badge:'🚌'})),
    ...configuredCampusMarkers(route).map(({key,point,title,combined})=>{
      const planned=key==='origin'&&!!route?.plannedDeparture&&!buses.some(validPoint)&&!localDevice;
      return {...point,key,title:planned?'KLEIT planned departure · awaiting GPS (not live)'+(combined?' · return to campus':''):title,bus:false,planned,color:planned?'#64748b':'#2563eb',badge:planned?'🚌':combined?'↻':'K'};
    }),
    ...configuredMapStops(route).map(({stop,index})=>({
      key:'stop:'+index,title:stop.name,lat:stop.lat,lng:stop.lng,color:route?.color??'#64748b',bus:false,badge:String(index+1),
    })),
  ];
}
const markerGlyphs = new WeakMap<MarkerHandle,HTMLElement>();
function styleMarkerGlyph(glyph:HTMLElement,point:MarkerData){
  glyph.style.backgroundColor=safeMarkerColor(point.color);
  glyph.style.position='relative';
  glyph.style.borderStyle=point.planned?'dashed':'solid';
  glyph.textContent=point.bus?'🚌':point.badge??'●';
  if(point.bus&&typeof point.headingDeg==='number'&&Number.isFinite(point.headingDeg)&&point.headingDeg>=0&&point.headingDeg<360){
    const arrow=document.createElement('span');arrow.textContent='▲';arrow.setAttribute('data-testid','bus-heading');
    arrow.style.cssText='position:absolute;inset:0;display:grid;place-items:start center;line-height:1;color:#059669;font-size:12px;pointer-events:none;transform:rotate('+point.headingDeg+'deg);';
    glyph.append(arrow);
  }
  if(point.device){glyph.setAttribute('data-testid','local-device-marker');}
  else if(point.planned){glyph.setAttribute('data-testid','planned-departure-marker');}
  else if(glyph.removeAttribute)glyph.removeAttribute('data-testid');
}
function safeMarkerColor(color:string) { return /^#[0-9a-f]{6}$/i.test(color) ? color : '#059669'; }
export function syncMapMarkers(api: GoogleMapsApi, map: MapHandle, store: Map<string, MarkerHandle>, data: MarkerData[]) {
  const keys = new Set(data.map(value => value.key));
  for (const [key, marker] of Array.from(store.entries())) {
    if (!keys.has(key)) { marker.map = null; store.delete(key); }
  }
  for (const point of data) {
    const position = { lat: point.lat, lng: point.lng };
    const previous = store.get(point.key);
    if (previous) {
      // GPS updates move the existing marker. No map instance or SDK reload.
      previous.position = position;
      previous.title = point.title;
      previous.zIndex=point.device?40:point.bus?30:point.planned?20:10;
      const glyph = markerGlyphs.get(previous);
      if (glyph) styleMarkerGlyph(glyph,point);
      continue;
    }
    const marker = new api.marker.AdvancedMarkerElement({ map, position, title: point.title,zIndex:point.device?40:point.bus?30:point.planned?20:10 });
    const glyph = document.createElement('div');
    glyph.textContent = point.bus ? '🚌' : (point.badge??'●');
    glyph.style.cssText = point.bus ? 'display:grid;place-items:center;width:34px;height:34px;border-radius:50%;color:white;box-shadow:0 2px 5px #0005;border:2px solid white;font-size:18px'
      : 'display:grid;place-items:center;width:24px;height:24px;border-radius:50%;color:white;border:2px solid white;font-size:11px;font-weight:700;box-shadow:0 1px 3px #0005';
    styleMarkerGlyph(glyph,point);
    marker.append(glyph);
    markerGlyphs.set(marker,glyph);
    store.set(point.key, marker);
  }
}
export function centerMap(api: GoogleMapsApi, map: MapHandle, points: Point[]) {
  const valid = points.filter(validPoint);
  if (!valid.length) return;
  if (valid.length === 1) { map.panTo(valid[0]); map.setZoom(14); return; }
  const bounds = new api.LatLngBounds();
  valid.forEach(point => bounds.extend(point));
  map.fitBounds(bounds, 52);
}
export type { MarkerHandle, PolylineHandle };
