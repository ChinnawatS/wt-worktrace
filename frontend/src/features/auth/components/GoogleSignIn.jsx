import { useEffect, useRef } from 'react';
import { useAuth } from '../../../store/authStore.jsx';
import { authApi } from '../../../api/auth.api.js';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function GoogleSignIn() {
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
            const { token, user } = await authApi.loginGoogle(credential);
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
