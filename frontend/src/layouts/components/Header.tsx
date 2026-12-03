import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import LangSwitch from '../../components/common/LangSwitch';
import ThemeSelect from '../../components/common/ThemeSelect';
import Icon from '../../components/common/Icon';
import AccountMenu from './AccountMenu';
import ViewAsControl from './ViewAsControl';
import { menu } from '../config/menuConfig';

export default function Header({ sidebarExpanded, drawerMode, onToggleSidebar }: {
  sidebarExpanded: boolean; drawerMode: boolean; onToggleSidebar: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const item = menu.find(({ to }) => to === pathname);
  const toggleLabel = t(drawerMode
    ? (sidebarExpanded ? 'drawer_close' : 'drawer_open')
    : (sidebarExpanded ? 'sidebar_collapse' : 'sidebar_expand'));
  return (
    <header className="topbar">
      <button type="button" className="icon-button" aria-label={toggleLabel} title={toggleLabel}
              aria-controls={drawerMode ? 'workspace-drawer' : 'workspace-sidebar'}
              aria-haspopup={drawerMode ? 'dialog' : undefined} aria-expanded={sidebarExpanded} onClick={onToggleSidebar}>
        <Icon name={drawerMode ? 'menu' : 'panel'} />
      </button>
      <span className="topbar-section">{item && t(item.labelKey)}</span>
      <ViewAsControl />
      <ThemeSelect compact />
      <LangSwitch />
      <AccountMenu />
    </header>
  );
}
