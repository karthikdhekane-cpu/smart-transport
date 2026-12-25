'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';
import {
  googleMapsEnabled,loadGoogleMaps,MAP_FAILURE_EVENT,validPoint,mapMarkerData,syncMapMarkers,drivingRouteKey,getDrivingRoute,centerMap,KLEIT_CAMPUS_DEPARTURE,configuredRoadPoints,CAMPUS_ROUND_TRIP_LABEL,
  type RoadRouteResult,type GoogleMapsApi,type MapHandle,type MapListener,type MarkerHandle,type PolylineHandle,type Point,type ConfiguredRoute,
} from '@/features/gps-tracking/components/live/googleMaps';

// Map center only, never saved as a stop. KLEIT Gokul campus, OSM way 159127688.
const CAMPUS_CENTER:Point={lat:KLEIT_CAMPUS_DEPARTURE.lat,lng:KLEIT_CAMPUS_DEPARTURE.lng};
type Suggestion={name?:string;address?:string};
type SearchResult={id:string;name:string;address?:string;point:Point};
type Preview={point:Point;name:string;address?:string;resultId?:string};
const searchLookups=new Map<string,Promise<SearchResult[]>>();
let searchUnavailable=false;
// Ephemeral browser-session lookup reuse only; never persist Google place data.
const placeLookups=new Map<string,Promise<Suggestion>>();
type Stop={id:string;name:string;lat:string;lng:string};
type Props={
  selectedId:string;stops:Stop[];color:string;routeName:string;
  onPick:(id:string,point:Point)=>void;onUseName:(id:string,name:string)=>void;onClose:()=>void;
};
function stopPoint(stop?:Stop):Point|null{
  if(!stop||!stop.lat.trim()||!stop.lng.trim())return null;
  const point={lat:Number(stop.lat),lng:Number(stop.lng)};
  return validPoint(point)?point:null;
}
function existingPreview(stop?:Stop):Preview|null{
  const point=stopPoint(stop);
  return point?{point,name:stop?.name??''}:null;
}
function redPin(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 32 44');svg.setAttribute('width','32');svg.setAttribute('height','44');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('data-testid','route-stop-red-pin');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M16 1C8 1 2 7 2 15c0 10 14 27 14 27s14-17 14-27C30 7 24 1 16 1z');
  path.setAttribute('fill','#dc2626');path.setAttribute('stroke','#fff');path.setAttribute('stroke-width','1.5');
  const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
  dot.setAttribute('cx','16');dot.setAttribute('cy','15');dot.setAttribute('r','5');dot.setAttribute('fill','#fff');
  svg.append(path,dot);return svg;
}
export default function RouteStopMapPicker(props:Props){
  const {selectedId,stops,color,onClose,routeName}=props;
  const selected=stops.find(stop=>stop.id===selectedId);
  const index=stops.findIndex(stop=>stop.id===selectedId)+1;
  const panel=useRef<HTMLElement>(null);
  const element=useRef<HTMLDivElement>(null);
  const map=useRef<MapHandle|null>(null);
  const api=useRef<GoogleMapsApi|null>(null);
  const markers=useRef(new Map<string,MarkerHandle>());
  const pin=useRef<MarkerHandle|null>(null);
  const polyline=useRef<PolylineHandle|null>(null);
  const latest=useRef(props);latest.current=props;
  const sequence=useRef(0);
  const searchSequence=useRef(0);
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<SearchResult[]>([]);
  const [searchStatus,setSearchStatus]=useState('');
  const [searching,setSearching]=useState(false);
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const [preview,setPreviewState]=useState<Preview|null>(()=>existingPreview(selected));
  const previewRef=useRef(preview);
  const setPreview=(value:Preview|null)=>{previewRef.current=value;setPreviewState(value);};
  const [status,setStatus]=useState('');
  const [lookingUp,setLookingUp]=useState(false);
  const confirmedRoute:ConfiguredRoute={name:routeName,color,stops:stops.flatMap((s,i)=>{const point=stopPoint(s);return point?[{...point,name:s.name.trim()||'Stop '+(i+1)}]:[];})};
  const confirmedKey=confirmedRoute.stops.length===stops.length?drivingRouteKey(confirmedRoute):'';
  const [road,setRoad]=useState<{key:string;result:RoadRouteResult}|null>(null);
  const [roadLoading,setRoadLoading]=useState(false);
  const drawingRoad=road?.key===confirmedKey&&road.result.status==='road'?road.result.path:null;
  async function previewDrivingRoute(){
    if(!api.current||!confirmedKey||roadLoading)return;
    const key=confirmedKey;
    setRoadLoading(true);
    const result=await getDrivingRoute(api.current,confirmedRoute);
    setRoad({key,result});setRoadLoading(false);
    if(result.status==='road'&&api.current&&map.current&&key===drivingRouteKey({name:latest.current.routeName,stops:latest.current.stops.flatMap(s=>{const p=stopPoint(s);return p?[{...p,name:s.name}]:[];})}))centerMap(api.current,map.current,result.path);
  }


  function previewResult(result:SearchResult){
    sequence.current++;
    setLookingUp(false);
    setPreview({point:result.point,name:result.name,address:result.address,resultId:result.id});
    map.current?.panTo(result.point);map.current?.setZoom(17);
    setStatus('Preview location. Move the red pin to the exact roadside pickup if needed.');
  }

  useEffect(()=>{
    panel.current?.scrollIntoView({behavior:'auto',block:'nearest'});
    if(!googleMapsEnabled())return;
    let cancelled=false;
    let broken=false;
    let listener:MapListener|undefined;
    const container=element.current;
    const markerStore=markers.current;
    const clear=()=>{
      listener?.remove();listener=undefined;
      if(pin.current)pin.current.map=null;
      pin.current=null;
      for(const marker of markerStore.values())marker.map=null;
      markerStore.clear();polyline.current?.setMap(null);polyline.current=null;
      if(map.current&&api.current)api.current.event.clearInstanceListeners(map.current);
      map.current=null;api.current=null;
      container?.replaceChildren();
    };
    const failure=()=>{
      if(cancelled)return;
      broken=true;sequence.current++;searchSequence.current++;
      setFailed(true);setReady(false);setLookingUp(false);setSearching(false);clear();
    };
    window.addEventListener(MAP_FAILURE_EVENT,failure);
    loadGoogleMaps().then(loaded=>{
      if(cancelled||broken||!container)return;
      const initial=latest.current;
      const existing=stopPoint(initial.stops.find(s=>s.id===initial.selectedId));
      const firstPoint=initial.stops.map(stopPoint).find(Boolean);
      const instance=new loaded.Map(container,{center:existing??firstPoint??CAMPUS_CENTER,zoom:15,mapId:'DEMO_MAP_ID',streetViewControl:false,mapTypeControl:false,fullscreenControl:false,clickableIcons:true});
      if(!instance.addListener)throw Error('Map clicks unavailable');
      api.current=loaded;map.current=instance;
      listener=instance.addListener('click',event=>{
        if(cancelled||broken||!event.latLng)return;
        const point={lat:event.latLng.lat(),lng:event.latLng.lng()};
        if(!validPoint(point))return;
        const current=latest.current;
        const stopId=current.selectedId;
        const currentStop=current.stops.find(s=>s.id===stopId);
        if(!currentStop)return;
        const ticket=++sequence.current;
        // A click moves only the red preview. Do not edit the route draft yet.
        searchSequence.current++;setSearching(false);
        setResults([]);setSearchStatus('');
        setLookingUp(false);
        const nameAtClick=previewRef.current?.name??currentStop.name;
        setPreview({point,name:nameAtClick});
        setStatus('Pin moved. Confirm or edit the stop name, then use this location.');
        if(!event.placeId)return;
        event.stop?.();
        if(!loaded.importLibrary){setStatus('Place name unavailable. Enter the stop name.');return;}
        const placeId=event.placeId;
        let lookup=placeLookups.get(placeId);
        if(!lookup){
          if(placeLookups.size>=100){setStatus('Place lookup session limit reached. Enter your stop name.');return;}
          lookup=loaded.importLibrary('places').then(({Place})=>{
            if(!Place)throw Error('Place lookup unavailable');
            const place=new Place({id:placeId});
            return place.fetchFields({fields:['displayName','formattedAddress']}).then(()=>({
              name:typeof place.displayName==='string'?place.displayName:undefined,
              address:typeof place.formattedAddress==='string'?place.formattedAddress:undefined,
            }));
          });
          placeLookups.set(placeId,lookup);
        }
        setLookingUp(true);
        const stillSelected=()=>!cancelled&&!broken&&sequence.current===ticket&&latest.current.selectedId===stopId;
        lookup.then(suggestion=>{
          if(!stillSelected())return;
          const previous=previewRef.current;
          if(!previous)return;
          // Preserve a label the administrator edits while the place lookup is pending.
          setPreview({...previous,name:previous.name===nameAtClick?(suggestion.name??previous.name):previous.name,address:suggestion.address});
          setStatus('Place found. Verify the pickup point and name.');
        }).catch(()=>{if(stillSelected())setStatus('Place details unavailable. Enter the stop name.');})
          .finally(()=>{if(stillSelected())setLookingUp(false);});
      });
      setReady(true);
    }).catch(failure);
    return()=>{cancelled=true;sequence.current++;searchSequence.current++;window.removeEventListener(MAP_FAILURE_EVENT,failure);clear();};
  },[]);

  useEffect(()=>{
    sequence.current++;searchSequence.current++;
    setQuery('');setResults([]);setSearchStatus('');setSearching(false);
    setLookingUp(false);setStatus('');
    const prior=existingPreview(latest.current.stops.find(s=>s.id===selectedId));
    setPreview(prior);
    if(prior&&map.current)map.current.panTo(prior.point);
  },[selectedId]);

  useEffect(()=>{
    if(!ready||failed||!map.current||!api.current)return;
    const route=confirmedRoute;
    try{
      syncMapMarkers(api.current,map.current,markers.current,mapMarkerData([],route));
      const path=drawingRoad??configuredRoadPoints(route);
      if(path.length>1){
        if(polyline.current){polyline.current.setPath(path);polyline.current.setOptions({strokeColor:color,strokeWeight:drawingRoad?7:3});}
        else polyline.current=new api.current.Polyline({path,map:map.current,strokeColor:color,strokeWeight:drawingRoad?7:3,strokeOpacity:.95});
      }else{polyline.current?.setMap(null);polyline.current=null;}
      // Preview pin is always Google-style red, independent of the chosen route color.
      if(preview){
        if(pin.current){pin.current.position=preview.point;pin.current.title=preview.name||'Pickup location preview';}
        else{pin.current=new api.current.marker.AdvancedMarkerElement({map:map.current,position:preview.point,title:preview.name||'Pickup location preview',zIndex:1000});pin.current.append(redPin());}
      }else if(pin.current){pin.current.map=null;pin.current=null;}
    }catch{setFailed(true);}
  },[ready,failed,stops,color,preview,road,routeName]);

  async function search(event:FormEvent){
    event.preventDefault();
    const textQuery=query.trim();
    if(searching||!textQuery||!ready||failed)return;
    setResults([]);setSearchStatus('');
    if(searchUnavailable||searchLookups.size>=100){
      setSearchStatus('Place search unavailable or session limit reached. Pick directly on the map instead.');return;
    }
    const loaded=api.current;
    if(!loaded?.importLibrary){setSearchStatus('Place search unavailable. Pick directly on the map instead.');return;}
    const ticket=++searchSequence.current;
    const stopId=selectedId;
    setSearching(true);
    const cacheKey=textQuery.toLowerCase().replace(/\s+/g,' ');
    let lookup=searchLookups.get(cacheKey);
    if(!lookup){
      lookup=loaded.importLibrary('places').then(async({Place})=>{
        if(!Place?.searchByText)throw Error('Place text search unavailable');
        const {places}=await Place.searchByText({
          textQuery,fields:['id','displayName','formattedAddress','location'],
          locationBias:{center:CAMPUS_CENTER,radius:20000},region:'in',maxResultCount:5,
        });
        return (places??[]).flatMap(place=>{
          if(!place.id||!place.location||!place.displayName?.trim())return [];
          const point={lat:place.location.lat(),lng:place.location.lng()};
          return validPoint(point)?[{id:place.id,name:place.displayName,address:place.formattedAddress??undefined,point}]:[];
        });
      });
      searchLookups.set(cacheKey,lookup);
    }
    const current=()=>searchSequence.current===ticket&&latest.current.selectedId===stopId;
    try{
      const matches=await lookup;
      if(!current())return;
      setResults(matches);
      if(matches.length){
        previewResult(matches[0]); // show the red pin immediately, but do not yet save
        setSearchStatus(matches.length===1?'Place found. Review the red pin and Use This Location.':'Showing the top match. Choose a different result if needed, then Use This Location.');
      }else setSearchStatus('No matching mapped places found. Try a more specific name or pick the point on the map.');
    }catch(error){
      if(/quota|resource.exhausted|over.query.limit|429|403|denied|not enabled|unavailable/i.test(String(error)))searchUnavailable=true;
      if(current())setSearchStatus('Place search unavailable. You can still pick the exact location directly on the map.');
    }finally{if(current())setSearching(false);}
  }
  function confirm(){
    const point=previewRef.current;
    if(!point||!validPoint(point.point)||!point.name.trim()||!latest.current.stops.some(s=>s.id===selectedId))return;
    latest.current.onPick(selectedId,point.point);
    latest.current.onUseName(selectedId,point.name.trim());
    onClose(); // return to the stop row; Save route is a separate explicit action
  }

  const available=googleMapsEnabled();
  return <section ref={panel} className="glass rounded-2xl border border-[#059669]/20 p-4 space-y-3" aria-label="Route stop map picker">
    <div className="flex items-start justify-between gap-3 flex-wrap">
      <div><h3 className="font-bold text-[#0f172a]">Choose map point for Stop {index}</h3>
        <p className="text-xs text-gray-500">Search any place or click the map to move the red pin.</p></div>
      <button type="button" className="glass rounded-xl px-3 py-2 text-sm" onClick={onClose}>Cancel</button>
    </div>
    <form className="flex flex-wrap gap-2 items-end" onSubmit={search} aria-label="Search Google Maps places">
      <label className="flex-1 min-w-[180px] text-sm">Search location
        <input type="search" value={query} onChange={event=>{setQuery(event.target.value);searchSequence.current++;setSearching(false);setResults([]);setSearchStatus('');}} placeholder="e.g. Akshay Park, Hubballi" maxLength={160}
          className="w-full glass rounded-xl px-4 py-2 text-[#0f172a] placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-[#059669]/30"/>
      </label>
      <button type="submit" disabled={!ready||failed||searching||!query.trim()} className="bg-[#059669] hover:bg-[#047857] text-white font-semibold rounded-xl px-4 py-2 text-sm disabled:opacity-50">{searching?'Searching…':'Search'}</button>
    </form>
    {searchStatus&&<p role="status" className="text-sm text-gray-600">{searchStatus}</p>}
    <div className="relative h-[340px] sm:h-[420px] rounded-xl overflow-hidden bg-[#f6f8fb]">
      <div className="h-full w-full" ref={element} aria-label="Google Maps stop selection"/>
      {(!ready||failed||!available)&&<div role="status" className="absolute inset-0 grid place-items-center bg-white/90 p-6 text-center text-sm text-gray-600">
        {!available?'Google Maps is not configured in this environment. New stops require a map-selected location.':failed?'Google Maps unavailable. Check connection or demo quota. Existing selected locations are preserved.':'Loading Google Maps…'}
      </div>}
    </div>
    {confirmedKey&&<div className="flex flex-wrap gap-2 items-center"><button type="button" disabled={!ready||failed||roadLoading||!!(road?.key===confirmedKey)} onClick={()=>void previewDrivingRoute()} className="glass rounded-xl px-3 py-2 text-sm">{roadLoading?'Calculating driving route…':'Preview driving route'}</button><span className="text-xs text-gray-600" role="status">{drawingRoad?CAMPUS_ROUND_TRIP_LABEL:road?.key===confirmedKey?'Driving directions unavailable · straight-line guide only':'Straight-line guide only · preview confirmed stops for driving directions'}</span></div>}
    {results.length>1&&<ul className="max-h-36 overflow-auto space-y-2" aria-label="Map search results">{results.map(result=><li key={result.id}><button type="button" aria-pressed={preview?.resultId===result.id} onClick={()=>previewResult(result)} className={'w-full text-left glass rounded-xl p-3 border '+(preview?.resultId===result.id?'border-[#059669] bg-[#059669]/10':'border-transparent hover:border-[#059669]')}><span className="font-semibold text-[#0f172a]">{result.name}</span>{result.address&&<span className="block text-xs text-gray-500">{result.address}</span>}</button></li>)}</ul>}
    {preview?<div className="glass-green rounded-xl p-3 space-y-2">
      <label className="block text-sm font-semibold text-[#0f172a]">Pickup location name<input aria-label="Pickup location name" value={preview.name} maxLength={120} onChange={event=>setPreview({...preview,name:event.target.value})}
        className="w-full bg-white rounded-xl border border-gray-200 px-3 py-2 text-sm text-[#0f172a]"/></label>
      {preview.address&&<p className="text-xs text-gray-600">{preview.address}</p>}
      {lookingUp&&<p role="status" className="text-xs text-gray-500">Looking up clicked place…</p>}
      {status&&<p role="status" className="text-xs text-gray-600">{status}</p>}
      <button type="button" disabled={!preview.name.trim()||!ready||failed} onClick={confirm}
        className="w-full bg-[#059669] hover:bg-[#047857] rounded-xl px-5 py-3 text-white font-bold disabled:opacity-50">Use This Location</button>
    </div>:<p className="text-sm text-gray-500">Select a location to preview the red pin.</p>}
    <p className="text-xs text-gray-500">Only Use This Location updates the stop draft. Save route records it in CampBus.</p>
  </section>;
}
