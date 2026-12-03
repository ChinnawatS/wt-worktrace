import { createContext, useContext, useState } from 'react';
import { setToken, getToken } from '../api/client.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('wt_user') || 'null'); } catch { return null; }
  });
  const authed = !!getToken() && !!user;

  const login = (token, u) => {
    setToken(token);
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
