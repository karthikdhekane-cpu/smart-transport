'use client';

import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { formatStopArrival, type EtaAlarm, type EtaFeed } from '@/lib/live-eta';
import { useGpsFeed } from './useGpsFeed';
import { useAuth } from '@/lib/auth-context';

const fixes = (data: EtaFeed) => [data.location];
const reasonText: Record<EtaFeed['reason'], string> = {
  unassigned: 'No assigned bus',
  'no-route': 'No route assigned to this bus',
  'no-trip': 'No verified active trip',
  'no-fix': 'Awaiting driver location sharing',
  stale: 'ETA unavailable: GPS fix is stale',
  'insufficient-motion': 'Rough estimate uses an assumed 25 km/h until reliable motion is measured',
  tracking: 'Approximate ordered-stop arrival estimates from driver GPS',
};

/** A role-scoped ETA read view. Parent callers should pass the selected, authorized student. */
export function LiveEtaPanel({ studentId, enableAlarm = false, compact = false }: {
  studentId?: string; enableAlarm?: boolean; compact?: boolean;
}) {
  const { currentUser } = useAuth();
  return currentUser ? <AccountEta key={currentUser.uid + ':' + (studentId ?? '')}
    studentId={studentId} enableAlarm={enableAlarm} compact={compact} /> : null;
}

