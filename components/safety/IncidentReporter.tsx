'use client';
import { useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { newOperationId } from '@/lib/operation-id';
import type { SafetyIncident } from '@/lib/safety-incidents';
import { usePortalPoll } from '@/components/driver/useDriverData';

export default function IncidentReporter() {
  const feed = usePortalPoll<{incidents:SafetyIncident[];hasMore:boolean}>('/api/safety/incidents');
  const [message,setMessage] = useState('');
  const [requestId,setRequestId] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState('');
  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (!message.trim() || busy) return;
    const attempt = requestId ?? newOperationId();
    setRequestId(attempt);
    setBusy(true); setResult('');
    try {
      await apiRequest('/api/safety/incidents',{method:'POST',body:{requestId:attempt,message}});
      setResult('Report saved to the administrator incident inbox. This does not mean anyone has responded.');
      setMessage(''); setRequestId(null); feed.refresh();
    } catch (error) {
      setResult('Report not confirmed. Retry if connected. ' + (error instanceof Error ? error.message : ''));
    } finally {setBusy(false)}
  }
  return <div className="space-y-5">
    <section className="glass rounded-2xl p-5 border border-red-300">
      <h2 className="font-bold text-red-700 text-lg">Safety / SOS report</h2>
      <p className="text-sm mt-2 text-slate-700">In immediate danger, contact local emergency services directly. CampBus records this report for college transport administrators; it is not an emergency dispatch system and does not guarantee monitoring, alerts or response.</p>
      <form className="space-y-3 mt-4" onSubmit={submit}>
        <label htmlFor="incident-message" className="block font-semibold">Describe the incident</label>
        <textarea id="incident-message" className="w-full border rounded-xl p-3 text-slate-900 bg-white" rows={4} maxLength={500} required value={message} disabled={busy}
          onChange={event=>{setMessage(event.target.value);setRequestId(null);setResult('')}} placeholder="What happened and where help is needed (only necessary information)"/>
        <button type="submit" className="bg-red-600 text-white px-5 py-3 font-bold rounded-xl disabled:opacity-50" disabled={!message.trim() || busy}>Send SOS report</button>
        <p role="status" className="text-sm">{result}</p>
      </form>
    </section>
    <section className="glass rounded-2xl p-5">
      <h2 className="font-bold">Your recent safety reports</h2>
      {feed.loading ? <p>Loading reports…</p> : feed.error ? <p role="alert">Reports unavailable: {feed.error}</p> : feed.data && <>
        {feed.data.incidents.length === 0 ? <p className="text-slate-500 text-sm mt-3">No safety reports recorded.</p> : <ul className="space-y-2 mt-3" aria-label="Your reports">
          {feed.data.incidents.map(item=><li key={item.id} className="rounded-xl border p-3">
            <p className="whitespace-pre-wrap break-words">{item.message}</p>
            <p className="text-sm font-semibold capitalize">Status: {item.status}</p>
            <p className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</p>
          </li>)}
        </ul>}
        {feed.data.hasMore && <p className="text-xs mt-2">Showing the latest 50 reports.</p>}
      </>}
    </section>
  </div>;
}
