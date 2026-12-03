import { useTranslation } from 'react-i18next';
import { setThemePreference, themeOptions, useThemePreference } from '../../store/themePreference';
import Icon from './Icon';
import PreferenceDropdown from './PreferenceDropdown';

const themeIcons = { light: 'sun', dark: 'moon', system: 'monitor' } as const;

export default function ThemeSelect({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const theme = useThemePreference();
  const options = themeOptions.map((value) => ({
    value,
    label: t(`appearance.${value}`),
    icon: <Icon name={themeIcons[value]} />,
  }));

  return (
    <PreferenceDropdown label={t('appearance.label')} value={theme}
                        options={options} onChange={setThemePreference} compact={compact} />
  );
}
