'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { googleMapsEnabled, validPoint, type BusPoint, type DevicePoint, type PlannedBusPoint, type ConfiguredRoute } from './googleMaps';
const GoogleBusMap = dynamic(() => import('./GoogleBusMap'), { ssr: false, loading:()=> <div className="h-full w-full bg-white grid place-items-center" role="status">Loading Google Maps…</div> });

/** Overlay rather than adjust the original dashboard layout; default stays schematic. */
export function GoogleMapToggle({ buses, route,plannedBuses=[],localDevice }: { buses: BusPoint[]; route?: ConfiguredRoute;plannedBuses?:PlannedBusPoint[];localDevice?:DevicePoint }) {
  const [open, setOpen] = useState(false);
  const hasPoints = !!localDevice || buses.some(validPoint) || plannedBuses.some(validPoint) || Boolean(route?.stops.some(validPoint));
  if (!googleMapsEnabled() || !hasPoints) return null;
  return <>
    {open && <div className="absolute inset-0 z-20 pointer-events-auto"><GoogleBusMap buses={buses} route={route} plannedBuses={plannedBuses} localDevice={localDevice}/></div>}
    <button type="button" aria-pressed={open} className="absolute top-3 left-3 z-50 pointer-events-auto bg-white/95 text-slate-700 rounded-full shadow-sm px-3 py-1.5 text-xs font-medium cursor-pointer" style={{pointerEvents:'auto',zIndex:50}}
      onClick={() => setOpen(value => !value)}>{open ? 'Show route schematic' : 'Show Google Maps'}</button>
  </>;
}
