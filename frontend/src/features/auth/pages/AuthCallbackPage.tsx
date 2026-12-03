import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../store/authStore';

export default function AuthCallbackPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const err = params.get('error');
    if (token) {
      login(token);
      navigate('/dashboard', { replace: true });
    } else {
      setError(err || 'login failed');
    }
  }, [login, navigate]);

  return (
    <div className="login">
      <div className="login-card">
        {error ? (
          <>
            <h2>เข้าสู่ระบบไม่สำเร็จ</h2>
            <p style={{ color: 'crimson' }}>{error}</p>
            <button className="primary" onClick={() => navigate('/login', { replace: true })}>ลองใหม่</button>
          </>
        ) : <p>กำลังเข้าสู่ระบบ…</p>}
      </div>
    </div>
  );
}
