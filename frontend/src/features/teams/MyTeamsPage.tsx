import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { teamsApi, type Team, type TeamPerson } from '../../api/axiosClient';
import type { Task } from '../../types';
import { useAuth } from '../../store/authStore';

function MemberWork({ member }: { member: TeamPerson }) {
  const { t } = useTranslation();
  const [tasks, setTasks] = useState<Task[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    teamsApi.memberTasks(member.id)
      .then((items) => { if (active) setTasks(items); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [member.id]);

  return (
    <section className="surface settings-card">
      <h2>{member.name || member.email}</h2>
      {member.name && <p className="team-description muted">{member.email}</p>}
      <h3>{t('teams.assigned_work')}</h3>
      {!tasks && <p role={failed ? 'alert' : 'status'}>{t(failed ? 'teams.load_error' : 'teams.loading')}</p>}
      {tasks?.length === 0 && <p className="muted">{t('teams.no_assigned_work')}</p>}
      {!!tasks?.length && (
        <div className="table-scroll">
          <table aria-label={t('teams.assigned_work')}>
            <thead><tr>
              <th scope="col">{t('cols.title')}</th>
              <th scope="col">{t('cols.project')}</th>
              <th scope="col">{t('cols.status')}</th>
            </tr></thead>
            <tbody>{tasks.map((task) => (
              <tr key={task.task_id}>
                <td>{task.title}</td><td>{task.project_name}</td><td>{task.status}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function MyTeamsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [teams, setTeams] = useState<Team[]>();
  const [failed, setFailed] = useState(false);
  const [teamId, setTeamId] = useState('');
  const [memberId, setMemberId] = useState('');
  const team = teams?.find((item) => item.team_id === teamId) ?? teams?.[0];
  const leadTeam = teams?.find((item) => !item.can_view_roster);
  const member = team?.members.find(({ id }) => String(id) === memberId);

  useEffect(() => {
    let active = true;
    teamsApi.mine().then((items) => { if (active) setTeams(items); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  return (
    <>
      <h1 className="page-title">{t('nav.my_teams')}</h1>
      {leadTeam?.leader_name && <p className="my-team-lead muted">{t('teams.leader')} · {leadTeam.leader_name}</p>}
      {!teams && <p role={failed ? 'alert' : 'status'}>{t(failed ? 'teams.load_error' : 'teams.loading')}</p>}
      {teams?.length === 0 && <p className="surface settings-card">{t('teams.no_teams')}</p>}
      {team && (
        <div className="team-layout">
          <section className="surface settings-card">
            {teams && teams.length > 1 ? (
              <label className="team-field">{t('teams.team')}
                <select value={team.team_id} onChange={(event) => { setTeamId(event.target.value); setMemberId(''); }}>
                  {teams.map((item) => <option key={item.team_id} value={item.team_id}>{item.name}</option>)}
                </select>
              </label>
            ) : <h2>{team.name}</h2>}
            {team.leader_name && team.leader_id !== user?.id && team.team_id !== leadTeam?.team_id && (
              <p className="team-description muted">{t('teams.leader')} · {team.leader_name}</p>
            )}
            {team.description && <p className="team-description muted">{team.description}</p>}
            {team.can_view_roster && (
              <label className="team-field">{t('teams.member')}
                <select value={memberId} onChange={(event) => setMemberId(event.target.value)} disabled={!team.members.length}>
                  <option value="">{t(team.members.length ? 'teams.select_member' : 'teams.no_members')}</option>
                  {team.members.map((person) => <option key={person.id} value={person.id}>{person.name || person.email}</option>)}
                </select>
              </label>
            )}
          </section>
          {member ? <MemberWork key={member.id} member={member} /> : !!team.members.length && (
            <p className="surface settings-card muted">{t('teams.select_for_work')}</p>
          )}
        </div>
      )}
    </>
  );
}
