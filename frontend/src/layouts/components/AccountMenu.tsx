import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Avatar from '../../components/common/Avatar';
import Icon from '../../components/common/Icon';
import { useAuth } from '../../store/authStore';

export default function AccountMenu() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const name = user?.name?.trim();

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="preference-dropdown account-menu"
         onBlur={(event) => {
           if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
         }}
         onKeyDown={(event) => {
           if (event.key === 'Escape' && open) {
             event.preventDefault();
             close();
           }
         }}>
      <button type="button" className="account-trigger" ref={trigger} aria-label={t('account_menu')}
              aria-expanded={open} aria-controls={id} onClick={() => {
                trigger.current?.focus();
                setOpen(!open);
              }}>
        <Avatar />
      </button>
      <div className="preference-options account-options" id={id} role="group" aria-label={t('account_menu')} aria-hidden={!open}>
        <div className="account-identity">
          <Avatar />
          <div>
            <strong>{name || user?.email}</strong>
            {name && <div className="muted">{user?.email}</div>}
          </div>
        </div>
        <Link to="/settings/profile" className="account-action" tabIndex={open ? 0 : -1} onClick={close}>
          <Icon name="profile" /> {t('nav.profile')}
        </Link>
        <button type="button" className="account-action account-signout" tabIndex={open ? 0 : -1} onClick={logout}>
          <Icon name="power" /> {t('logout')}
        </button>
      </div>
    </div>
  );
}
