import { Router } from 'express';
import { getPool, sql } from '../db.js';

const router = Router();

const COLS = ['project','phase','task_id','start_date','end_date','category','title',
  'description','assigned_to','status','percent_complete','mandays','note','sort_order'];

function bind(req, body) {
  req.input('project', sql.NVarChar, body.project ?? null);
  req.input('phase', sql.NVarChar, body.phase ?? null);
  req.input('task_id', sql.NVarChar, body.task_id ?? null);
  req.input('start_date', sql.Date, body.start_date || null);
  req.input('end_date', sql.Date, body.end_date || null);
  req.input('category', sql.NVarChar, body.category ?? null);
  req.input('title', sql.NVarChar, body.title ?? '');
  req.input('description', sql.NVarChar, body.description ?? null);
  req.input('assigned_to', sql.NVarChar, body.assigned_to ?? 'Chinnawat DIT');
  req.input('status', sql.NVarChar, body.status ?? null);
  req.input('percent_complete', sql.Decimal(5,2), body.percent_complete ?? 0);
  req.input('mandays', sql.Decimal(6,2), body.mandays ?? null);
  req.input('note', sql.NVarChar, body.note ?? null);
  req.input('sort_order', sql.Int, body.sort_order ?? 0);
  return req;
}

// GET /api/tasks?project=&status=&category=&q=
router.get('/', async (req, res, next) => {
  try {
    const pool = await getPool();
    const r = pool.request();
    let where = '1=1';
    if (req.query.project) { r.input('project', sql.NVarChar, req.query.project); where += ' AND project=@project'; }
    if (req.query.status)  { r.input('status', sql.NVarChar, req.query.status);  where += ' AND status=@status'; }
    if (req.query.category){ r.input('category', sql.NVarChar, req.query.category); where += ' AND category=@category'; }
    if (req.query.q)       { r.input('q', sql.NVarChar, `%${req.query.q}%`); where += ' AND (title LIKE @q OR description LIKE @q)'; }
    const result = await r.query(`SELECT * FROM dbo.tasks WHERE ${where} ORDER BY project, sort_order, id`);
    res.json(result.recordset);
  } catch (e) { next(e); }
});

// POST /api/tasks
router.post('/', async (req, res, next) => {
  try {
    const pool = await getPool();
    const r = bind(pool.request(), req.body);
    const result = await r.query(
      `INSERT INTO dbo.tasks (${COLS.join(',')}) OUTPUT INSERTED.*
       VALUES (${COLS.map(c => '@' + c).join(',')})`
    );
    res.status(201).json(result.recordset[0]);
  } catch (e) { next(e); }
});

// PUT /api/tasks/:id
router.put('/:id', async (req, res, next) => {
  try {
    const pool = await getPool();
    const r = bind(pool.request(), req.body);
    r.input('id', sql.Int, Number(req.params.id));
    const result = await r.query(
      `UPDATE dbo.tasks SET ${COLS.map(c => `${c}=@${c}`).join(',')}, updated_at=SYSUTCDATETIME()
       OUTPUT INSERTED.* WHERE id=@id`
    );
    if (!result.recordset.length) return res.status(404).json({ error: 'not found' });
    res.json(result.recordset[0]);
  } catch (e) { next(e); }
});

// DELETE /api/tasks/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, Number(req.params.id)).query('DELETE FROM dbo.tasks WHERE id=@id');
    res.status(204).end();
  } catch (e) { next(e); }
});

export default router;
