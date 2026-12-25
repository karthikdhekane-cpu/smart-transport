'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { auth } from './firebase';
import { User, onIdTokenChanged } from 'firebase/auth';

type Role = 'student' | 'driver' | 'admin' | 'parent';

type AuthContextType = {
  currentUser: User | null;
  loading: boolean;
  idToken: string | null;
  role: Role | null;
  roleLoaded: boolean;
  refreshIdToken: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let generation = 0;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const current = ++generation;
      setCurrentUser(null);
      setLoading(true);
      setIdToken(null);
      setRole(null);
      setRoleLoaded(false);
      try {
        if (!user) {
          await fetch('/api/auth/logout', { method: 'POST' });
          return;
        }
        const token = await user.getIdToken();
        if (current !== generation) return;
        const response = await fetch('/api/auth/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        if (!response.ok || current !== generation) return;
        const { role } = await response.json() as { role: Role };
        if (current !== generation) return;
        setCurrentUser(user);
        setIdToken(token);
        setRole(role);
      } catch {
        // Remain unauthorized when the session cannot be verified.
      } finally {
        if (current === generation) {
          setRoleLoaded(true);
          setLoading(false);
        }
      }
    });
    return () => {
      generation++;
      unsubscribe();
    };
  }, []);

  const refreshIdToken = async () => {
    if (currentUser) await currentUser.getIdToken(true);
  };

  return (
    <AuthContext.Provider value={{ currentUser, loading, idToken, role, roleLoaded, refreshIdToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Hook to check if user has access to a role
export function useRoleAccess(targetRole: Role): {
  hasAccess: boolean;
  loading: boolean;
  role: Role | null;
} {
  const { role, roleLoaded } = useAuth();

  return {
    hasAccess: role === targetRole,
    loading: !roleLoaded,
    role,
  };
}

// Hook to check if user is authenticated
export function useIsAuthenticated(): boolean {
  const { currentUser, loading } = useAuth();
  return !loading && currentUser !== null;
}
