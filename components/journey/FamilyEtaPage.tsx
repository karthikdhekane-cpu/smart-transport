'use client';

import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { formatStopArrival, type EtaAlarm, type EtaFeed } from '@/lib/live-eta';
import { useGpsFeed } from '@/features/gps-tracking/components/live/useGpsFeed';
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
export function FamilyEtaPage({ studentId, enableAlarm = false, compact = false }: {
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

  return <section aria-label="Live arrival estimate" className="space-y-6">
    {!data ? <div className="glass rounded-3xl p-8 text-center"><p role="status">{feed?.error ?? 'Connecting to the assigned route'}</p></div> : <div className="glass rounded-3xl p-8 text-center">
      <h2 className="font-bold">Live ETA Card</h2><p>{data.busNumber?'Bus: '+data.busNumber:'No assigned bus'}{data.route?' · '+data.route.name:''}</p>
      {stops.length > 0 ? <label className="block text-sm font-semibold mt-4">Select a route stop
        <select className="block border rounded px-3 py-2 mt-1 w-full max-w-md mx-auto" value={selected?.id ?? ''} onChange={event=>setStopId(event.target.value)}>
          <option value="">Choose a stop</option>{stops.map(stop=><option key={stop.id} value={stop.id}>{stop.name}</option>)}
        </select></label> : <p>No configured stops available.</p>}
    </div>}
    <div className="glass-green rounded-3xl p-8 text-center relative overflow-hidden"><div className="relative z-10"><p className="text-gray-400 text-sm mb-2">Estimated Time of Arrival</p>
      <div className="text-5xl lg:text-8xl font-black neon-text mb-2 break-words" data-testid="eta-value">{estimate?.etaSeconds!=null?'About '+Math.max(1,Math.ceil(estimate.etaSeconds/60))+' min':'ETA unavailable'}</div>
      <p className="text-sm text-gray-600 mt-1" role="status">{stale?'ETA unavailable: GPS fix is stale':selected&&estimate?.etaSeconds!=null?(estimate.source==='rough'?'Rough estimate uses an assumed 25 km/h until reliable motion is measured':'Approximate cumulative straight-line distance; not a road or traffic prediction.'):data?reasonText[data.reason]:'Waiting for assigned route'}</p>
    </div></div>
    <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">🚦 Traffic Conditions</h3><p className="text-sm text-gray-500">Verified traffic conditions unavailable.</p></div>
    <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">🧠 ETA Factors</h3><div className="space-y-3">{[
      {label:'Distance',value:estimate&&!stale?estimate.distanceM+' m (straight-line)':'Unavailable',icon:'📍'},
      {label:'Measured bus speed:',value:data?.speedKmh!=null&&!stale?data.speedKmh+' km/h':'Unavailable',icon:'🚀'},
      {label:'Traffic',value:'Unavailable',icon:'🚦'},{label:'Weather',value:'Unavailable',icon:'☀️'},
    ].map(f=><div key={f.label} className="flex items-center gap-4 p-3 glass rounded-xl"><span className="text-xl">{f.icon}</span><div className="flex-1"><div className="text-sm font-medium text-white">{f.label}</div><div className="text-xs text-gray-400">{f.value}</div></div></div>)}</div></div>
    {alarmReached&&<p role="alert" className="rounded-xl bg-amber-100 text-amber-900 p-3">Arrival reminder: the GPS estimate is within your saved lead time.</p>}
    {enableAlarm&&<section className="glass rounded-2xl p-6" aria-label="Arrival reminder"><h3 className="font-bold mb-4">⏰ Smart Wake-Up Alarm</h3><p className="text-gray-400 text-sm mb-4">Set an alarm for a configured stop. Visual alerts and optional sound require this page and fresh GPS; background push is not configured.</p>
    <label className="block text-sm font-semibold mb-2">Lead time<select className="border rounded ml-2 p-2" value={minutes} onChange={e=>setMinutes(Number(e.target.value) as EtaAlarm['minutes'])}>{[5,10,15].map(value=><option key={value} value={value}>{value} min before</option>)}</select></label>
    <div role="group" aria-label="Quick reminder presets" className="grid grid-cols-3 gap-2 sm:gap-3 mb-5">{([5,10,15] as const).map(min=><button key={min} type="button" aria-pressed={minutes===min} onClick={()=>setMinutes(min)} className={`min-h-11 rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 ${minutes===min?'border-[#059669] bg-[#ecfdf5] text-[#047857]':'border-[#e2e8f0] bg-white text-slate-600 hover:bg-slate-50'}`}>{min} min before</button>)}</div>
    <button className="btn-primary w-full sm:w-auto sm:min-w-[172px]" type="button" aria-busy={busy} disabled={!selected||busy} onClick={()=>void saveAlarm()}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0"><path d="M18 8a6 6 0 0 0-12 0v4l-2 3h16l-2-3V8M10 19h4"/></svg>Save reminder</button>
    {data?.alarm&&<div className="glass-green rounded-xl p-4 flex items-center gap-3 mt-3"><span className="text-2xl">✅</span><p className="text-sm" data-testid="saved-eta-alarm">Saved: {data.alarm.minutes} minutes before {stops.find(s=>s.id===data.alarm?.stopId)?.name??'selected stop'}</p><button className="ml-auto btn-ghost" type="button" disabled={busy} onClick={()=>void clearAlarm()}>Remove reminder</button></div>}
    <button className="btn-ghost mt-3" type="button" disabled={audioEnabled} onClick={()=>void enableSound()}>{audioEnabled?'Sound enabled in this tab':'Enable reminder sound'}</button></section>}
    {message&&<p role="status">{message}</p>}
    <div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">📊 Historical ETA Accuracy</h3><p className="text-xs text-gray-500 text-center">Historical ETA accuracy unavailable without verified arrival records.</p></div>
    {!compact&&stops.length>0&&<div className="glass rounded-2xl p-6"><h3 className="font-bold mb-4">Configured route stops</h3><ol className="space-y-2 list-decimal pl-5 text-sm">{stops.map(stop=><li key={stop.id}>{stop.name}{' · '+formatStopArrival(data,stop.id,stale)}</li>)}</ol></div>}
  </section>;
}
