import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import { TEAM_SCOPE_CTE } from './team-scope';

interface TeamRow {
  team_id: string;
  name: string;
  description: string | null;
  leader_id: number;
  leader_name: string | null;
  can_view_roster: boolean;
  members_json: string;
}

export async function listTeams(userId: number, manage = false) {
  const pool = await getPool();
  const result = await pool.request().input('user_id', sql.Int, userId).query<TeamRow>(`
    ${manage ? '' : TEAM_SCOPE_CTE}
    SELECT team.team_id, team.name, team.description, team.leader_id, leader.name AS leader_name,
           CAST(${manage ? '1' : 'CASE WHEN scope.team_id IS NULL THEN 0 ELSE 1 END'} AS BIT) AS can_view_roster,
           (
             SELECT person.id, person.name, person.email
             FROM dbo.teams_member AS member
             INNER JOIN dbo.users AS person ON person.id = member.team_member_id
             WHERE member.team_id = team.team_id AND member.is_active = 1
             ${manage ? '' : 'AND scope.team_id IS NOT NULL'}
             ORDER BY person.name, person.email, person.id
             FOR JSON PATH, INCLUDE_NULL_VALUES
           ) AS members_json
    FROM dbo.teams AS team
    INNER JOIN dbo.users AS leader ON leader.id = team.leader_id
    ${manage ? '' : 'LEFT JOIN team_scope AS scope ON scope.team_id = team.team_id'}
    WHERE team.is_active = 1
    ${manage ? '' : `AND (scope.team_id IS NOT NULL OR EXISTS (
      SELECT 1 FROM dbo.teams_member AS membership
      WHERE membership.team_id = team.team_id AND membership.team_member_id = @user_id
        AND membership.is_active = 1
    ))`}
    ORDER BY CASE WHEN team.leader_id = @user_id THEN 0 ELSE 1 END, team.name, team.team_id
    ${manage ? '' : 'OPTION (MAXRECURSION 32767)'}`);
  return result.recordset.map(({ members_json, ...team }) => ({
    ...team,
    members: JSON.parse(members_json || '[]') as { id: number; name: string | null; email: string }[],
  }));
}

export async function listTeamUsers() {
  const pool = await getPool();
  const { recordset } = await pool.request().query(`
    SELECT person.id, person.name, person.email, person.picture_url AS picture,
           person.email_verified, person.created_at, person.role,
           member_team.name AS member_team_name, team.name AS led_team_name,
           CAST(CASE WHEN member.id IS NULL THEN 0 ELSE 1 END AS BIT) AS has_team,
           CAST(CASE WHEN team.id IS NULL THEN 0 ELSE 1 END AS BIT) AS leads_team
    FROM dbo.users AS person
    LEFT JOIN dbo.teams_member AS member ON member.team_member_id = person.id AND member.is_active = 1
    LEFT JOIN dbo.teams AS member_team ON member_team.team_id = member.team_id AND member_team.is_active = 1
    LEFT JOIN dbo.teams AS team ON team.leader_id = person.id AND team.is_active = 1
    ORDER BY person.name, person.email, person.id`);
  return recordset;
}

function validateUserId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    throw httpError(400, 'invalid user id');
  }
  return value;
}

function validateTeamId(value: string) {
  if (!/^TM\d{8}$/.test(value)) throw httpError(400, 'invalid team id');
}

async function runTeamChange(request: sql.Request, statement: string) {
  try {
    return await request.query(statement);
  } catch (error) {
    const number = (error as { number?: number }).number;
    if (number === 51030) throw httpError(404, 'team or user not found');
    if (number === 51031) throw httpError(409, 'A selected member already belongs to another team.');
    if (number === 2601 || number === 2627) throw httpError(409, 'user already leads or belongs to an active team');
    if (number === 51012 || number === 51013) throw httpError(409, (error as Error).message);
    throw error;
  }
}

