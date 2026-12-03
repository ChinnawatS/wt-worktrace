import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import { TEAM_SCOPE_CTE } from './team-scope';

const PROJECT_ROLES = new Set(['admin', 'member', 'viewer']);
const PROJECT_ID_PATTERN = /^P\d{9}$/;

function validateProjectId(projectId: string): void {
  if (!PROJECT_ID_PATTERN.test(projectId)) throw httpError(400, 'invalid project id');
}

async function findProject(request: sql.Request, projectId: string): Promise<string> {
  const result = await request
    .input('project_id', sql.VarChar(10), projectId)
    .query('SELECT project_id FROM dbo.projects WHERE project_id = @project_id AND is_active = 1');
  if (!result.recordset.length) throw httpError(404, 'project not found');
  return result.recordset[0].project_id as string;
}

async function requireProjectAdmin(
  transaction: sql.Transaction,
  projectId: string,
  userId: number,
): Promise<void> {
  const result = await new sql.Request(transaction)
    .input('project_id', sql.VarChar(10), projectId)
    .input('user_id', sql.Int, userId)
    .query(`
      SELECT TOP (1) id FROM dbo.project_members
      WHERE project_id = @project_id AND user_id = @user_id
        AND is_active = 1 AND role = N'admin'`);
  if (!result.recordset.length) throw httpError(403, 'project admin role required');
}

async function deactivateAssignments(
  transaction: sql.Transaction,
  projectId: string,
  userId: number,
): Promise<number> {
  const result = await new sql.Request(transaction)
    .input('project_id', sql.VarChar(10), projectId)
    .input('user_id', sql.Int, userId)
    .query(`
      UPDATE assignee
      SET is_active = 0
      FROM dbo.task_assignees AS assignee
      INNER JOIN dbo.project_tasks AS task ON task.task_id = assignee.task_id
      WHERE task.project_id = @project_id AND assignee.user_id = @user_id AND assignee.is_active = 1`);
  return result.rowsAffected[0] ?? 0;
}

export async function listProjects(userId: number) {
  const pool = await getPool();
  const result = await pool.request()
    .input('user_id', sql.Int, userId)
    .query(`${TEAM_SCOPE_CTE}
      SELECT DISTINCT project.project_id, project.project_name
      FROM dbo.projects AS project
      INNER JOIN dbo.project_members AS member ON member.project_id = project.project_id
      WHERE project.is_active = 1 AND member.is_active = 1
        AND member.user_id IN (SELECT id FROM visible_users)
      ORDER BY project.project_name
      OPTION (MAXRECURSION 32767)`);
  return result.recordset;
}

export async function listProjectMembers(projectId: string, userId: number) {
  validateProjectId(projectId);
  const pool = await getPool();
  const result = await pool.request()
    .input('project_id', sql.VarChar(10), projectId)
    .input('user_id', sql.Int, userId)
    .query(`${TEAM_SCOPE_CTE}
      SELECT member.user_id, owner.name, owner.email, member.role
      FROM dbo.project_members AS member
      INNER JOIN dbo.projects AS project ON project.project_id = member.project_id
      INNER JOIN dbo.users AS owner ON owner.id = member.user_id
      WHERE project.project_id = @project_id AND project.is_active = 1 AND member.is_active = 1
        AND EXISTS (
          SELECT 1 FROM dbo.project_members AS visible_member
          WHERE visible_member.project_id = project.project_id
            AND visible_member.user_id IN (SELECT id FROM visible_users)
            AND visible_member.is_active = 1
        )
      ORDER BY owner.name, owner.email
      OPTION (MAXRECURSION 32767)`);
  return result.recordset;
}

