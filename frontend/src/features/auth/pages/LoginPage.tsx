import { useTranslation } from 'react-i18next';
import LangSwitch from '../../../components/common/LangSwitch';
import { apiUrl } from '../../../api/axiosClient';

export default function LoginPage() {
  const { t } = useTranslation();
  // flow B: เด้งไป backend -> Google consent -> callback
  const login = () => { window.location.assign(apiUrl('/auth/google/login')); };
  return (
    <div className="login">
      <div className="login-language"><LangSwitch /></div>
      <div className="login-card">
        <img className="login-logo" src={`${import.meta.env.BASE_URL}brand/logo-stacked.svg`} alt="WorkTrace" />
        <h2>{t('login_title')}</h2>
        <p>{t('login_subtitle')}</p>
        <button className="gbtn" onClick={login}>
          <span className="g" aria-hidden="true">G</span> {t('login_google')}
        </button>
      </div>
    </div>
  );
}
