import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import type { Task, TaskInput, TaskAssignee } from '../types';
import { TEAM_SCOPE_CTE } from './team-scope';

const TASK_FIELDS = [
  'task_code', 'phase', 'start_date', 'end_date', 'category', 'title', 'description',
  'status', 'percent_complete', 'mandays', 'note', 'sort_order',
] as const;

const TASK_SELECT = `
  SELECT task.task_id, task.is_active, task.created_by, task.updated_by,
         project.project_id, project.project_name, task.task_code, task.phase, task.start_date, task.end_date,
         task.category, task.title, task.description, task.status, task.percent_complete,
         task.mandays, task.note, task.sort_order, task.created_at, task.updated_at,
         CASE WHEN EXISTS (
           SELECT 1 FROM dbo.project_members AS own_member
           WHERE own_member.project_id = project.project_id AND own_member.user_id = @user_id
             AND own_member.is_active = 1 AND own_member.role IN (N'admin', N'member')
         ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS can_edit,
         COALESCE((
           SELECT assignee.user_id, owner.name, owner.email
           FROM dbo.task_assignees AS assignee
           INNER JOIN dbo.users AS owner ON owner.id = assignee.user_id
           WHERE assignee.task_id = task.task_id AND assignee.is_active = 1
           FOR JSON PATH
         ), N'[]') AS assignees_json
  FROM dbo.project_tasks AS task
  INNER JOIN dbo.projects AS project ON project.project_id = task.project_id`;

const TASK_ACCESS = `(
  EXISTS (
    SELECT 1 FROM dbo.project_members AS member
    WHERE member.project_id = project.project_id
      AND member.user_id IN (SELECT id FROM visible_users)
      AND member.is_active = 1
  )
  OR EXISTS (
    SELECT 1 FROM dbo.task_assignees AS assignee
    WHERE assignee.task_id = task.task_id
      AND assignee.user_id IN (SELECT id FROM visible_users)
      AND assignee.is_active = 1
      AND EXISTS (
        SELECT 1 FROM dbo.project_members AS assigned_member
        WHERE assigned_member.project_id = project.project_id
          AND assigned_member.user_id = assignee.user_id
          AND assigned_member.is_active = 1
      )
  )
)`;

function bindTaskFields(request: sql.Request, body: TaskInput): sql.Request {
  request.input('task_code', sql.NVarChar(50), body.task_code ?? null);
  request.input('phase', sql.NVarChar(200), body.phase ?? null);
  request.input('start_date', sql.Date, body.start_date || null);
  request.input('end_date', sql.Date, body.end_date || null);
  request.input('category', sql.NVarChar(50), body.category ?? null);
  request.input('title', sql.NVarChar(500), body.title ?? '');
  request.input('description', sql.NVarChar(sql.MAX), body.description ?? null);
  request.input('status', sql.NVarChar(50), body.status ?? null);
  request.input('percent_complete', sql.Decimal(5, 2), body.percent_complete ?? 0);
  request.input('mandays', sql.Decimal(6, 2), body.mandays ?? null);
  request.input('note', sql.NVarChar(sql.MAX), body.note ?? null);
  request.input('sort_order', sql.Int, body.sort_order ?? 0);
  return request;
}

function parseTasks(rows: Array<Record<string, unknown>>): Task[] {
  return rows.map((row) => {
    const assignees = JSON.parse(String(row.assignees_json || '[]')) as TaskAssignee[];
    const { assignees_json: _assigneesJson, ...task } = row;
    return { ...task, assignees } as Task;
  });
}

const PROJECT_ID_PATTERN = /^P\d{9}$/;
const TASK_ID_PATTERN = /^T\d{9}$/;

function validateTaskId(taskId: string): void {
  if (!TASK_ID_PATTERN.test(taskId)) throw httpError(400, 'invalid task id');
}

async function findProject(request: sql.Request, projectId: string): Promise<string> {
  if (!PROJECT_ID_PATTERN.test(projectId)) throw httpError(400, 'invalid project id');
  const result = await request
    .input('project_id', sql.VarChar(10), projectId)
    .query('SELECT project_id FROM dbo.projects WHERE project_id = @project_id AND is_active = 1');
  if (!result.recordset.length) throw httpError(400, 'project not found');
  return result.recordset[0].project_id as string;
}

async function requireProjectEditor(
  transaction: sql.Transaction,
  projectId: string,
  userId: number,
): Promise<void> {
  const result = await new sql.Request(transaction)
    .input('project_id', sql.VarChar(10), projectId)
    .input('user_id', sql.Int, userId)
    .query(`
      SELECT TOP (1) id FROM dbo.project_members
      WHERE project_id = @project_id AND user_id = @user_id AND is_active = 1
        AND role IN (N'admin', N'member')`);
  if (!result.recordset.length) throw httpError(403, 'project membership required');
}