export async function saveTeamRoster(
  teamId: string | undefined,
  body: { name?: unknown; description?: unknown; leader_id?: unknown; member_ids?: unknown },
): Promise<string> {
  if (teamId !== undefined) validateTeamId(teamId);
  const leaderId = validateUserId(body.leader_id);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!name || name.length > 150 || description.length > 1000) throw httpError(400, 'invalid team name or description');
  if (!Array.isArray(body.member_ids)) throw httpError(400, 'invalid team members');
  const members = [...new Set(body.member_ids.map(validateUserId))];
  if (members.includes(leaderId)) throw httpError(400, 'The team lead cannot be their own team member.');

  const pool = await getPool();
  const request = pool.request()
    .input('existing_id', sql.VarChar(10), teamId ?? null)
    .input('leader_id', sql.Int, leaderId)
    .input('name', sql.NVarChar(150), name)
    .input('description', sql.NVarChar(1000), description || null)
    .input('members', sql.NVarChar(sql.MAX), JSON.stringify(members))
    .output('saved_id', sql.VarChar(10));
  const result = await runTeamChange(request, `
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @lock_result INT;
    EXEC @lock_result = sys.sp_getapplock
      @Resource = N'worktrace-team-roster', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
    IF @lock_result < 0 THROW 51032, 'Could not lock the team roster.', 1;

    DECLARE @roster TABLE (id INT PRIMARY KEY);
    INSERT INTO @roster SELECT CONVERT(INT, value) FROM OPENJSON(@members);
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = @leader_id)
        OR EXISTS (
          SELECT 1 FROM @roster AS selected
          WHERE NOT EXISTS (SELECT 1 FROM dbo.users AS person WHERE person.id = selected.id)
        )
      THROW 51030, 'User not found.', 1;

    IF EXISTS (
      SELECT 1 FROM dbo.teams_member AS member WITH (UPDLOCK, HOLDLOCK)
      INNER JOIN @roster AS selected ON selected.id = member.team_member_id
      WHERE member.is_active = 1 AND (@existing_id IS NULL OR member.team_id <> @existing_id)
    )
      THROW 51031, 'User belongs to another team.', 1;

    IF @existing_id IS NULL
    BEGIN
      DECLARE @inserted TABLE (team_id VARCHAR(10));
      INSERT INTO dbo.teams (leader_id, name, description)
        OUTPUT INSERTED.team_id INTO @inserted VALUES (@leader_id, @name, @description);
      SELECT @saved_id = team_id FROM @inserted;
    END
    ELSE
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM dbo.teams WITH (UPDLOCK, HOLDLOCK) WHERE team_id = @existing_id AND is_active = 1)
        THROW 51030, 'Team not found.', 1;
      SET @saved_id = @existing_id;

      UPDATE member SET is_active = 0, updated_at = SYSUTCDATETIME()
      FROM dbo.teams_member AS member
      WHERE member.team_id = @saved_id AND member.is_active = 1
        AND NOT EXISTS (SELECT 1 FROM @roster AS selected WHERE selected.id = member.team_member_id);

      UPDATE dbo.teams SET leader_id = @leader_id, name = @name,
        description = @description, updated_at = SYSUTCDATETIME()
      WHERE team_id = @saved_id;
    END;

    -- The membership insert invokes the hierarchy trigger, including when a leader change leaves the roster unchanged.
    INSERT INTO dbo.teams_member (team_id, team_member_id)
      SELECT @saved_id, selected.id FROM @roster AS selected
      WHERE NOT EXISTS (
        SELECT 1 FROM dbo.teams_member AS member
        WHERE member.team_id = @saved_id AND member.team_member_id = selected.id AND member.is_active = 1
      );

    COMMIT TRANSACTION;`);
  return result.output.saved_id as string;
}

