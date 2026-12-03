import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { teamsApi, type Team, type TeamManagementData, type UserHierarchyInput, type TeamUser } from '../../api/axiosClient';
import Icon from '../../components/common/Icon';

interface EditorProps {
  user: TeamUser;
  onSaved: (users: TeamUser[]) => void;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}

export default function UserTeamEditor({ user, onSaved, onBusy, onClose }: EditorProps) {
  const { t } = useTranslation();
  const [data, setData] = useState<TeamManagementData>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    teamsApi.manage().then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  if (!data) {
    return (
      <>
        <p role={failed ? 'alert' : 'status'}>{t(failed ? 'teams.load_error' : 'teams.loading')}</p>
        <div className="dialog-actions"><button type="button" onClick={onClose}>{t('users.close')}</button></div>
      </>
    );
  }

  const ownedTeam = data.teams.find((team) => team.leader_id === user.id);
  const parentTeam = data.teams.find((team) => team.members.some((member) => member.id === user.id));
  return (
    <div className="user-team-editor">
      <RosterForm key={ownedTeam?.team_id ?? 'new'} userId={user.id} team={ownedTeam}
                  leadId={parentTeam?.leader_id ?? null} users={data.users} onBusy={onBusy} onClose={onClose}
                  onSaved={async () => {
                    const updated = await teamsApi.manage();
                    setData(updated);
                    onSaved(updated.users);
                  }} />
    </div>
  );
}

interface RosterFormProps {
  userId: number;
  leadId: number | null;
  team?: Team;
  users: TeamUser[];
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function RosterForm({ userId, leadId, team, users, onBusy, onSaved, onClose }: RosterFormProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<UserHierarchyInput>(() => ({
    name: team?.name ?? '',
    description: team?.description ?? '',
    reports_to_id: leadId,
    member_ids: team?.members.map(({ id }) => id) ?? [],
  }));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [reloadFailed, setReloadFailed] = useState(false);
  const existingMembers = new Set(team?.members.map(({ id }) => id));
  const memberNames = users
    .filter((user) => draft.member_ids.includes(user.id))
    .map((user) => user.name || user.email)
    .join(', ');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate(() => teamsApi.saveHierarchy(userId, draft));
  }

  async function remove() {
    if (!team || !window.confirm(t('teams.confirm_delete', { name: team.name }))) return;
    await mutate(() => teamsApi.archive(team.team_id));
  }

  async function mutate(change: () => Promise<void>) {
    setPending(true);
    onBusy(true);
    setError('');
    setSaved(false);
    let savedToDatabase = false;
    try {
      await change();
      savedToDatabase = true;
      await onSaved();
      setSaved(true);
    } catch (failure) {
      setError(savedToDatabase ? t('teams.saved_reload_error') : (failure as Error).message);
      setReloadFailed(savedToDatabase);
    } finally {
      setPending(false);
      onBusy(false);
    }
  }

  return (
    <form className="team-form" onSubmit={save} onChange={() => setSaved(false)}>
      <fieldset disabled={pending || reloadFailed} className="team-editor-fields">
        <label className="team-field">{t('teams.name')}
          <input required={draft.member_ids.length > 0} maxLength={150} value={draft.name}
                 onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <label className="team-field">{t('cols.description')}
          <textarea rows={1} maxLength={1000} value={draft.description}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
        </label>
        <label className="team-field">{t('teams.leader')}
          <span className="team-lead-picker">
            <select value={draft.reports_to_id ?? ''} onChange={(event) => {
              const nextLead = event.target.value ? Number(event.target.value) : null;
              setDraft({ ...draft, reports_to_id: nextLead, member_ids: draft.member_ids.filter((id) => id !== nextLead) });
            }}>
              <option value="">{t('teams.no_leader')}</option>
              {users.filter((user) => user.id !== userId).map((user) => (
                <option key={user.id} value={user.id}>{user.name || user.email}</option>
              ))}
            </select>
            <Icon name="chevron" />
          </span>
        </label>
        <div className="team-field">
          <span>{t('teams.member')}</span>
          <details className="team-member-picker" onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.open) return;
            event.preventDefault();
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }}>
            <summary aria-disabled={pending || reloadFailed}
                     onClick={(event) => { if (pending || reloadFailed) event.preventDefault(); }}
                     aria-label={`${t('teams.member')}: ${memberNames || t('teams.select_member')}`}>
              <span>{memberNames || t('teams.select_member')}</span>
              <Icon name="chevron" />
            </summary>
            <div className="team-member-options" role="group" aria-label={t('teams.member')}>
              {users.filter((user) => user.id !== userId && user.id !== draft.reports_to_id).map((user) => (
                <label key={user.id}>
                  <input type="checkbox" checked={draft.member_ids.includes(user.id)}
                         onChange={(event) => setDraft({
                           ...draft,
                           member_ids: event.target.checked
                             ? [...draft.member_ids, user.id]
                             : draft.member_ids.filter((id) => id !== user.id),
                         })} />
                  <span>{user.name || user.email}
                    {user.member_team_name && !existingMembers.has(user.id) && (
                      <small className="muted"> · {user.member_team_name}</small>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </details>
        </div>
        {error && <p className="team-error" role="alert">{error}</p>}
        {saved && !error && <p className="muted" role="status">{t('teams.saved')}</p>}
      </fieldset>
      <div className="dialog-actions team-dialog-actions">
        {team && <button type="button" className="team-delete" disabled={pending || reloadFailed}
                         onClick={() => void remove()}>{t('teams.delete')}</button>}
        <button type="button" disabled={pending} onClick={onClose}>{t('users.close')}</button>
        <button className="primary" type="submit"
                disabled={pending || reloadFailed || (draft.member_ids.length > 0 && !draft.name.trim())}>{t('save')}</button>
      </div>
    </form>
  );
}
