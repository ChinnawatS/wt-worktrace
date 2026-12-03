import { useTranslation } from 'react-i18next';
import Avatar from '../../components/common/Avatar';
import LangSwitch from '../../components/common/LangSwitch';
import ThemeSelect from '../../components/common/ThemeSelect';
import { useAuth } from '../../store/authStore';

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <>
      <h1 className="page-title">{t('nav.profile')}</h1>
      <div className="settings-grid">
        <section className="surface settings-card">
          <h2>{t('profile.account')}</h2>
          <div className="profile-identity">
            <Avatar />
            <div>
              <strong>{user?.name || user?.email}</strong>
              {user?.name && <div className="muted">{user.email}</div>}
            </div>
          </div>
          <p className="muted">{t('profile.managed_by_google')}</p>
        </section>
        <section className="surface settings-card">
          <h2>{t('profile.preferences')}</h2>
          <div className="settings-row">
            <span>{t('language')}</span>
            <LangSwitch />
          </div>
          <div className="settings-row">
            <span>{t('appearance.label')}</span>
            <ThemeSelect />
          </div>
        </section>
      </div>
    </>
  );
}