export async function archiveTeam(teamId: string): Promise<void> {
  validateTeamId(teamId);
  const pool = await getPool();
  await runTeamChange(pool.request().input('team_id', sql.VarChar(10), teamId), `
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @lock_result INT;
    EXEC @lock_result = sys.sp_getapplock
      @Resource = N'worktrace-team-roster', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
    IF @lock_result < 0 THROW 51032, 'Could not lock the team roster.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.teams WITH (UPDLOCK, HOLDLOCK) WHERE team_id = @team_id)
      THROW 51030, 'Team not found.', 1;

    UPDATE dbo.teams_member SET is_active = 0, updated_at = SYSUTCDATETIME()
    WHERE team_id = @team_id AND is_active = 1;
    UPDATE dbo.teams SET is_active = 0, updated_at = SYSUTCDATETIME()
    WHERE team_id = @team_id AND is_active = 1;

    COMMIT TRANSACTION;`);
}

export async function saveUserHierarchy(
  userId: number,
  body: { name?: unknown; description?: unknown; reports_to_id?: unknown; leader_id?: unknown; member_ids?: unknown },
): Promise<void> {
  validateUserId(userId);
  const reportsTo = body.reports_to_id === undefined ? body.leader_id : body.reports_to_id;
  const reportsToId = reportsTo === null ? null : validateUserId(reportsTo);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!Array.isArray(body.member_ids)) throw httpError(400, 'invalid team members');
  const members = [...new Set(body.member_ids.map(validateUserId))];
  if (name.length > 150 || description.length > 1000 || (members.length > 0 && !name)) {
    throw httpError(400, 'invalid team name or description');
  }
  if (reportsToId === userId || members.includes(userId) || members.includes(reportsToId ?? 0)) {
    throw httpError(400, 'A user and their lead cannot be their own direct reports.');
  }

  const pool = await getPool();
  const request = pool.request()
    .input('user_id', sql.Int, userId)
    .input('reports_to_id', sql.Int, reportsToId)
    .input('name', sql.NVarChar(150), name || null)
    .input('description', sql.NVarChar(1000), description || null)
    .input('members', sql.NVarChar(sql.MAX), JSON.stringify(members));

  await runTeamChange(request, `
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    DECLARE @lock_result INT;
    EXEC @lock_result = sys.sp_getapplock
      @Resource = N'worktrace-team-roster', @LockMode = 'Exclusive', @LockOwner = 'Transaction';
    IF @lock_result < 0 THROW 51032, 'Could not lock the team roster.', 1;

    DECLARE @reports TABLE (id INT PRIMARY KEY);
    INSERT INTO @reports SELECT CONVERT(INT, value) FROM OPENJSON(@members);
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = @user_id)
       OR (@reports_to_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.users WHERE id = @reports_to_id))
       OR EXISTS (SELECT 1 FROM @reports AS report WHERE NOT EXISTS (
         SELECT 1 FROM dbo.users AS person WHERE person.id = report.id
       ))
      THROW 51030, 'User not found.', 1;

    DECLARE @own_team VARCHAR(10), @parent_team VARCHAR(10);
    SELECT @own_team = team_id FROM dbo.teams WITH (UPDLOCK, HOLDLOCK)
    WHERE leader_id = @user_id AND is_active = 1;
    SELECT @parent_team = team_id FROM dbo.teams WITH (UPDLOCK, HOLDLOCK)
    WHERE leader_id = @reports_to_id AND is_active = 1;

    IF @own_team IS NULL AND @name IS NOT NULL
    BEGIN
      DECLARE @own_insert TABLE (team_id VARCHAR(10));
      INSERT INTO dbo.teams (leader_id, name, description)
      OUTPUT INSERTED.team_id INTO @own_insert
      VALUES (@user_id, @name, @description);
      SELECT @own_team = team_id FROM @own_insert;
    END
    ELSE IF @own_team IS NOT NULL
      UPDATE dbo.teams SET name = COALESCE(@name, name), description = @description,
        updated_at = SYSUTCDATETIME()
      WHERE team_id = @own_team;

    IF @reports_to_id IS NOT NULL AND @parent_team IS NULL
    BEGIN
      DECLARE @parent_insert TABLE (team_id VARCHAR(10));
      INSERT INTO dbo.teams (leader_id, name)
      OUTPUT INSERTED.team_id INTO @parent_insert
      SELECT id, LEFT(CONCAT(N'Team ', COALESCE(NULLIF(name, N''), email)), 150)
      FROM dbo.users WHERE id = @reports_to_id;
      SELECT @parent_team = team_id FROM @parent_insert;
    END;

    DECLARE @desired TABLE (user_id INT PRIMARY KEY, team_id VARCHAR(10) NOT NULL);
    INSERT INTO @desired SELECT id, @own_team FROM @reports;
    IF @parent_team IS NOT NULL INSERT INTO @desired VALUES (@user_id, @parent_team);

    -- Remove old relationships before inserting the new hierarchy so the cycle trigger validates the final graph.
    UPDATE link SET is_active = 0, updated_at = SYSUTCDATETIME()
    FROM dbo.teams_member AS link WITH (UPDLOCK, HOLDLOCK)
    WHERE link.is_active = 1
      AND (link.team_member_id = @user_id OR link.team_id = @own_team
        OR EXISTS (SELECT 1 FROM @reports AS report WHERE report.id = link.team_member_id))
      AND NOT EXISTS (
        SELECT 1 FROM @desired AS target WHERE target.user_id = link.team_member_id AND target.team_id = link.team_id
      );

    INSERT INTO dbo.teams_member (team_id, team_member_id)
    SELECT target.team_id, target.user_id FROM @desired AS target
    WHERE NOT EXISTS (
      SELECT 1 FROM dbo.teams_member AS existing
      WHERE existing.team_member_id = target.user_id AND existing.team_id = target.team_id AND existing.is_active = 1
    );
    COMMIT TRANSACTION;`);
}

