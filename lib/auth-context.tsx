'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { auth } from './firebase';
import { readPortalSession, portalTransitionInProgress, verifyPortalSession } from './portal-session';
import { User, onIdTokenChanged } from 'firebase/auth';

type Role = 'student' | 'driver' | 'admin' | 'parent';
type AuthSnapshot = {
  currentUser: User | null;
  loading: boolean;
  idToken: string | null;
  role: Role | null;
  displayName: string | null;
  roleLoaded: boolean;
  authError: string | null;
};
type AuthContextType = AuthSnapshot & {
  refreshIdToken: () => Promise<void>;
  retryVerification: () => void;
};
const pending:AuthSnapshot = {currentUser:null,loading:true,idToken:null,role:null,displayName:null,roleLoaded:false,authError:null};
const signedOut:AuthSnapshot = {...pending,loading:false,roleLoaded:true};
const AuthContext = createContext<AuthContextType | undefined>(undefined);
const wait = (ms:number) => new Promise<void>(resolve=>setTimeout(resolve,ms));

export function AuthProvider({ children }: { children: ReactNode }) {
  const [snapshot,setSnapshot] = useState<AuthSnapshot>(pending);
  const [revision,setRevision] = useState(0);

  useEffect(() => {
    let generation = 0;
    let stopped = false;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const current = ++generation;
      const valid = () => !stopped && current === generation && !portalTransitionInProgress();
      // Explicit login/logout owns cookie writes until navigation. Do not enqueue
      // a redundant observer request or clear a newer session during that handoff.
      if (!valid()) return;
      setSnapshot(pending);
      try {
        await auth.authStateReady();
        if (!valid()) return;
        if (!user) {
          if (auth.currentUser) return; // A new persisted identity took over.
          // A null observer from another open tab must never clear the shared cookie.
          // A confirmed valid cookie with no local SDK identity is a hydration
          // problem, not a logout; do not expose the portal without both.
          for(let attempt=0;attempt<3;attempt++){
            if(!valid()||auth.currentUser)return;
            try{
              const session=await readPortalSession();
              if(!valid()||auth.currentUser)return;
              if(session.status===401||session.status===403){setSnapshot(signedOut);return;}
            }catch{/* Temporary connection problem; retry below. */}
            if(attempt<2) await wait(350*(attempt+1));
          }
          if(valid()&&!auth.currentUser){
            console.warn('CampBus auth: local-identity-unavailable');
            setSnapshot({...pending,loading:false,authError:'CampBus could not restore the browser identity. Retry verification or sign in again.'});
          }
          return;
        }
        for (let attempt=0;attempt<3;attempt++) {
          if (!valid() || auth.currentUser?.uid !== user.uid) return;
          try {
            const token = await user.getIdToken();
            if (!valid() || auth.currentUser?.uid !== user.uid) return;
            const response = await verifyPortalSession(token);
            if (!valid() || auth.currentUser?.uid !== user.uid) return;
            if (response.ok) {
              const { uid, role, name } = await response.json() as {uid:string;role:Role;name?:string|null};
              if (!valid() || auth.currentUser?.uid !== user.uid) return;
              if (uid !== user.uid || !['student','driver','admin','parent'].includes(role)) {
                setSnapshot(signedOut);
                return;
              }
              setSnapshot({currentUser:user,idToken:token,role,displayName:name||user.displayName||null,roleLoaded:true,loading:false,authError:null});
              return;
            }
            if(response.status===403||response.status===401){
              console.warn('CampBus auth: identity-denied-' + response.status);
              setSnapshot(signedOut); return;
            }
            if(response.status===409&&attempt===2){
              console.warn('CampBus auth: cookie-identity-mismatch');
              setSnapshot({...pending,loading:false,authError:'The browser session changed or expired. Sign in again to this portal.'});
              return;
            }
            // Firebase getIdToken refreshes an expired credential automatically; a transient service failure
            // stays in verification rather than kicking a valid user to Sign In.
          } catch {
            if (!valid() || auth.currentUser?.uid !== user.uid) return;
          }
          if (attempt<2) await wait(300*(attempt+1));
        }
      } catch { /* A failed persistence/verification is not a confirmed sign-out. */ }
      if (valid()) setSnapshot({...pending,loading:false,authError:'CampBus could not verify the session right now. Please retry verification.'});
    });
    return () => { stopped=true; generation++; unsubscribe(); };
  }, [revision]);

  const refreshIdToken = async () => {
    if (snapshot.currentUser) await snapshot.currentUser.getIdToken(true);
  };
  const retryVerification = () => setRevision(value=>value+1);
  return (
    <AuthContext.Provider value={{ ...snapshot, refreshIdToken, retryVerification }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
export function useRoleAccess(targetRole: Role): {hasAccess:boolean;loading:boolean;role:Role|null} {
  const {role,roleLoaded}=useAuth();
  return {hasAccess:role===targetRole,loading:!roleLoaded,role};
}
export function useIsAuthenticated(): boolean {
  const {currentUser,loading}=useAuth();
  return !loading && currentUser!==null;
}