async function validateAssignees(
  transaction: sql.Transaction,
  projectId: string,
  assigneeIds: unknown,
): Promise<number[]> {
  if (!Array.isArray(assigneeIds)) throw httpError(400, 'assignee_ids must be an array');
  const ids = [...new Set(assigneeIds)];
  if (!ids.length) return ids;
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) throw httpError(400, 'invalid assignee id');
  const request = new sql.Request(transaction).input('project_id', sql.VarChar(10), projectId);
  const parameters = ids.map((id, index) => {
    const name = `assignee_${index}`;
    request.input(name, sql.Int, id);
    return `@${name}`;
  });
  const result = await request.query(`
    SELECT COUNT(DISTINCT user_id) AS count
    FROM dbo.project_members
    WHERE project_id = @project_id AND is_active = 1
      AND role IN (N'admin', N'member')
      AND user_id IN (${parameters.join(', ')})`);
  if (result.recordset[0].count !== ids.length) {
    throw httpError(400, 'assignees must be active members of the project');
  }
  return ids;
}

async function setAssignees(
  transaction: sql.Transaction,
  taskId: string,
  userIds: number[],
  actorId: number,
): Promise<void> {
  await new sql.Request(transaction)
    .input('task_id', sql.VarChar(10), taskId)
    .query(`
      UPDATE dbo.task_assignees
      SET is_active = 0
      WHERE task_id = @task_id AND is_active = 1`);

  for (const userId of userIds) {
    const request = new sql.Request(transaction)
      .input('task_id', sql.VarChar(10), taskId)
      .input('user_id', sql.Int, userId)
      .input('actor_id', sql.Int, actorId);
    await request.query(`
      UPDATE dbo.task_assignees
      SET is_active = 1, assigned_by = @actor_id, assigned_at = SYSUTCDATETIME()
      WHERE task_id = @task_id AND user_id = @user_id;
      IF @@ROWCOUNT = 0
        INSERT INTO dbo.task_assignees (task_id, user_id, assigned_by)
        VALUES (@task_id, @user_id, @actor_id);`);
  }
}

async function recordActivity(
  transaction: sql.Transaction,
  userId: number,
  entityType: string,
  entityId: number,
  action: string,
  details: Record<string, unknown>,
): Promise<void> {
  await new sql.Request(transaction)
    .input('user_id', sql.Int, userId)
    .input('entity_type', sql.NVarChar(50), entityType)
    .input('entity_id', sql.Int, entityId)
    .input('action', sql.NVarChar(50), action)
    .input('details', sql.NVarChar(sql.MAX), JSON.stringify(details))
    .query(`
      INSERT INTO dbo.project_logs (user_id, entity_type, entity_id, action, details)
      VALUES (@user_id, @entity_type, @entity_id, @action, @details)`);
}

export interface TaskFilters { project_id?: string; status?: string; category?: string; q?: string }

export async function listTasks(userId: number, filters: TaskFilters = {}, subordinateId?: number): Promise<Task[]> {
  const pool = await getPool();
  const request = pool.request().input('user_id', sql.Int, userId);
  let where = `task.is_active = 1 AND project.is_active = 1 AND ${TASK_ACCESS}`;
  if (subordinateId !== undefined) {
    request.input('subordinate_id', sql.Int, subordinateId);
    where += ` AND @subordinate_id <> @user_id
      AND @subordinate_id IN (SELECT id FROM visible_users)
      AND EXISTS (
        SELECT 1 FROM dbo.task_assignees AS assigned
        INNER JOIN dbo.project_members AS member
          ON member.project_id = task.project_id AND member.user_id = assigned.user_id AND member.is_active = 1
        WHERE assigned.task_id = task.task_id AND assigned.user_id = @subordinate_id AND assigned.is_active = 1
      )`;
  }
  if (filters.project_id) {
    if (!PROJECT_ID_PATTERN.test(filters.project_id)) throw httpError(400, 'invalid project id');
    request.input('project_id', sql.VarChar(10), filters.project_id);
    where += ' AND project.project_id = @project_id';
  }
  if (filters.status) {
    request.input('status', sql.NVarChar(50), filters.status);
    where += ' AND task.status = @status';
  }
  if (filters.category) {
    request.input('category', sql.NVarChar(50), filters.category);
    where += ' AND task.category = @category';
  }
  if (filters.q) {
    request.input('q', sql.NVarChar(500), `%${filters.q}%`);
    where += ' AND (task.title LIKE @q OR task.description LIKE @q)';
  }
  const result = await request.query(`${TEAM_SCOPE_CTE}
    ${TASK_SELECT}
    WHERE ${where}
    ORDER BY project.project_name, task.sort_order, task.id
    OPTION (MAXRECURSION 32767)`);
  return parseTasks(result.recordset);
}

export async function getTaskById(taskId: string, userId: number): Promise<Task> {
  validateTaskId(taskId);
  const pool = await getPool();
  const result = await pool.request()
    .input('task_id', sql.VarChar(10), taskId)
    .input('user_id', sql.Int, userId)
    .query(`${TEAM_SCOPE_CTE}
      ${TASK_SELECT}
      WHERE task.task_id = @task_id AND task.is_active = 1 AND project.is_active = 1
        AND ${TASK_ACCESS}
      OPTION (MAXRECURSION 32767)`);
  if (!result.recordset.length) throw httpError(404, 'task not found');
  return parseTasks(result.recordset)[0];
}