export async function createTeam(body: { name?: unknown; description?: unknown; leader_id?: unknown }) {
  const leaderId = validateUserId(body.leader_id);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!name || name.length > 150 || description.length > 1000) throw httpError(400, 'invalid team name or description');
  const pool = await getPool();
  await runTeamChange(pool.request().input('leader_id', sql.Int, leaderId)
    .input('name', sql.NVarChar(150), name).input('description', sql.NVarChar(1000), description || null), `
    INSERT INTO dbo.teams (leader_id, name, description)
    SELECT id, @name, @description FROM dbo.users WHERE id = @leader_id;
    IF @@ROWCOUNT = 0 THROW 51030, 'User not found.', 1;`);
}

export async function addTeamMember(teamId: string, value: unknown) {
  validateTeamId(teamId);
  const userId = validateUserId(value);
  const pool = await getPool();
  await runTeamChange(pool.request().input('team_id', sql.VarChar(10), teamId).input('member_id', sql.Int, userId), `
    IF NOT EXISTS (SELECT 1 FROM dbo.teams_member
      WHERE team_id = @team_id AND team_member_id = @member_id AND is_active = 1)
    BEGIN
      INSERT INTO dbo.teams_member (team_id, team_member_id)
      SELECT team.team_id, person.id FROM dbo.teams AS team
      CROSS JOIN dbo.users AS person
      WHERE team.team_id = @team_id AND team.is_active = 1 AND person.id = @member_id;
      IF @@ROWCOUNT = 0 THROW 51030, 'Team or user not found.', 1;
    END;`);
}

export async function removeTeamMember(teamId: string, value: unknown) {
  validateTeamId(teamId);
  const userId = validateUserId(value);
  const pool = await getPool();
  await pool.request().input('team_id', sql.VarChar(10), teamId).input('member_id', sql.Int, userId).query(`
    UPDATE member SET is_active = 0, updated_at = SYSUTCDATETIME()
    FROM dbo.teams_member AS member
    INNER JOIN dbo.teams AS team ON team.team_id = member.team_id AND team.is_active = 1
    WHERE member.team_id = @team_id AND member.team_member_id = @member_id AND member.is_active = 1;`);
}
