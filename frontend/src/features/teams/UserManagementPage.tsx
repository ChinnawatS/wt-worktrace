import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usersApi, type TeamUser } from '../../api/axiosClient';
import Icon from '../../components/common/Icon';
import Avatar from '../../components/common/Avatar';
import BackdropDialog from '../../components/common/BackdropDialog';
import { useAuth } from '../../store/authStore';
import type { UserRole } from '../../types';
import UserTeamEditor from './UserTeamEditor';

export default function UserManagementPage() {
  const { t } = useTranslation();
  const { user: actor } = useAuth();
  const [users, setUsers] = useState<TeamUser[]>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<{ id: number; action: 'teams' | 'detail' }>();
  const [roleError, setRoleError] = useState(false);
  const [teamSaving, setTeamSaving] = useState(false);
  const userDialog = useRef<HTMLDialogElement>(null);
  const selectedUser = users?.find(({ id }) => id === selected?.id);
  const query = search.trim().toLowerCase();
  const matches = users?.filter((user) =>
    [user.name, user.email, user.member_team_name, user.led_team_name]
      .some((value) => value?.toLowerCase().includes(query)),
  ) ?? [];

  useEffect(() => {
    let active = true;
    usersApi.list().then((items) => { if (active) setUsers(items); })
      .catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);

  async function changeRole(user: TeamUser, role: UserRole) {
    if (!window.confirm(t('roles.confirm_change', { name: user.name || user.email, role: t(`roles.${role}`) }))) return;
    setSaving(true);
    setRoleError(false);
    try {
      await usersApi.updateRole(user.id, role);
      setUsers((items) => items?.map((item) => item.id === user.id ? { ...item, role } : item));
    } catch {
      setRoleError(true);
    } finally {
      setSaving(false);
    }
  }

  function openUser(user: TeamUser, action: 'teams' | 'detail') {
    setSelected({ id: user.id, action });
    setRoleError(false);
    userDialog.current?.showModal();
  }

  return (
    <>
      <h1 className="page-title">{t('nav.user_management')}</h1>
      {error && <p className="team-error" role="alert">{t('users.load_error')}</p>}
      {!users && !error && <p role="status">{t('teams.loading')}</p>}
      {users && (
        <>
          <div className="toolbar">
            <input type="search" aria-label={t('users.search')} placeholder={t('users.search')}
                   value={search} onChange={(event) => setSearch(event.target.value)} />
            <span className="muted" role="status">{t('users.count', { shown: matches.length, total: users.length })}</span>
          </div>
          <div className="surface table-scroll">
            <table className="user-table" aria-label={t('nav.user_management')}>
              <thead><tr>
                <th scope="col">{t('users.name')}</th>
                <th scope="col">{t('users.email')}</th>
                <th scope="col" className="user-actions">{t('users.actions')}</th>
              </tr></thead>
              <tbody>
                {matches.map((user) => (
                  <tr key={user.id}>
                    <th scope="row">{user.name || '—'}</th>
                    <td>{user.email}</td>
                    <td className="user-actions">
                      <button type="button" className="user-action-button" aria-haspopup="dialog"
                              aria-label={t('users.open_detail', { name: user.name || user.email })}
                              title={t('users.detail')} onClick={() => openUser(user, 'detail')}>
                        <Icon name="eye" />
                      </button>
                      <button type="button" className="user-action-button" aria-haspopup="dialog"
                              aria-label={t('users.open_teams', { name: user.name || user.email })}
                              title={t('teams.list')} onClick={() => openUser(user, 'teams')}>
                        <Icon name="manageTeam" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!matches.length && <tr><td colSpan={3} className="empty">{t('users.no_results')}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      <BackdropDialog ref={userDialog} className="dialog team-create-dialog user-detail-dialog" aria-labelledby="user-detail-heading"
                      dismissible={!saving && !teamSaving}
                      onCancel={(event) => { if (saving || teamSaving) event.preventDefault(); }}
                      onClose={() => setSelected(undefined)}>
        {selected && selectedUser && (
          <>
            <div className="user-detail-identity">
              <Avatar key={selectedUser.id} profile={selectedUser} />
              <div>
                <h2 id="user-detail-heading">{selectedUser.name || selectedUser.email}</h2>
                {selectedUser.name && <span className="muted">{selectedUser.email}</span>}
              </div>
            </div>
            {selected.action === 'teams' ? (
              <UserTeamEditor key={selectedUser.id} user={selectedUser} onBusy={setTeamSaving}
                              onSaved={setUsers} onClose={() => userDialog.current?.close()} />
            ) : (
              <>
                {roleError && <p className="team-error" role="alert">{t('roles.update_error')}</p>}
                <label className="team-field user-detail-fields">
                  {t('roles.label')}
                  <select value={selectedUser.role} disabled={saving || actor?.id === selectedUser.id || !selectedUser.email_verified}
                          onChange={(event) => void changeRole(selectedUser, event.target.value as UserRole)}>
                    <option value="user">{t('roles.user')}</option>
                    <option value="admin">{t('roles.admin')}</option>
                  </select>
                </label>
                <div className="dialog-actions">
                  <button type="button" disabled={saving} onClick={() => userDialog.current?.close()}>{t('users.close')}</button>
                </div>
              </>
            )}
          </>
        )}
      </BackdropDialog>
    </>
  );
}
