import type { LiveLocation, LocationFix } from './live-gps';

export type Sample = LocationFix & { timestamp: number };
export type EtaStop = { id: string; name: string; lat: number; lng: number; order: number; scheduledTime: string | null };
export type StopEstimate = { stopId: string; distanceM: number; etaSeconds: number | null; source?: "measured" | "rough"; reached?: boolean; arrivalAt?: number };
export type EtaAlarm = { routeId: string; stopId: string; minutes: 5 | 10 | 15 };
export type EtaFeed = {
  busId: string | null; busNumber: string | null; tripId: string | null;
  active: boolean; route: { id: string; name: string; stops: EtaStop[] } | null;
  location: LiveLocation | null; stale?: true; speedKmh: number | null;
  estimates: StopEstimate[]; departedAt?: number; pickupStopId?: string | null; alarm: EtaAlarm | null;
  reason: 'unassigned' | 'no-route' | 'no-trip' | 'no-fix' | 'stale' | 'insufficient-motion' | 'tracking';
};

const radians = (degrees: number) => degrees * Math.PI / 180;
export function distanceMeters(a: Pick<LocationFix, 'lat' | 'lng'>, b: Pick<LocationFix, 'lat' | 'lng'>): number {
  const lat1 = radians(a.lat), lat2 = radians(b.lat);
  const dLat = lat2 - lat1, dLon = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

/** Reject GPS jitter, low-accuracy, implausible movement and mismatched timing. */
export function measuredMotion(previous: Sample | null, current: Sample) {
  if (!previous) return null;
  const duration = (current.capturedAt - previous.capturedAt) / 1000;
  if (duration < 3 || duration > 25 || current.accuracy > 50 || previous.accuracy > 50 ||
      current.timestamp <= previous.timestamp || current.timestamp - previous.timestamp > 30_000) return null;
  const meters = distanceMeters(previous, current);
  const uncertainty = Math.max(5, previous.accuracy + current.accuracy);
  const speed = meters / duration;
  if (meters <= uncertainty || speed < 1.5 || speed > 120 / 3.6) return null;
  return { duration, meters, uncertainty, speedKmh: Math.round(speed * 36) / 10 };
}

/** Bearing is derived only from reliable measured driver motion. */
export function measuredHeading(previous:Sample|null,current:Sample):number|undefined {
 if(!previous||!measuredMotion(previous,current))return undefined;
 const a=radians(previous.lat),b=radians(current.lat),delta=radians(current.lng-previous.lng);
 const y=Math.sin(delta)*Math.cos(b);
 const x=Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(delta);
 return Math.round((Math.atan2(y,x)*180/Math.PI+360)%360)%360;
}
export function estimateStops(previous: Sample | null, current: Sample, stops: EtaStop[]) {
  const motion = measuredMotion(previous, current);
  return stops.map(stop => {
    const distanceM = distanceMeters(current, stop);
    let etaSeconds: number | null = null;
    if (motion && previous && distanceM > motion.uncertainty) {
      const delta = distanceMeters(previous, stop) - distanceM;
      // The bus must be moving measurably toward this stop; no road route is inferred.
      if (delta > motion.uncertainty && delta / motion.meters >= 0.6) {
        const seconds = distanceM / (delta / motion.duration);
        if (Number.isFinite(seconds) && seconds > 0 && seconds <= 3600) etaSeconds = Math.ceil(seconds);
      }
    }
    return { stopId: stop.id, distanceM: Math.round(distanceM), etaSeconds };
  });
}

export function parseSample(value: unknown): Sample | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const { lat, lng, accuracy, capturedAt, timestamp } = v;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      typeof lng !== 'number' || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
      typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 50_000 ||
      typeof capturedAt !== 'number' || !Number.isSafeInteger(capturedAt) ||
      typeof timestamp !== 'number' || !Number.isSafeInteger(timestamp)) return null;
  return { lat, lng, accuracy, capturedAt, timestamp };
}

export function alarmMinutes(value: unknown): value is EtaAlarm['minutes'] {
  return value === 5 || value === 10 || value === 15;
}

/** GPS proximity is only route progress; it never changes student attendance. */
export function nextReachedCount(prior: unknown, current: Sample, stops: EtaStop[]) {
  const count = typeof prior === 'number' && Number.isInteger(prior) && prior >= 0 && prior <= stops.length ? prior : 0;
  return count < stops.length && current.accuracy <= 25 && distanceMeters(current, stops[count]) <= 40 ? count + 1 : count;
}
/** Approximate cumulative distance along the ordered stops. Without a road routing
 * service these are expressly straight-line estimates, not predicted traffic. */
export function orderedStopEstimates(previous: Sample|null, current: Sample, stops: EtaStop[], reachedCount: number, now: number): StopEstimate[] {
  const motion=measuredMotion(previous,current);
  const speed=motion?.speedKmh??25; // explicit nominal urban speed, never shown as measured
  let distance=0;
  return stops.map((stop,index)=>{
    if(index<reachedCount)return {stopId:stop.id,distanceM:0,etaSeconds:null,reached:true};
    distance+=distanceMeters(index===reachedCount?current:stops[index-1],stop);
    const seconds=Math.ceil(distance/(speed/3.6));
    const etaSeconds=current.accuracy<=50&&seconds<=14400?seconds:null;
    return {stopId:stop.id,distanceM:Math.round(distance),etaSeconds,source:motion?'measured':'rough',
      ...(etaSeconds===null?{}:{arrivalAt:now+etaSeconds*1000})};
  });
}
export function formatStopArrival(feed:EtaFeed|null|undefined, stopId:string, stale=false) {
  if(!feed?.active)return 'Starts with trip';
  if(stale||feed.stale)return 'GPS unavailable';
  const estimate=feed.estimates.find(item=>item.stopId===stopId);
  if(estimate?.reached)return 'Reached (GPS)';
  if(estimate?.etaSeconds==null||estimate.arrivalAt==null)return 'Awaiting GPS';
  return (estimate.source==='rough'?'Rough ETA ':'ETA ')+new Date(estimate.arrivalAt).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' · '+Math.max(1,Math.ceil(estimate.etaSeconds/60))+' min';
}

export function safeStops(raw: unknown): EtaStop[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: EtaStop[] = [];
  for (const value of raw.slice(0, 300)) {
    if (!value || typeof value !== 'object' || !(typeof value.id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value.id)) || seen.has(value.id) ||
      typeof value.name !== 'string' || !value.name.trim() ||
      typeof value.lat !== 'number' || !Number.isFinite(value.lat) || Math.abs(value.lat) > 90 ||
      typeof value.lng !== 'number' || !Number.isFinite(value.lng) || Math.abs(value.lng) > 180 ||
      !Number.isSafeInteger(value.order)) continue;
    seen.add(value.id);
    result.push({ id: value.id, name: value.name.slice(0, 120), lat: value.lat, lng: value.lng, order: value.order,
      scheduledTime: typeof value.scheduledTime === 'string' ? value.scheduledTime.slice(0, 30) : null });
  }
  return result.sort((a, b) => a.order - b.order);
}
