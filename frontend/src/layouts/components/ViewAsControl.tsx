import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { usersApi, type TeamUser } from '../../api/axiosClient';
import Icon from '../../components/common/Icon';
import BackdropDialog from '../../components/common/BackdropDialog';
import { useAuth } from '../../store/authStore';

export default function ViewAsControl() {
  const { t } = useTranslation();
  const { canManage, user, viewingAs, viewAs } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [users, setUsers] = useState<TeamUser[]>();
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function open() {
    setTarget('');
    setError('');
    setUsers(undefined);
    dialog.current?.showModal();
    usersApi.list().then(setUsers).catch(() => setError(t('users.load_error')));
  }

  async function switchUser(userId: number | null) {
    setBusy(true);
    setError('');
    try {
      await viewAs(userId);
      dialog.current?.close();
    } catch {
      setError(t('roles.view_error'));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (target) void switchUser(Number(target));
  }

  if (viewingAs) {
    return (
      <button type="button" className="view-as-button" aria-label={t('roles.exit_view')} title={error || t('roles.exit_view')}
              disabled={busy} onClick={() => void switchUser(null)}>
        <Icon name="profile" /><span>{t('roles.exit_view')}</span>
      </button>
    );
  }
  if (!canManage) return null;

  return (
    <>
      <button type="button" className="view-as-button" aria-label={t('roles.view_as')} title={t('roles.view_as')}
              aria-haspopup="dialog" onClick={open}>
        <Icon name="profile" /><span>{t('roles.view_as')}</span>
      </button>
      <BackdropDialog className="dialog team-create-dialog" ref={dialog} aria-labelledby="view-as-heading"
                      dismissible={!busy} onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <h2 id="view-as-heading">{t('roles.view_as')}</h2>
        <p className="muted">{t('roles.read_only')}</p>
        {error && <p className="team-error" role="alert">{error}</p>}
        <form className="team-form" onSubmit={submit}>
          <label className="team-field">
            {t('users.name')}
            <select value={target} onChange={(event) => setTarget(event.target.value)} required disabled={!users || busy}>
              <option value="">{t('roles.select_user')}</option>
              {users?.filter((person) => person.id !== user?.id).map((person) => (
                <option key={person.id} value={person.id}>{person.name ? `${person.name} · ${person.email}` : person.email}</option>
              ))}
            </select>
          </label>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>{t('cancel')}</button>
            <button type="submit" className="primary" disabled={busy || !target}>{t('roles.view_as')}</button>
          </div>
        </form>
      </BackdropDialog>
    </>
  );
}
