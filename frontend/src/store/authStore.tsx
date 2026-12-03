import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi, type AuthSession } from '../api/axiosClient';
import { clearSession, getToken, getViewedUserId, setToken, setViewedUserId } from './authSession';
import type { SessionUser } from '../types';

interface AuthContextValue {
  user: SessionUser | null;
  canManage: boolean;
  viewingAs: boolean;
  authed: boolean;
  checking: boolean;
  sessionFailed: boolean;
  viewAs: (userId: number | null) => Promise<void>;
  login: (token: string) => void;
  logout: () => void;
}

const AuthCtx = createContext<AuthContextValue | null>(null);
export const useAuth = () => useContext(AuthCtx) as AuthContextValue;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setSessionToken] = useState(getToken);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checking, setChecking] = useState(Boolean(token));
  const [sessionFailed, setSessionFailed] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const target = getViewedUserId();

    async function restore() {
      try {
        let current: AuthSession;
        try {
          current = await authApi.session(target);
        } catch (error) {
          const status = (error as { response?: { status?: number } }).response?.status;
          if (!active || target === null || (status !== 403 && status !== 404)) throw error;
          setViewedUserId(null);
          current = await authApi.session(null);
        }
        if (active) setSession(current);
      } catch {
        if (active) setSessionFailed(true);
      } finally {
        if (active) setChecking(false);
      }
    }

    void restore();
    return () => { active = false; };
  }, [token]);

  async function viewAs(userId: number | null) {
    const current = await authApi.session(userId);
    if (!token || token !== getToken()) return;
    setViewedUserId(current.user.id === current.actor.id ? null : current.user.id);
    setSession(current);
  }

  function login(newToken: string) {
    setViewedUserId(null);
    setToken(newToken);
    setChecking(true);
    setSessionFailed(false);
    setSessionToken(newToken);
  }

  function logout() {
    clearSession();
    setSessionToken(null);
    setSession(null);
    setSessionFailed(false);
    setChecking(false);
  }

  const viewingAs = !!session && session.actor.id !== session.user.id;
  const canManage = session?.actor.role === 'admin' && !viewingAs;
  const user = session?.user ?? null;

  return (
    <AuthCtx.Provider value={{
      user, canManage, viewingAs, authed: !!token && !!user, checking, sessionFailed, viewAs, login, logout,
    }}>
      {children}
    </AuthCtx.Provider>
  );
}
