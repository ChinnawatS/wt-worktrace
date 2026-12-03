import { useTranslation } from 'react-i18next';

export default function LangSwitch() {
  const { i18n } = useTranslation();
  const set = (lng: string) => { i18n.changeLanguage(lng); localStorage.setItem('wt_lang', lng); };
  return (
    <div className="lang">
      <button className={i18n.language === 'th' ? 'on' : ''} onClick={() => set('th')}>TH</button>
      <button className={i18n.language === 'en' ? 'on' : ''} onClick={() => set('en')}>EN</button>
    </div>
  );
}
