'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { googleMapsEnabled } from './googleMaps';

const ActualBusMap = dynamic(() => import('./ActualBusMap'), {
  ssr: false, loading: () => <p className="p-4 text-sm">Loading live map…</p>,
});
import type { StudentTracking } from '@/lib/live-gps';

export function busLocationStatus(bus: StudentTracking, age: number) {
  if (!bus.busId) return 'No bus assigned';
  if (bus.stale || (bus.location && age >= bus.location.validForMs)) return 'Bus location is stale';
  return bus.location ? 'Live bus location' : 'Bus location unavailable';
}

export function BusLocation({ bus, age, showMap = true }: { bus: StudentTracking; age: number; showMap?: boolean }) {
  const status = busLocationStatus(bus, age);
  return (
    <>
      <p role="status" className="mt-2">{status}</p>
      {status === 'Live bus location' && bus.location && bus.busId && (
        <LocationDisplay key={bus.busId} busId={bus.busId} fix={bus.location} showMap={showMap}/>
      )}
    </>
  );
}

function LocationDisplay({ busId, fix, showMap }: { busId: string; fix: NonNullable<StudentTracking['location']>; showMap: boolean }) {
  const [mapOpen, setMapOpen] = useState(false);
  const mapEnabled = showMap && googleMapsEnabled();

  return (
    <>
      <dl className="mt-3 space-y-1 text-sm">
        <div><dt className="inline font-semibold">Coordinates </dt><dd className="inline">{fix.lat.toFixed(5)}, {fix.lng.toFixed(5)}</dd></div>
        <div><dt className="inline font-semibold">Accuracy </dt><dd className="inline">{Math.round(fix.accuracy)} m</dd></div>
      </dl>
      {mapEnabled && (mapOpen ? (
        <div className="h-[min(55vh,24rem)] mt-4 relative">
          <ActualBusMap busId={busId} lat={fix.lat} lng={fix.lng}/>
          <button type="button" className="absolute top-2 right-2 btn-ghost z-10 bg-white" onClick={() => setMapOpen(false)}>Hide map</button>
        </div>
      ) : (
        <button type="button" className="btn-primary mt-3" onClick={() => setMapOpen(true)}>
          Show Google Maps
        </button>
      ))}
    </>
  );
}
