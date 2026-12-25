'use client';

import { useEffect, useState } from 'react';
import { ApiResponseError, apiRequest, type ApiOptions } from '@/lib/api-client';
import { GPS_INTERVAL_MS, GPS_REQUEST_TIMEOUT_MS, GPS_STALE_MS, type LocationFix } from '@/lib/live-gps';

type Diagnostic={sensor:string;server:string;clock:string};
const initialDiagnostic:Diagnostic={sensor:'Not started',server:'Not checked',clock:'Not checked'};
type TripCheck={active:true;serverNow:number;tripStartedAt:number|null};
const rejectionLabels:Record<string,string>={
 GPS_INVALID_FIX:'invalid sensor reading', GPS_FUTURE_FIX:'reading timestamp is ahead of server time',
 GPS_STALE_FIX:'reading is too old',GPS_PRE_TRIP_FIX:'reading predates trip start',
 GPS_SUPERSEDED_FIX:'reading already superseded',GPS_RATE_LIMIT:'update rate limited',
};

export type DevicePreview = LocationFix & { expiresAt:number };
export default function DriverLocationSharing({ tripId, onPreview }: { tripId: string; onPreview?:(fix:DevicePreview|null)=>void }) {
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState('Location sharing is off');
  const [diagnostic,setDiagnostic]=useState<Diagnostic>(initialDiagnostic);

  useEffect(() => {
    if (!sharing) return;
    const controller = new AbortController();
    const { signal } = controller;
    let watch: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: LocationFix | undefined;
    let sentAt = 0;
    let hasUploadAttempt=false;
    let rejectedAt: number|undefined;
    let finding = true;
    let sensorStatus='Waiting for browser callback';
    let requestingFresh = false;
    let coarseFallback=false;
    let serverOffset=0;
    let tripStartedAt:number|null=null;
    const options: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 };
    const update=(values:Partial<Diagnostic>)=>{if(!signal.aborted)setDiagnostic(prev=>({...prev,...values}));};
    const sensor=(status:string)=>{sensorStatus=status;update({sensor:status});};
    const stop = (reason: string) => {
      onPreview?.(null);
      setSharing(false);
      setMessage(reason);
      controller.abort();
    };

    // Compatible with browsers that lack AbortSignal.any/timeout; one bounded request.
    async function request<T>(endpoint:string,options:ApiOptions={}):Promise<T>{
      const requestController=new AbortController();
      const abort=()=>requestController.abort();
      signal.addEventListener('abort',abort,{once:true});
      if(signal.aborted)abort();
      const timeout=setTimeout(abort,GPS_REQUEST_TIMEOUT_MS);
      try{return await apiRequest<T>(endpoint,{...options,signal:requestController.signal});}
      finally{clearTimeout(timeout);signal.removeEventListener('abort',abort);}
    }
    const checkTrip = async () => {
      const before=Date.now();
      const result=await request<TripCheck>('/api/gps?tripId=' + encodeURIComponent(tripId));
      const after=Date.now();
      if(Number.isSafeInteger(result.serverNow)&&after-before<=2000){
        serverOffset=result.serverNow-(before+after)/2;
        update({clock:Math.abs(serverOffset)>2000?`Device clock differs from server by about ${Math.round(Math.abs(serverOffset)/1000)}s`:'Device and server clocks agree (approx.)'});
      }else update({clock:'Clock comparison unavailable (slow response)'});
      tripStartedAt=Number.isSafeInteger(result.tripStartedAt)?result.tripStartedAt:null;
      // Caller decides when an already-accepted upload should remain on screen.
    };
    const reasonFor=(capture:number):string|null=>{
      if(!Number.isSafeInteger(capture)||capture<=0)return 'Invalid browser timestamp';
      const age=Date.now()+serverOffset-capture;
      if(age<-GPS_INTERVAL_MS)return `Browser reading is ${Math.round(-age/1000)}s ahead of server clock`;
      if(age>=GPS_STALE_MS)return `GPS location is stale (${Math.round(age/1000)}s old); requesting a fresh fix`;
      if(tripStartedAt!==null&&capture<tripStartedAt)return 'Browser reading predates this trip; requesting a fresh fix';
      return null;
    };
    const reportError = (error: unknown) => {
      if (signal.aborted) return;
      if(error instanceof ApiResponseError){
        const label=error.code&&rejectionLabels[error.code];
        update({server:`HTTP ${error.status}${label?' · '+label:''}`});
        if([401,403,409].includes(error.status)){stop('Location sharing stopped because the trip is no longer authorized');return;}
        setMessage('Location upload/check rejected by server · HTTP '+error.status);
      }else{
        update({server:'Network request failed or timed out'});
        setMessage('Disconnected from the location service');
      }
    };

    const onPosition = (position: GeolocationPosition) => {
      if (signal.aborted) return;
      finding=false;
      const capturedAt = Math.trunc(position.timestamp);
      const reason=reasonFor(capturedAt);
      if(reason){sensor(reason);if(!latest||reasonFor(latest.capturedAt))setMessage(reason);return;}
      const {latitude,longitude,accuracy}=position.coords;
      if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0||accuracy>50000){
        sensor('Browser returned invalid position or accuracy');if(!latest)setMessage('GPS sensor returned invalid data');return;
      }
      if (!latest || capturedAt > latest.capturedAt || reasonFor(latest.capturedAt)) {
        latest = { lat:latitude, lng:longitude, accuracy, capturedAt };
        onPreview?.({...latest,expiresAt:capturedAt+GPS_STALE_MS-serverOffset});
      }
      sensor('Fresh browser measurement received');
      if(capturedAt>sentAt)setMessage('Device location found · waiting to share');
    };

    const onPositionError = (error: GeolocationPositionError) => {
      if(signal.aborted)return;
      finding=false;
      if(error.code===1){sensor('Browser permission denied');stop('Location permission denied');return;}
      if(error.code===3)coarseFallback=true;
      const detail=error.code===3?'Browser sensor timed out (15s); retrying':error.code===2?'Browser position unavailable; retrying':'Browser sensor error; retrying';
      sensor(detail);if(!latest||reasonFor(latest.capturedAt))setMessage(detail);
    };

    // Request a real measurement even while stationary, without falsifying timestamps.
    const requestFreshFix = () => {
      if (signal.aborted || requestingFresh) return;
      requestingFresh = true;
      try{
        navigator.geolocation.getCurrentPosition(position => {
          requestingFresh = false;
          onPosition(position);
        }, error => {
          requestingFresh = false;
          onPositionError(error);
        }, coarseFallback?{...options,enableHighAccuracy:false}:options);
      }catch{
        requestingFresh=false;finding=false;sensor('Browser location request failed');setMessage('Browser location request failed');
      }
    };

    const send = async () => {
      const fix = latest;
      const reason=fix?reasonFor(fix.capturedAt):null;
      if(reason)onPreview?.(null);
      if (!fix || reason || Date.now()+serverOffset-fix.capturedAt >= GPS_STALE_MS / 2 ||
          (fix.capturedAt <= sentAt && sentAt !== 0 && Date.now()+serverOffset-fix.capturedAt >= GPS_INTERVAL_MS) ||
          fix.capturedAt===rejectedAt) requestFreshFix();
      try {
        if (fix && !reason && fix.capturedAt > sentAt && fix.capturedAt!==rejectedAt) {
          hasUploadAttempt=true;update({server:'Uploading sensor measurement'});
          await request('/api/gps', { method: 'POST', body: { tripId, ...fix } });
          sentAt = fix.capturedAt;rejectedAt=undefined;
          update({server:'Location update accepted (HTTP 200)'});
          if (!signal.aborted) setMessage('Sharing live location');
        } else {
          await checkTrip();
          if (!signal.aborted) {
            if(!hasUploadAttempt)update({server:'Trip authorized; waiting for a valid sensor reading'});
            if (reason){sensor(reason);setMessage(reason);}
            else if(finding)setMessage('Waiting for a GPS fix (no browser callback yet)');
            else if(!fix)setMessage('Waiting for device location · retrying');
          }
        }
      } catch (error) {
        if (error instanceof ApiResponseError && [400,422].includes(error.status) && !signal.aborted && fix) {
          // Reject only this exact capture, not all subsequent timestamps.
          rejectedAt=fix.capturedAt;
          const label=(error.code&&rejectionLabels[error.code])||'sensor reading rejected';
          update({server:`HTTP ${error.status} · ${label}`});
          setMessage('GPS fix rejected; requesting a new measurement');
          requestFreshFix();
        } else reportError(error);
      } finally {
        if (!signal.aborted) timer = setTimeout(send, GPS_INTERVAL_MS);
      }
    };

    const start = async () => {
      try {
        await checkTrip();
        if (signal.aborted) return;
        update({server:'Trip authorized; awaiting sensor'});
        if (!window.isSecureContext) {
          sensor('Insecure browser context');stop('Phone GPS requires HTTPS. Open the secure CampBus address or localhost.');return;
        }
        if (!navigator.geolocation) {
          sensor('Browser does not provide Geolocation');stop('GPS location is unavailable in this browser');return;
        }
        sensor('Waiting for browser callback');setMessage('Waiting for location permission and a GPS fix');
        watch = navigator.geolocation.watchPosition(onPosition, onPositionError, options);
        requestFreshFix();
        timer = setTimeout(send, GPS_INTERVAL_MS);
      } catch (error) {
        reportError(error);
        if (!signal.aborted) setSharing(false);
      }
    };

    void start();
    return () => {
      controller.abort();
      onPreview?.(null);
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      clearTimeout(timer);
    };
  }, [sharing, tripId, onPreview]);

  return (
    <section className="glass rounded-2xl p-4">
      <h2 className="font-bold">Driver location sharing</h2>
      <p role="status" className="text-sm mt-2">{message}</p>
      <details className="mt-2 text-xs text-gray-600"><summary className="cursor-pointer font-medium">Location troubleshooting</summary><dl className="text-xs text-gray-500 mt-2 space-y-1" aria-label="GPS diagnostic">
        <div><dt className="inline font-semibold">Sensor: </dt><dd className="inline">{diagnostic.sensor}</dd></div>
        <div><dt className="inline font-semibold">Server: </dt><dd className="inline">{diagnostic.server}</dd></div>
        <div><dt className="inline font-semibold">Clock: </dt><dd className="inline">{diagnostic.clock}</dd></div>
      </dl>
      <p className="text-xs text-gray-600 mt-2">On a phone, browser GPS requires a secure HTTPS address. A local Wi-Fi HTTP address will not share GPS.</p></details>
      <button type="button" className="btn-primary mt-3" onClick={() => {
        onPreview?.(null);
        setDiagnostic(initialDiagnostic);
        setMessage(sharing ? 'Location sharing is off' : 'Checking trip authorization');
        setSharing(!sharing);
      }}>
        {sharing ? 'Stop location sharing' : 'Share location'}
      </button>
    </section>
  );
}
