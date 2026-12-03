import { useTranslation } from 'react-i18next';
import GoogleSignIn from '../components/GoogleSignIn.jsx';

export default function LoginPage() {
  const { t } = useTranslation();
  return (
    <div className="login">
      <div className="login-card">
        <h1>WT Worktrace</h1>
        <h2>{t('login_title')}</h2>
        <p>{t('login_subtitle')}</p>
        <GoogleSignIn />
      </div>
    </div>
  );
}