export async function addProjectMember(
  projectId: string,
  userId: number,
  role: string,
  actorId: number,
): Promise<void> {
  validateProjectId(projectId);
  if (!Number.isInteger(userId) || userId <= 0) throw httpError(400, 'invalid user id');
  if (!PROJECT_ROLES.has(role)) throw httpError(400, 'invalid project role');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const resolvedProjectId = await findProject(new sql.Request(transaction), projectId);
    await requireProjectAdmin(transaction, resolvedProjectId, actorId);
    const userExists = await new sql.Request(transaction)
      .input('user_id', sql.Int, userId)
      .query('SELECT id FROM dbo.users WHERE id = @user_id');
    if (!userExists.recordset.length) throw httpError(404, 'user not found');
    const previous = await new sql.Request(transaction)
      .input('project_id', sql.VarChar(10), resolvedProjectId)
      .input('user_id', sql.Int, userId)
      .query('SELECT TOP (1) id, is_active FROM dbo.project_members WHERE project_id = @project_id AND user_id = @user_id ORDER BY id DESC');
    let memberId: number;
    if (previous.recordset[0]?.is_active) throw httpError(409, 'user is already a project member');
    if (previous.recordset.length) {
      const restored = await new sql.Request(transaction)
        .input('id', sql.Int, previous.recordset[0].id)
        .input('role', sql.NVarChar(50), role)
        .query(`
          UPDATE dbo.project_members
          SET is_active = 1, role = @role, joined_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME()
          OUTPUT INSERTED.id
          WHERE id = @id`);
      memberId = restored.recordset[0].id as number;
    } else {
      const added = await new sql.Request(transaction)
        .input('project_id', sql.VarChar(10), resolvedProjectId)
        .input('user_id', sql.Int, userId)
        .input('role', sql.NVarChar(50), role)
        .query(`
          INSERT INTO dbo.project_members (project_id, user_id, role)
          OUTPUT INSERTED.id
          VALUES (@project_id, @user_id, @role)`);
      memberId = added.recordset[0].id as number;
    }

    const deactivatedAssignments = role === 'viewer'
      ? await deactivateAssignments(transaction, resolvedProjectId, userId)
      : 0;

    await new sql.Request(transaction)
      .input('user_id', sql.Int, actorId)
      .input('entity_id', sql.Int, memberId)
      .input('details', sql.NVarChar(sql.MAX), JSON.stringify({
        project_id: resolvedProjectId,
        member_user_id: userId,
        role,
        deactivated_assignments: deactivatedAssignments,
      }))
      .query(`
        INSERT INTO dbo.project_logs (user_id, entity_type, entity_id, action, details)
        VALUES (@user_id, N'PROJECT_MEMBER', @entity_id, N'ADD', @details)`);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function updateProjectMemberRole(
  projectId: string,
  memberUserId: number,
  role: string,
  actorId: number,
): Promise<void> {
  validateProjectId(projectId);
  if (!Number.isInteger(memberUserId) || memberUserId <= 0) throw httpError(400, 'invalid user id');
  if (!PROJECT_ROLES.has(role)) throw httpError(400, 'invalid project role');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const resolvedProjectId = await findProject(new sql.Request(transaction), projectId);
    await requireProjectAdmin(transaction, resolvedProjectId, actorId);
    const existing = await new sql.Request(transaction)
      .input('project_id', sql.VarChar(10), resolvedProjectId)
      .input('user_id', sql.Int, memberUserId)
      .query(`
        SELECT TOP (1) id, role
        FROM dbo.project_members WITH (UPDLOCK, HOLDLOCK)
        WHERE project_id = @project_id AND user_id = @user_id AND is_active = 1`);
    if (!existing.recordset.length) throw httpError(404, 'project member not found');
    const previousRole = existing.recordset[0].role as string;
    if (previousRole === 'admin' && role !== 'admin') {
      const admins = await new sql.Request(transaction)
        .input('project_id', sql.VarChar(10), resolvedProjectId)
        .input('user_id', sql.Int, memberUserId)
        .query(`
          SELECT COUNT(*) AS count
          FROM dbo.project_members WITH (UPDLOCK, HOLDLOCK)
          WHERE project_id = @project_id AND user_id <> @user_id
            AND is_active = 1 AND role = N'admin'`);
      if (admins.recordset[0].count === 0) throw httpError(409, 'cannot remove the last project admin');
    }

    const member = await new sql.Request(transaction)
      .input('id', sql.Int, existing.recordset[0].id)
      .input('role', sql.NVarChar(50), role)
      .query(`
        UPDATE dbo.project_members
        SET role = @role, updated_at = SYSUTCDATETIME()
        OUTPUT INSERTED.id
        WHERE id = @id AND is_active = 1`);

    const deactivatedAssignments = role === 'viewer'
      ? await deactivateAssignments(transaction, resolvedProjectId, memberUserId)
      : 0;
    await new sql.Request(transaction)
      .input('user_id', sql.Int, actorId)
      .input('entity_id', sql.Int, member.recordset[0].id)
      .input('details', sql.NVarChar(sql.MAX), JSON.stringify({
        project_id: resolvedProjectId,
        member_user_id: memberUserId,
        previous_role: previousRole,
        role,
        deactivated_assignments: deactivatedAssignments,
      }))
      .query(`
        INSERT INTO dbo.project_logs (user_id, entity_type, entity_id, action, details)
        VALUES (@user_id, N'PROJECT_MEMBER', @entity_id, N'ROLE_CHANGE', @details)`);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function removeProjectMember(
  projectId: string,
  memberUserId: number,
  actorId: number,
): Promise<void> {
  validateProjectId(projectId);
  if (!Number.isInteger(memberUserId) || memberUserId <= 0) throw httpError(400, 'invalid user id');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const resolvedProjectId = await findProject(new sql.Request(transaction), projectId);
    await requireProjectAdmin(transaction, resolvedProjectId, actorId);
    const admins = await new sql.Request(transaction)
      .input('project_id', sql.VarChar(10), resolvedProjectId)
      .input('user_id', sql.Int, memberUserId)
      .query(`
        SELECT COUNT(*) AS count
        FROM dbo.project_members
        WITH (UPDLOCK, HOLDLOCK)
        WHERE project_id = @project_id AND is_active = 1 AND role = N'admin'
          AND user_id <> @user_id`);
    const member = await new sql.Request(transaction)
      .input('project_id', sql.VarChar(10), resolvedProjectId)
      .input('user_id', sql.Int, memberUserId)
      .query(`
        UPDATE dbo.project_members
        SET is_active = 0, updated_at = SYSUTCDATETIME()
        OUTPUT INSERTED.id, DELETED.role
        WHERE project_id = @project_id AND user_id = @user_id AND is_active = 1`);
    if (!member.recordset.length) throw httpError(404, 'project member not found');
    if (member.recordset[0].role === 'admin' && admins.recordset[0].count === 0) {
      throw httpError(409, 'cannot remove the last project admin');
    }

    const deactivatedAssignments = await deactivateAssignments(transaction, resolvedProjectId, memberUserId);

    await new sql.Request(transaction)
      .input('user_id', sql.Int, actorId)
      .input('entity_id', sql.Int, member.recordset[0].id)
      .input('details', sql.NVarChar(sql.MAX), JSON.stringify({
        project_id: resolvedProjectId,
        member_user_id: memberUserId,
        deactivated_assignments: deactivatedAssignments,
      }))
      .query(`
        INSERT INTO dbo.project_logs (user_id, entity_type, entity_id, action, details)
        VALUES (@user_id, N'PROJECT_MEMBER', @entity_id, N'REMOVE', @details)`);
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}
