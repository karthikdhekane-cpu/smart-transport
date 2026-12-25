'use client';

import { useEffect, useRef, useState } from 'react';
import {
  centerMap, googleMapsEnabled, loadGoogleMaps, MAP_FAILURE_EVENT, mapMarkerData, syncMapMarkers, drivingRouteKey, getDrivingRoute, configuredOrigin,CAMPUS_ROUND_TRIP_LABEL,
  type Point, type DevicePoint, type RoadRouteResult, type BusPoint,type PlannedBusPoint, type ConfiguredRoute, type GoogleMapsApi, type MapHandle, type MarkerHandle, type PolylineHandle,
} from './googleMaps';

/** Receives only already-authorized, fresh GPS/route records. Road routing uses only configured route points, never personal GPS. */
export default function GoogleBusMap({ buses, route,plannedBuses=[],defaultCenter,localDevice }: { buses: BusPoint[]; route?: ConfiguredRoute;plannedBuses?:PlannedBusPoint[];defaultCenter?:Point;localDevice?:DevicePoint }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle | null>(null);
  const api = useRef<GoogleMapsApi | null>(null);
  const markers = useRef(new Map<string, MarkerHandle>());
  const polyline = useRef<PolylineHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [road,setRoad]=useState<{key:string;result:RoadRouteResult}|null>(null);
  const routeKey=drivingRouteKey(route);
  const points = mapMarkerData(buses, route,plannedBuses,localDevice);
  const latest = useRef({ points, buses, route, defaultCenter });
  const hadLive = useRef(false);
  const hadDevice=useRef(false);
  useEffect(() => { latest.current = { points, buses, route, defaultCenter }; });
  const hasPoints = points.length > 0;
  const canLoad = hasPoints || !!defaultCenter;

  useEffect(() => {
    if (!canLoad || !googleMapsEnabled()) return;
    setReady(false);setUnavailable(false);
    let cancelled = false;
    let failed = false;
    const containerElement = container.current;
    const pendingMarkers = markers.current;
    function clear() {
      for (const marker of Array.from(pendingMarkers.values())) marker.map = null;
      pendingMarkers.clear();
      polyline.current?.setMap(null);
      polyline.current = null;
      if (map.current && api.current) api.current.event.clearInstanceListeners(map.current);
      map.current = null;
      api.current = null;
      containerElement?.replaceChildren();
    }
    const onFailure = () => { failed = true; if (!cancelled) { setUnavailable(true); clear(); } };
    window.addEventListener(MAP_FAILURE_EVENT, onFailure);
    loadGoogleMaps().then(loaded => {
      if (cancelled || failed || !containerElement) return;
      const first = latest.current.points[0] ?? latest.current.defaultCenter;
      if(!first) return;
      const instance = new loaded.Map(containerElement, {
        center: { lat: first.lat, lng: first.lng }, zoom: 14,
        mapId: 'DEMO_MAP_ID', streetViewControl: false, mapTypeControl: false, fullscreenControl: false,
      });
      api.current = loaded;
      map.current = instance;
      centerMap(loaded, instance, latest.current.points);
      setReady(true);
    }).catch(onFailure);
    return () => { cancelled = true; window.removeEventListener(MAP_FAILURE_EVENT, onFailure); clear(); };
  }, [canLoad]);

  useEffect(() => {
    if (!ready || unavailable || !api.current || !map.current) return;
    try {
      syncMapMarkers(api.current, map.current, markers.current, points);
      if(defaultCenter && buses.length > 0 && !hadLive.current) centerMap(api.current,map.current,buses);
      hadLive.current=buses.length>0;
      if(localDevice&&!hadDevice.current)centerMap(api.current,map.current,[localDevice]);
      hadDevice.current=!!localDevice;

    } catch {
      for (const marker of Array.from(markers.current.values())) marker.map = null;
      markers.current.clear();
      polyline.current?.setMap(null);
      setUnavailable(true);
    }
  }, [points, route, ready, unavailable, defaultCenter, buses]);
  useEffect(()=>{
    if(!ready||unavailable||!api.current||!routeKey)return;
    const currentApi=api.current;
    let disposed=false;
    setRoad(null);
    void getDrivingRoute(currentApi,latest.current.route).then(result=>{
      if(!disposed)setRoad({key:routeKey,result});
    });
    return()=>{disposed=true;};
  },[ready,unavailable,routeKey]);
  const roadResult=road?.key===routeKey?road.result:null;
  useEffect(()=>{
    if(!ready||unavailable||!api.current||!map.current)return;
    if(roadResult?.status!=='road'){polyline.current?.setMap(null);polyline.current=null;return;}
    const path=roadResult.path;
    const color=/^#[\da-f]{6}$/i.test(route?.color??'')?route!.color!:'#059669';
    try{
      if(polyline.current){polyline.current.setPath(path);polyline.current.setOptions({strokeColor:color,strokeWeight:7});}
      else{
        polyline.current=new api.current.Polyline({path,map:map.current,strokeColor:color,strokeWeight:7,strokeOpacity:.95});
        centerMap(api.current,map.current,[...path,...latest.current.points]);
      }
    }catch{polyline.current?.setMap(null);polyline.current=null;}
  },[ready,unavailable,roadResult,route?.color]);

  const notConfigured = !googleMapsEnabled();
  return <div className="h-full w-full relative rounded-xl overflow-hidden bg-[#f6f8fb]">
    <div ref={container} className="h-full w-full" aria-label="Google Maps of authorized bus and configured route stops" />
    {(unavailable || notConfigured || !canLoad || !ready) && <div className="absolute inset-0 grid place-items-center bg-white/90 p-8 text-center text-sm text-slate-600" role="status">
      {notConfigured ? 'Google Maps key not configured. Verified GPS data remains separate.'
        : !canLoad ? 'No current authorized GPS or route coordinates.'
        : unavailable ? 'Google Maps unavailable. Check the demo key, quota or internet connection; verified GPS/route data remains separate.'
        : 'Loading Google Maps…'}
    </div>}
    {ready && !unavailable && hasPoints && <button type="button" className={`absolute ${defaultCenter?"top-3":"top-12"} left-3 z-10 bg-white rounded shadow px-3 py-2 text-xs text-slate-800`}
      onClick={() => map.current && api.current && centerMap(api.current, map.current, localDevice?[localDevice]:buses.length ? buses : points)}>
      {localDevice?'Center on your device':buses.length === 1 ? 'Center on bus' : 'Fit map'}
    </button>}
    {ready&&!unavailable&&defaultCenter&&!buses.length&&!plannedBuses.length&&!route?.plannedDeparture&&<p role="status" className="absolute top-3 left-3 z-10 bg-white/95 rounded p-2 text-xs text-slate-700">No current live GPS positions</p>}
    {ready&&!unavailable&&!buses.length&&(plannedBuses.length||route?.plannedDeparture&&configuredOrigin(route))?<p role="status" className="absolute top-20 left-3 z-10 bg-white/95 rounded p-1 text-xs text-slate-700">Planned departure · awaiting GPS (not live)</p>:null}
    {ready&&!unavailable&&localDevice&&<p role="status" className="absolute top-20 left-3 z-10 bg-white/95 rounded p-1 text-xs text-blue-700">Your device location · awaiting live confirmation</p>}
    {ready&&!unavailable&&routeKey&&<p role="status" className="absolute bottom-9 left-3 z-10 bg-white/95 rounded p-1 text-[10px] text-slate-700">{roadResult?.status==='road'?CAMPUS_ROUND_TRIP_LABEL:roadResult?'Driving directions unavailable · stop markers only':'Calculating driving route…'}</p>}
  </div>;
}
