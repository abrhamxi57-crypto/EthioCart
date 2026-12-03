import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { api, registerAuthTokenGetter } from '../lib/api';

export interface AppUserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: AppUserProfile | null;
  loading: boolean;
  authError: string | null;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Sign-in blocked: "${host}" is not in Firebase Authentication's Authorized Domains list.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }
  const apiMsg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
  if (apiMsg) return apiMsg;
  if (err instanceof Error && err.message) return err.message;
  return 'Google sign-in failed. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncProfile = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      setProfile(null);
      return;
    }
    try {
      const { data } = await api.get('/me');
      setProfile(data.user || null);
      setAuthError(null);
    } catch (err) {
      console.error('Failed to sync user profile with backend:', err);
      setProfile(null);
      setAuthError(formatAuthError(err));
    }
  }, []);

  useEffect(() => {
    registerAuthTokenGetter(async () => {
      const current = auth.currentUser;
      if (!current) return null;
      try {
        return await current.getIdToken();
      } catch {
        return null;
      }
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncProfile(user);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [syncProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(result.user);
      await syncProfile(result.user);
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthError(formatAuthError(err));
    }
  }, [syncProfile]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setProfile(null);
    setAuthError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await syncProfile(auth.currentUser);
  }, [syncProfile]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const isAdmin = profile?.role === 'ADMIN' || profile?.role === 'MODEL_OPERATOR';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        authError,
        isAdmin,
        signInWithGoogle,
        logout,
        refreshProfile,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
