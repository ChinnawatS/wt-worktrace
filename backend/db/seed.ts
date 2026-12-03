// ใส่ข้อมูลเริ่มต้นจาก seed-data.json (รันด้วย tsx, รันซ้ำได้)
import sql from 'mssql';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import { dbConfig } from '../src/config/db';
import type { Task } from '../src/types';

async function main() {
  const rows: Task[] = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf-8'));
  const pool = await sql.connect(dbConfig);
  await pool.request().query('DELETE FROM dbo.tasks');

  for (const t of rows) {
    await pool.request()
      .input('project', sql.NVarChar, t.project)
      .input('phase', sql.NVarChar, t.phase || null)
      .input('task_id', sql.NVarChar, t.task_id || null)
      .input('start_date', sql.Date, t.start_date || null)
      .input('end_date', sql.Date, t.end_date || null)
      .input('category', sql.NVarChar, t.category || null)
      .input('title', sql.NVarChar, t.title || '')
      .input('description', sql.NVarChar, t.description || null)
      .input('assigned_to', sql.NVarChar, t.assigned_to || 'Chinnawat DIT')
      .input('status', sql.NVarChar, t.status || null)
      .input('percent_complete', sql.Decimal(5, 2), t.percent_complete ?? 0)
      .input('mandays', sql.Decimal(6, 2), t.mandays ?? null)
      .input('note', sql.NVarChar, t.note || null)
      .input('sort_order', sql.Int, t.sort_order ?? 0)
      .query(`INSERT INTO dbo.tasks
        (project,phase,task_id,start_date,end_date,category,title,description,assigned_to,status,percent_complete,mandays,note,sort_order)
        VALUES (@project,@phase,@task_id,@start_date,@end_date,@category,@title,@description,@assigned_to,@status,@percent_complete,@mandays,@note,@sort_order)`);
  }
  await pool.close();
  console.log(`Seeded ${rows.length} tasks.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
