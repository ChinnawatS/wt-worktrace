import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { menu } from '../config/menuConfig';

export default function Sidebar() {
  const { t } = useTranslation();
  return (
    <aside className="sidebar">
      <div className="brand">WT Worktrace</div>
      <nav>
        {menu.map((m) => (
          <NavLink key={m.to} to={m.to} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="ic">{m.icon}</span><span>{t(m.labelKey)}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
