import { Router } from 'express';
import { getPool } from '../db.js';

const router = Router();

// GET /api/dashboard  -> KPI + per-project + per-status
router.get('/', async (_req, res, next) => {
  try {
    const pool = await getPool();
    const byStatus = (await pool.request().query(
      `SELECT status, COUNT(*) AS cnt FROM dbo.tasks GROUP BY status`)).recordset;
    const byProject = (await pool.request().query(
      `SELECT project,
              COUNT(*) AS total,
              SUM(CASE WHEN status='Complete' THEN 1 ELSE 0 END) AS complete,
              SUM(CASE WHEN status='In Process' THEN 1 ELSE 0 END) AS in_process,
              SUM(CASE WHEN status='Not Started' THEN 1 ELSE 0 END) AS not_started,
              SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status='Canceled' THEN 1 ELSE 0 END) AS canceled,
              SUM(ISNULL(mandays,0)) AS mandays
       FROM dbo.tasks GROUP BY project`)).recordset;
    const totals = (await pool.request().query(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status='Complete' THEN 1 ELSE 0 END) AS complete,
              SUM(ISNULL(mandays,0)) AS mandays FROM dbo.tasks`)).recordset[0];
    res.json({ totals, byStatus, byProject });
  } catch (e) { next(e); }
});

export default router;
