import { useTranslation } from 'react-i18next';
import PreferenceDropdown from './PreferenceDropdown';

const languages = [
  { value: 'th', lang: 'th', label: 'ไทย', icon: <span className="flag flag-th" aria-hidden="true" /> },
  { value: 'en', lang: 'en', label: 'English', icon: <span className="flag flag-en" aria-hidden="true" /> },
] as const;

export default function LangSwitch() {
  const { i18n, t } = useTranslation();
  const language = i18n.resolvedLanguage === 'en' ? 'en' : 'th';

  function changeLanguage(code: typeof languages[number]['value']) {
    void i18n.changeLanguage(code);
    localStorage.setItem('wt_lang', code);
    document.documentElement.lang = code;
  }

  return <PreferenceDropdown label={t('language')} value={language} options={languages} onChange={changeLanguage} />;
}