export async function createTask(body: TaskInput, userId: number): Promise<Task> {
  if (!body.title?.trim()) throw httpError(400, 'title is required');
  if (typeof body.project_id !== 'string' || !body.project_id.trim()) throw httpError(400, 'project_id is required');
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  let taskId: string;
  try {
    const projectId = await findProject(new sql.Request(transaction), body.project_id);
    await requireProjectEditor(transaction, projectId, userId);
    const assigneeIds = await validateAssignees(transaction, projectId, body.assignee_ids ?? []);
    const request = bindTaskFields(new sql.Request(transaction), body)
      .input('project_id', sql.VarChar(10), projectId)
      .input('user_id', sql.Int, userId);
    const result = await request.query(`
      INSERT INTO dbo.project_tasks
        (project_id, ${TASK_FIELDS.join(', ')}, created_by, updated_by)
      OUTPUT INSERTED.id, INSERTED.task_id
      VALUES
        (@project_id, ${TASK_FIELDS.map((field) => `@${field}`).join(', ')}, @user_id, @user_id)`);
    taskId = result.recordset[0].task_id as string;
    await setAssignees(transaction, taskId, assigneeIds, userId);
    await recordActivity(transaction, userId, 'TASK', result.recordset[0].id as number, 'CREATE', {
      task_id: taskId,
      project_id: projectId,
      assignee_ids: assigneeIds,
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  return getTaskById(taskId, userId);
}

export async function updateTask(taskId: string, body: TaskInput, userId: number): Promise<Task> {
  validateTaskId(taskId);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const existing = await new sql.Request(transaction)
      .input('task_id', sql.VarChar(10), taskId)
      .input('user_id', sql.Int, userId)
      .query(`
        SELECT task.id, task.task_id, task.project_id, project.project_name
        FROM dbo.project_tasks AS task
        INNER JOIN dbo.projects AS project ON project.project_id = task.project_id
        WHERE task.task_id = @task_id AND task.is_active = 1
          AND EXISTS (
            SELECT 1 FROM dbo.project_members AS member
            WHERE member.project_id = task.project_id AND member.user_id = @user_id
              AND member.is_active = 1 AND member.role IN (N'admin', N'member')
          )`);
    if (!existing.recordset.length) throw httpError(404, 'task not found');
    const oldTask = existing.recordset[0] as { id: number; task_id: string; project_id: string; project_name: string };
    if (body.project_id !== undefined && (typeof body.project_id !== 'string' || !body.project_id.trim())) {
      throw httpError(400, 'project_id must be a non-empty string');
    }
    const projectId = await findProject(new sql.Request(transaction), body.project_id || oldTask.project_id);
    await requireProjectEditor(transaction, projectId, userId);
    const existingAssignees = body.assignee_ids === undefined
      ? await new sql.Request(transaction)
        .input('task_id', sql.VarChar(10), oldTask.task_id)
        .query('SELECT user_id FROM dbo.task_assignees WHERE task_id = @task_id AND is_active = 1')
      : undefined;
    const assigneeIds = await validateAssignees(
      transaction,
      projectId,
      body.assignee_ids ?? existingAssignees?.recordset.map((row) => row.user_id),
    );
    const request = bindTaskFields(new sql.Request(transaction), body)
      .input('task_id', sql.VarChar(10), taskId)
      .input('project_id', sql.VarChar(10), projectId)
      .input('user_id', sql.Int, userId);
    await request.query(`
      UPDATE dbo.project_tasks
      SET project_id = @project_id, ${TASK_FIELDS.map((field) => `${field} = @${field}`).join(', ')},
          updated_by = @user_id, updated_at = SYSUTCDATETIME()
      WHERE task_id = @task_id AND is_active = 1`);
    await setAssignees(transaction, oldTask.task_id, assigneeIds, userId);
    await recordActivity(transaction, userId, 'TASK', oldTask.id, 'UPDATE', {
      task_id: taskId,
      project_id: projectId,
      assignee_ids: assigneeIds,
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
  return getTaskById(taskId, userId);
}

export async function deleteTask(taskId: string, userId: number): Promise<void> {
  validateTaskId(taskId);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const result = await new sql.Request(transaction)
      .input('task_id', sql.VarChar(10), taskId)
      .input('user_id', sql.Int, userId)
      .query(`
        UPDATE task
        SET is_active = 0, updated_by = @user_id, updated_at = SYSUTCDATETIME()
        OUTPUT INSERTED.id
        FROM dbo.project_tasks AS task
        WHERE task.task_id = @task_id AND task.is_active = 1
          AND EXISTS (
            SELECT 1 FROM dbo.project_members AS member
            WHERE member.project_id = task.project_id AND member.user_id = @user_id
              AND member.is_active = 1 AND member.role IN (N'admin', N'member')
          )`);
    if (!result.recordset.length) throw httpError(404, 'task not found');
    await recordActivity(transaction, userId, 'TASK', result.recordset[0].id as number, 'DELETE', { task_id: taskId });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}