function AccountEta({ studentId, enableAlarm, compact }: {
  studentId?: string; enableAlarm: boolean; compact: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  return <EtaContent key={revision} studentId={studentId} enableAlarm={enableAlarm} compact={compact}
    message={message} setMessage={setMessage} reload={() => setRevision(value => value + 1)} />;
}

function EtaContent({ studentId, enableAlarm, compact, message, setMessage, reload }: {
  studentId?: string; enableAlarm: boolean; compact: boolean; message: string;
  setMessage: (message: string) => void; reload: () => void;
}) {
  const endpoint = studentId ? '/api/eta?studentId=' + encodeURIComponent(studentId) : '/api/eta';
  const feed = useGpsFeed<EtaFeed>(endpoint, fixes);
  const data = feed?.data;
  const [stopId, setStopId] = useState('');
  const [minutes, setMinutes] = useState<EtaAlarm['minutes']>(5);
  const [busy, setBusy] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const notified = useRef('');
  const stale = !!data?.stale || !!(data?.location && feed && feed.age >= data.location.validForMs);
  const stops = data?.route?.stops ?? [];
  const selected = stops.find(stop => stop.id === (stopId || data?.pickupStopId || data?.alarm?.stopId));
  const estimate = selected && !stale ? data?.estimates.find(item => item.stopId === selected.id) : undefined;
  const alarmEstimate = !stale && data?.alarm ? data.estimates.find(item => item.stopId === data.alarm?.stopId && item.source !== "rough") : undefined;
  const alarmReached = !!(data?.alarm && data?.tripId && alarmEstimate?.etaSeconds !== null && alarmEstimate?.etaSeconds !== undefined &&
    alarmEstimate.etaSeconds <= data.alarm.minutes * 60);
  const alarmKey = alarmReached && data ? [data.tripId, data.alarm?.stopId, data.alarm?.minutes].join(':') : '';
  useEffect(() => {
    if (!alarmKey || notified.current === alarmKey || !audioEnabled || !audio.current || audio.current.state !== 'running') return;
    notified.current = alarmKey;
    const context = audio.current;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.value = 740;
    gain.gain.setValueAtTime(0.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.7);
    tone.connect(gain).connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.75);
  }, [alarmKey, audioEnabled]);
  useEffect(() => () => { void audio.current?.close(); }, []);

  async function saveAlarm() {
    if (!selected || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await apiRequest<{ alarm: EtaAlarm }>('/api/eta', { method: 'PUT', body: { stopId: selected.id, minutes } });
      setMessage('Arrival reminder saved');
      reload();
    } catch {
      setMessage('Could not save reminder. Check your current bus assignment.');
      setBusy(false);
    }
  }
  async function clearAlarm() {
    setBusy(true);
    setMessage('');
    try {
      await apiRequest('/api/eta', { method: 'DELETE' });
      setMessage('Arrival reminder removed');
      reload();
    } catch {
      setMessage('Could not remove reminder');
      setBusy(false);
    }
  }
  async function enableSound() {
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      await context.resume();
      setAudioEnabled(context.state === 'running');
    } catch {
      setMessage('Audio is unavailable in this browser. Visual reminders still work.');
    }
  }

  return <section aria-label="Live arrival estimate" className="glass rounded-2xl p-4 mt-4 space-y-4">
    <h2 className="text-lg font-bold">Estimated Time of Arrival</h2>
    {!data ? <p role="status">{feed?.error ?? 'Connecting to the assigned route'}</p> : <>
      <p>{data.busNumber ? 'Bus: ' + data.busNumber : 'No assigned bus'}{data.route ? ' · ' + data.route.name : ''}</p>
      {stops.length > 0 ? <label className="block text-sm font-semibold">Select a route stop
        <select className="block border rounded px-3 py-2 mt-1 w-full max-w-md" value={selected?.id ?? ''}
          onChange={event => setStopId(event.target.value)}>
          <option value="">Choose a stop</option>
          {stops.map(stop => <option key={stop.id} value={stop.id}>{stop.name}</option>)}
        </select>
      </label> : data.route ? <p>No stops are configured for this route.</p> : null}
      <div className="rounded-xl bg-[#f1f5f9] p-4">
        <p className="text-2xl font-bold text-[#0f172a]" data-testid="eta-value">
          {estimate?.etaSeconds != null ? 'About ' + Math.max(1, Math.ceil(estimate.etaSeconds / 60)) + ' min' : 'ETA unavailable'}
        </p>
        <p className="text-sm text-gray-600 mt-1" role="status">
          {stale ? 'ETA unavailable: GPS fix is stale' : selected && estimate?.etaSeconds != null ?
            (estimate.source==='rough'?'Rough estimate uses an assumed 25 km/h until reliable motion is measured':'Approximate cumulative straight-line distance; not a road or traffic prediction.') :
            reasonText[data.reason]}
        </p>
        {!stale && data.speedKmh != null && <p className="text-sm mt-2">Measured bus speed: {data.speedKmh} km/h</p>}
        {!stale && estimate && <p className="text-sm">Straight-line distance: {estimate.distanceM} m</p>}
      </div>
      {!compact && stops.length > 0 && <div>
        <h3 className="font-semibold mb-2">Configured route stops</h3>
        <ol className="space-y-2 list-decimal pl-5 text-sm">
          {stops.map(stop => <li key={stop.id}>{stop.name}{' · '+formatStopArrival(data,stop.id,stale)}</li>)}
        </ol>
      </div>}
    {alarmReached && <p role="alert" className="rounded-xl bg-amber-100 text-amber-900 p-3">Arrival reminder: the GPS estimate is within your saved lead time.</p>}
      {enableAlarm && <section className="space-y-2" aria-label="Arrival reminder">
        <h3 className="font-bold">Arrival reminder</h3>
        <p className="text-sm">Save a reminder for a configured stop. Visual alerts and optional sound work only while the page is open and receiving fresh GPS data; background push is not configured.</p>
        {data.alarm && <p data-testid="saved-eta-alarm">Saved: {data.alarm.minutes} minutes before {stops.find(s => s.id === data.alarm?.stopId)?.name ?? 'selected stop'}</p>}
        <div className="flex flex-wrap gap-2">
          <label>Lead time <select className="border rounded p-2" value={minutes} onChange={event => setMinutes(Number(event.target.value) as EtaAlarm['minutes'])}>
            {[5, 10, 15].map(value => <option key={value} value={value}>{value} min before</option>)}
          </select></label>
          <button className="btn-primary" type="button" disabled={!selected || busy} onClick={() => void saveAlarm()}>Save reminder</button>
          {data.alarm && <button className="btn-ghost" disabled={busy} type="button" onClick={() => void clearAlarm()}>Remove reminder</button>}
          <button className="btn-ghost" type="button" disabled={audioEnabled} onClick={() => void enableSound()}>{audioEnabled ? 'Sound enabled in this tab' : 'Enable reminder sound'}</button>
        </div>
      </section>}
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
