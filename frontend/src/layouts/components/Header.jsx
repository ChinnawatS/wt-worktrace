import { useTranslation } from 'react-i18next';
import { useAuth } from '../../store/authStore.jsx';
import LangSwitch from '../../components/common/LangSwitch.jsx';

export default function Header() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  return (
    <header className="topbar">
      <div className="spacer" />
      <LangSwitch />
      <span className="user">{user?.name}</span>
      <button onClick={logout}>{t('logout')}</button>
    </header>
  );
}
