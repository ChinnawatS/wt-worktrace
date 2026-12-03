import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { menu } from '../config/menuConfig';
import Icon from '../../components/common/Icon';
import { useAuth } from '../../store/authStore';

export default function Sidebar({ collapsed, onNavigate, closeButton }: {
  collapsed: boolean; onNavigate?: () => void; closeButton?: ReactNode;
}) {
  const { t } = useTranslation();
  const { canManage, logout } = useAuth();
  const logoutLabel = t('logout');
  const portals = [
    { label: t('roles.user_portal'), links: menu.filter((item) => !item.admin) },
    ...(canManage ? [{ label: t('roles.administrator'), links: menu.filter((item) => item.admin) }] : []),
  ];

  return (
    <aside className="sidebar" id="workspace-sidebar">
      <div className="sidebar-heading">
        <NavLink className="brand" to="/dashboard" aria-label="WorkTrace" onClick={onNavigate}>
          <img src={`${import.meta.env.BASE_URL}brand/logo-symbol.svg`} alt="" />
          <span>WorkTrace</span>
        </NavLink>
        {closeButton}
      </div>
      <nav aria-label={t('workspace_navigation')}>
        {portals.map(({ label, links }) => (
          <section className="sidebar-portal" key={label} aria-label={label}>
            <h2>{label}</h2>
            {links.map((item) => (
              <NavLink key={item.to} to={item.to} end aria-label={t(item.labelKey)} title={collapsed ? t(item.labelKey) : undefined}
                       className={({ isActive }) => (isActive ? 'active' : '')} onClick={onNavigate}>
                <Icon name={item.icon} /><span>{t(item.labelKey)}</span>
              </NavLink>
            ))}
          </section>
        ))}
        <div className="sidebar-footer">
          <button type="button" className="signout" onClick={logout} aria-label={logoutLabel}
                  title={collapsed ? logoutLabel : undefined}>
            <Icon name="power" /><span>{logoutLabel}</span>
          </button>
        </div>
      </nav>
    </aside>
  );
}
