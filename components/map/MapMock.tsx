'use client';

import {configuredRoadPoints,configuredMapStops,configuredCampusMarkers} from '@/lib/campus-route';
import type {DevicePoint} from "@/features/gps-tracking/components/live/googleMaps";
import { GoogleMapToggle } from '@/features/gps-tracking/components/live/GoogleMapToggle';

interface Bus {
  id: string;
  lat: number;
  lng: number;
  color: string;
  status: string;
  speed?: number;
  headingDeg?:number;
}

interface Stop {
  name: string;
  lat: number;
  lng: number;
}

interface Route {
  name?:string;
  plannedDeparture?:boolean;
  stops: Stop[];
  color: string;
}

interface MapMockProps {
  buses: Bus[];
  route?: Route;
  height?: number;
  showAllBuses?: boolean;
  localDevice?:DevicePoint;
}

// Convert lat/lng to SVG coordinates (simple linear mapping)
function toSVG(lat: number, lng: number, bounds: {minLat:number,maxLat:number,minLng:number,maxLng:number}, w=400, h=300) {
  const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * (w - 40) + 20;
  const y = h - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (h - 40) - 20;
  return { x, y };
}

export default function MapMock({ buses, route, height = 300, showAllBuses = false,localDevice }: MapMockProps) {
  // Exact original map drawing and layout; never label an empty route schematic as a live position.
  const live = buses.length > 0;
  const routePoints=configuredRoadPoints(route);
  const campusMarkers=configuredCampusMarkers(route);
  const mapStops=configuredMapStops(route);
  const allLats = [...(localDevice?[localDevice.lat]:[]),...buses.map(b=>b.lat), ...routePoints.map(s=>s.lat),...mapStops.map(({stop})=>stop.lat)];
  const allLngs = [...(localDevice?[localDevice.lng]:[]),...buses.map(b=>b.lng), ...routePoints.map(s=>s.lng),...mapStops.map(({stop})=>stop.lng)];
  const bounds = {
    minLat: Math.min(...allLats) - 0.005,
    maxLat: Math.max(...allLats) + 0.005,
    minLng: Math.min(...allLngs) - 0.005,
    maxLng: Math.max(...allLngs) + 0.005,
  };

  const W = 400, H = height;

  return (
    <div className="map-mock map-grid rounded-2xl overflow-hidden relative isolate" style={{height}}>
      <GoogleMapToggle buses={buses} route={route} localDevice={localDevice}/>
      <svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 pointer-events-none">
        {/* Route polyline */}
        {route && routePoints.length > 1 && (
          <polyline
            points={routePoints.map(s => {
              const {x,y} = toSVG(s.lat, s.lng, bounds, W, H);
              return `${x},${y}`;
            }).join(' ')}
            stroke={route?.color??'#059669'}
            strokeWidth="2.5"
            fill="none"
            strokeDasharray="8 4"
            className="route-line"
            opacity="0.8"
          />
        )}

        {/* Stop markers */}
        {mapStops.map(({stop,index:i}) => {
          const {x,y} = toSVG(stop.lat, stop.lng, bounds, W, H);
          return (
            <g key={stop.name}>
              <circle cx={x} cy={y} r="5" fill={route?.color??'#059669'} opacity="0.8"/>
              <circle cx={x} cy={y} r="8" fill="none" stroke={route?.color??'#059669'} strokeWidth="1" opacity="0.3"/>
              {i === 0 || i === (route?.stops.length??0)-1 ? (
                <text x={x+10} y={y+4} fill="#334155" fontSize="9" opacity="0.9">{stop.name.split(' ')[0]}</text>
              ) : null}
            </g>
          );
        })}

        {campusMarkers.map(({key,point,title,combined})=>{const {x,y}=toSVG(point.lat,point.lng,bounds,W,H);const planned=key==='origin'&&!!route?.plannedDeparture&&!buses.length&&!localDevice;return <g key={key} aria-label={planned?'KLEIT planned departure · awaiting GPS (not live)'+(combined?' · return to campus':''):title}><circle cx={x} cy={y} r={planned?12:8} fill={planned?'#64748b':'#2563eb'} stroke="white" strokeWidth="2" strokeDasharray={planned?'3 2':undefined}/><text x={x} y={y+4} textAnchor="middle" fontSize="10" fill="white">{planned?'🚌':combined?'↻':'K'}</text><text x={x+13} y={y+4} fontSize="9" fill="#334155">{planned?'Planned departure':combined?'KLEIT start & return':key==='origin'?'KLEIT departure':'KLEIT return'}</text></g>})}
        {/* Bus markers */}
        {buses.map((bus) => {
          const {x,y} = toSVG(bus.lat, bus.lng, bounds, W, H);
          return (
            <g key={bus.id}>
              {/* Pulse ring */}
              <circle cx={x} cy={y} r="20" fill="none" stroke={bus.color} strokeWidth="1.5" opacity="0.3" className="pulse-ring"/>
              {/* Bus circle */}
              <circle cx={x} cy={y} r="10" fill={bus.color} className="bus-pulse"/>
              {bus.headingDeg!==undefined&&<path d={`M ${x-4} ${y-13} L ${x} ${y-20} L ${x+4} ${y-13} Z`} fill="#059669" transform={`rotate(${bus.headingDeg} ${x} ${y})`}/>}
              {/* Bus icon text */}
              <text x={x} y={y+4} textAnchor="middle" fontSize="10" fill="black" fontWeight="bold">🚌</text>
              {/* Label */}
              <rect x={x-18} y={y-28} width="36" height="14" rx="4" fill="rgba(255,255,255,0.92)"/>
              <text x={x} y={y-18} textAnchor="middle" fontSize="8" fill={bus.color} fontWeight="bold">{bus.id}</text>
            </g>
          );
        })}
        {localDevice&&(()=>{const {x,y}=toSVG(localDevice.lat,localDevice.lng,bounds,W,H);return <g aria-label="Your device location · awaiting live confirmation"><circle cx={x} cy={y} r="12" fill="#2563eb" opacity="0.2"/><circle cx={x} cy={y} r="7" fill="#2563eb" stroke="white" strokeWidth="2"/><text x={x+10} y={y-8} fill="#1d4ed8" fontSize="9">Your device</text></g>})()}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 flex gap-2 pointer-events-none">
        <div className="glass rounded-lg px-2 py-1 text-[10px] flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#059669]"/>
          <span className="text-[#475569] font-medium">Bus</span>
        </div>
        <div className="glass rounded-lg px-2 py-1 text-[10px] flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#94a3b8]"/>
          <span className="text-[#475569] font-medium">Stop</span>
        </div>
      </div>

      {/* Live badge */}
      <div className="absolute top-3 right-3 pointer-events-none flex items-center gap-1.5 glass rounded-full px-2.5 py-1 text-[10px]">
        <span className={'w-1.5 h-1.5 rounded-full '+(live?'bg-[#059669] animate-pulse':'bg-[#94a3b8]')}/>
        <span className={live?'text-[#059669] font-semibold':'text-[#64748b] font-semibold'}>{localDevice?'Device location':live?'LIVE':'Route only'}</span>
      </div>
    </div>
  );
}
