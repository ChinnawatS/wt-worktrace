import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import type { Task, TaskInput } from '../types';
import type { Request } from 'mssql';

const COLS = ['project','phase','task_id','start_date','end_date','category','title',
  'description','assigned_to','status','percent_complete','mandays','note','sort_order'] as const;

function bind(request: Request, body: TaskInput): Request {
  request.input('project', sql.NVarChar, body.project ?? null);
  request.input('phase', sql.NVarChar, body.phase ?? null);
  request.input('task_id', sql.NVarChar, body.task_id ?? null);
  request.input('start_date', sql.Date, body.start_date || null);
  request.input('end_date', sql.Date, body.end_date || null);
  request.input('category', sql.NVarChar, body.category ?? null);
  request.input('title', sql.NVarChar, body.title ?? '');
  request.input('description', sql.NVarChar, body.description ?? null);
  request.input('assigned_to', sql.NVarChar, body.assigned_to ?? 'Chinnawat DIT');
  request.input('status', sql.NVarChar, body.status ?? null);
  request.input('percent_complete', sql.Decimal(5, 2), body.percent_complete ?? 0);
  request.input('mandays', sql.Decimal(6, 2), body.mandays ?? null);
  request.input('note', sql.NVarChar, body.note ?? null);
  request.input('sort_order', sql.Int, body.sort_order ?? 0);
  return request;
}

export interface TaskFilters { project?: string; status?: string; category?: string; q?: string }

export async function listTasks(filters: TaskFilters = {}): Promise<Task[]> {
  const pool = await getPool();
  const r = pool.request();
  let where = '1=1';
  if (filters.project)  { r.input('project', sql.NVarChar, filters.project);   where += ' AND project=@project'; }
  if (filters.status)   { r.input('status', sql.NVarChar, filters.status);     where += ' AND status=@status'; }
  if (filters.category) { r.input('category', sql.NVarChar, filters.category); where += ' AND category=@category'; }
  if (filters.q)        { r.input('q', sql.NVarChar, `%${filters.q}%`);        where += ' AND (title LIKE @q OR description LIKE @q)'; }
  const result = await r.query(`SELECT * FROM dbo.tasks WHERE ${where} ORDER BY project, sort_order, id`);
  return result.recordset;
}

export async function getTaskById(id: number | string): Promise<Task> {
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, Number(id)).query('SELECT * FROM dbo.tasks WHERE id=@id');
  if (!result.recordset.length) throw httpError(404, 'task not found');
  return result.recordset[0];
}

export async function createTask(body: TaskInput): Promise<Task> {
  if (!body.title?.trim()) throw httpError(400, 'title is required');
  const pool = await getPool();
  const r = bind(pool.request(), body);
  const result = await r.query(
    `INSERT INTO dbo.tasks (${COLS.join(',')}) OUTPUT INSERTED.*
     VALUES (${COLS.map((c) => '@' + c).join(',')})`
  );
  return result.recordset[0];
}

export async function updateTask(id: number | string, body: TaskInput): Promise<Task> {
  const pool = await getPool();
  const r = bind(pool.request(), body);
  r.input('id', sql.Int, Number(id));
  const result = await r.query(
    `UPDATE dbo.tasks SET ${COLS.map((c) => `${c}=@${c}`).join(',')}, updated_at=SYSUTCDATETIME()
     OUTPUT INSERTED.* WHERE id=@id`
  );
  if (!result.recordset.length) throw httpError(404, 'task not found');
  return result.recordset[0];
}

export async function deleteTask(id: number | string): Promise<void> {
  const pool = await getPool();
  await pool.request().input('id', sql.Int, Number(id)).query('DELETE FROM dbo.tasks WHERE id=@id');
}
