import { useTranslation } from 'react-i18next';

export default function LoginPage() {
  const { t } = useTranslation();
  // flow B: เด้งไป backend -> Google consent -> callback
  const login = () => { window.location.href = '/api/auth/google/login'; };
  return (
    <div className="login">
      <div className="login-card">
        <h1>WT Worktrace</h1>
        <h2>{t('login_title')}</h2>
        <p>{t('login_subtitle')}</p>
        <button className="gbtn" onClick={login}>
          <span className="g">G</span> Sign in with Google
        </button>
      </div>
    </div>
  );
}
