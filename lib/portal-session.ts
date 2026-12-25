// Serialize browser requests that set/clear the HttpOnly portal cookie. An older
// Firebase observer request may never finish after an explicit new-login/logout clear.
let sessionQueue: Promise<unknown> = Promise.resolve();
type PortalRole = 'student' | 'driver' | 'admin' | 'parent';
let transition: 'signin' | 'signout' | undefined;

export function beginPortalSignIn(_role: PortalRole) { transition = 'signin'; }
export function finishPortalSignIn() { if (transition === 'signin') transition = undefined; }
export function beginPortalSignOut() { transition = 'signout'; }
export function finishPortalSignOut() { if (transition === 'signout') transition = undefined; }
export function portalTransitionInProgress() { return transition !== undefined; }

function enqueueSessionRequest(request: () => Promise<Response>): Promise<Response> {
  async function acrossTabs(){
    // Local Firebase persistence and the HttpOnly cookie are shared by tabs.
    // Serialize session-changing requests across documents as well as within a tab.
    if(typeof navigator !== 'undefined'&&navigator.locks){
      const abort=new AbortController();
      const deadline=setTimeout(()=>abort.abort(),16000);
      try{return await navigator.locks.request('campbus-portal-cookie',{signal:abort.signal},async()=>request());}
      finally{clearTimeout(deadline);}
    }
    return request(); // Server-side identity check still protects older Safari versions.
  }
  const next = sessionQueue.then(acrossTabs, acrossTabs);
  sessionQueue = next.then(() => undefined, () => undefined);
  return next;
}

async function sessionFetch(url:string, options:RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try { return await fetch(url, {...options, signal:controller.signal}); }
  finally { clearTimeout(timer); }
}
export function verifyPortalSession(token: string, expectedRole?: PortalRole): Promise<Response> {
  return enqueueSessionRequest(() => sessionFetch('/api/auth/verify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin', body: JSON.stringify({ token, ...(expectedRole ? { expectedRole } : { refreshOnly:true }) }),
  }));
}

export function clearPortalSession(token?: string | null): Promise<Response> {
  return enqueueSessionRequest(() => sessionFetch('/api/auth/logout', {
    method: 'POST', credentials: 'same-origin',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }));
}

export function readPortalSession(): Promise<Response> {
  return enqueueSessionRequest(() => sessionFetch('/api/auth/verify', {
    method: 'GET', credentials: 'same-origin', cache: 'no-store',
  }));
}
