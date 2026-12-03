import { createContext, useContext, useState, type ReactNode } from 'react';
import { setToken, getToken } from '../api/client';
import type { User } from '../types';

function decodeJwt(token: string): User | null {
  try {
    const payload = token.split('.')[1];
    const json = decodeURIComponent(escape(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))));
    return JSON.parse(json) as User;
  } catch { return null; }
}

interface AuthContextValue {
  user: User | null;
  authed: boolean;
  login: (token: string) => void;
  logout: () => void;
}

const AuthCtx = createContext<AuthContextValue | null>(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthCtx) as AuthContextValue;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem('wt_user') || 'null'); } catch { return null; }
  });
  const authed = !!getToken() && !!user;

  const login = (token: string) => {
    setToken(token);
    const u = decodeJwt(token);
    localStorage.setItem('wt_user', JSON.stringify(u));
    setUser(u);
  };
  const logout = () => {
    setToken(null);
    localStorage.removeItem('wt_user');
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, authed, login, logout }}>{children}</AuthCtx.Provider>;
}
