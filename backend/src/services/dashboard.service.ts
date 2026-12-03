import { getPool, sql } from '../config/db';
import { TEAM_SCOPE_CTE } from './team-scope';

const DASHBOARD_ACCESS = `(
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

export async function getDashboard(userId: number) {
  const pool = await getPool();
  const byStatus = (await pool.request().input('user_id', sql.Int, userId).query(
    `${TEAM_SCOPE_CTE}
     SELECT task.status, COUNT(*) AS cnt
     FROM dbo.project_tasks AS task
    INNER JOIN dbo.projects AS project ON project.project_id = task.project_id
     WHERE task.is_active = 1 AND project.is_active = 1 AND ${DASHBOARD_ACCESS}
     GROUP BY task.status OPTION (MAXRECURSION 32767)`)).recordset;
  const byProject = (await pool.request().input('user_id', sql.Int, userId).query(
    `${TEAM_SCOPE_CTE}
     SELECT project.project_id, project.project_name,
            COUNT(*) AS total,
            SUM(CASE WHEN task.status='Complete' THEN 1 ELSE 0 END) AS complete,
            SUM(CASE WHEN task.status='In Process' THEN 1 ELSE 0 END) AS in_process,
            SUM(CASE WHEN task.status='Not Started' THEN 1 ELSE 0 END) AS not_started,
            SUM(CASE WHEN task.status='Pending' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN task.status='Canceled' THEN 1 ELSE 0 END) AS canceled,
            SUM(ISNULL(task.mandays,0)) AS mandays
     FROM dbo.project_tasks AS task
     INNER JOIN dbo.projects AS project ON project.project_id = task.project_id
     WHERE task.is_active = 1 AND project.is_active = 1 AND ${DASHBOARD_ACCESS}
     GROUP BY project.project_id, project.project_name OPTION (MAXRECURSION 32767)`)).recordset;
  const totals = (await pool.request().input('user_id', sql.Int, userId).query(
    `${TEAM_SCOPE_CTE}
     SELECT COUNT(*) AS total,
            SUM(CASE WHEN task.status='Complete' THEN 1 ELSE 0 END) AS complete,
            SUM(ISNULL(task.mandays,0)) AS mandays
     FROM dbo.project_tasks AS task
     INNER JOIN dbo.projects AS project ON project.project_id = task.project_id
     WHERE task.is_active = 1 AND project.is_active = 1 AND ${DASHBOARD_ACCESS}
     OPTION (MAXRECURSION 32767)`)).recordset[0];
  return { totals, byStatus, byProject };
}
