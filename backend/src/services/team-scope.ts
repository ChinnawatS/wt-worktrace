export const TEAM_SCOPE_CTE = `
WITH team_scope (id, team_id, path) AS (
  SELECT id, team_id, CAST('/' + CONVERT(VARCHAR(20), id) + '/' AS VARCHAR(MAX))
  FROM dbo.teams
  WHERE leader_id = @user_id AND is_active = 1
  UNION ALL
  SELECT child.id, child.team_id,
    CAST(team_scope.path + CONVERT(VARCHAR(20), child.id) + '/' AS VARCHAR(MAX))
  FROM dbo.teams AS child
  INNER JOIN dbo.teams_member AS member
    ON member.team_member_id = child.leader_id AND member.is_active = 1
  INNER JOIN team_scope ON member.team_id = team_scope.team_id
  WHERE child.is_active = 1
    AND CHARINDEX('/' + CONVERT(VARCHAR(20), child.id) + '/', team_scope.path) = 0
),
visible_users (id) AS (
  SELECT @user_id
  UNION
  SELECT member.team_member_id
  FROM dbo.teams_member AS member
  INNER JOIN team_scope ON member.team_id = team_scope.team_id
  WHERE member.is_active = 1
  UNION
  SELECT team.leader_id
  FROM dbo.teams AS team
  INNER JOIN team_scope ON team.team_id = team_scope.team_id
)
`;
