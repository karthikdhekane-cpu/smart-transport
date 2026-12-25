'use client';

import GoogleBusMap from './GoogleBusMap';

/** Existing single-bus map entrypoint; provider only was replaced. */
export default function ActualBusMap({ busId, lat, lng }: { busId: string; lat: number; lng: number }) {
  return <GoogleBusMap buses={[{ id: busId, lat, lng }]}/>;
}
