// Seed data is deliberately destructive: it replaces all project-task and assignment rows.
import sql from 'mssql';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import { dbConfig } from '../src/config/db';
import type { Task } from '../src/types';

type SeedTask = Pick<Task,
  'task_code' | 'phase' | 'start_date' | 'end_date' | 'category' | 'title' |
  'description' | 'status' | 'percent_complete' | 'mandays' | 'note' | 'sort_order'
> & { project: string };

async function main() {
  const rows: SeedTask[] = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf-8'));
  const pool = await sql.connect(dbConfig);
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await new sql.Request(transaction).query('DELETE FROM dbo.task_assignees; DELETE FROM dbo.project_tasks;');
    await new sql.Request(transaction).query('ALTER SEQUENCE dbo.project_task_id_sequence RESTART WITH 1;');

    for (const project of new Set(rows.map((task) => task.project))) {
      await new sql.Request(transaction)
        .input('project', sql.NVarChar(50), project)
        .query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.projects WHERE project_name = @project)
            INSERT INTO dbo.projects (project_name) VALUES (@project)`);
    }

    for (const task of rows) {
      const request = new sql.Request(transaction)
        .input('project_name', sql.NVarChar(255), task.project)
        .input('task_code', sql.NVarChar(50), task.task_code || null)
        .input('phase', sql.NVarChar(200), task.phase || null)
        .input('start_date', sql.Date, task.start_date || null)
        .input('end_date', sql.Date, task.end_date || null)
        .input('category', sql.NVarChar(50), task.category || null)
        .input('title', sql.NVarChar(500), task.title || '')
        .input('description', sql.NVarChar(sql.MAX), task.description || null)
        .input('status', sql.NVarChar(50), task.status || null)
        .input('percent_complete', sql.Decimal(5, 2), task.percent_complete ?? 0)
        .input('mandays', sql.Decimal(6, 2), task.mandays ?? null)
        .input('note', sql.NVarChar(sql.MAX), task.note || null)
        .input('sort_order', sql.Int, task.sort_order ?? 0);
      await request.query(`
        INSERT INTO dbo.project_tasks
          (project_id, task_code, phase, start_date, end_date, category, title, description,
           status, percent_complete, mandays, note, sort_order, created_by, updated_by)
        SELECT project.project_id, @task_code, @phase, @start_date, @end_date, @category, @title,
               @description, @status, @percent_complete, @mandays, @note, @sort_order, NULL, NULL
        FROM dbo.projects AS project
        WHERE project.project_name = @project_name`);
    }

    await transaction.commit();
    console.log(`Seeded ${rows.length} project tasks with no inferred assignees.`);
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally {
    await pool.close();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
