import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, setToken, getToken } from './api.js';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('wt_user') || 'null'); } catch { return null; }
  });
  const authed = !!getToken() && !!user;

  function login(token, u) {
    setToken(token);
    localStorage.setItem('wt_user', JSON.stringify(u));
    setUser(u);
  }
  function logout() {
    setToken(null);
    localStorage.removeItem('wt_user');
    setUser(null);
  }

  return (
    <AuthCtx.Provider value={{ user, authed, login, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}

// Google Identity Services sign-in button
export function GoogleSignIn() {
  const { login } = useAuth();
  const ref = useRef(null);

  useEffect(() => {
    if (!CLIENT_ID) return;
    const render = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          try {
            const { token, user } = await api.loginGoogle(credential);
            login(token, user);
          } catch (e) { alert('Login failed: ' + e.message); }
        },
      });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', text: 'signin_with' });
    };
    if (window.google?.accounts?.id) render();
    else {
      const t = setInterval(() => { if (window.google?.accounts?.id) { clearInterval(t); render(); } }, 200);
      return () => clearInterval(t);
    }
  }, [login]);

  if (!CLIENT_ID) return <p style={{ color: 'crimson' }}>ยังไม่ได้ตั้ง VITE_GOOGLE_CLIENT_ID ใน frontend/.env</p>;
  return <div ref={ref} />;
}
