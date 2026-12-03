// สร้าง database + ตาราง (รันด้วย tsx)
import sql from 'mssql';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';

async function main() {
  const base: sql.config = {
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || '',
    server: process.env.DB_SERVER || 'localhost',
    port: Number(process.env.DB_PORT || 1433),
    options: { encrypt: false, trustServerCertificate: true },
  };
  const dbName = process.env.DB_NAME || 'wt_worktrace';

  const master = await sql.connect({ ...base, database: 'master' });
  await master.request().batch(`IF DB_ID('${dbName}') IS NULL CREATE DATABASE [${dbName}];`);
  await master.close();

  const pool = await sql.connect({ ...base, database: dbName });
  const baseline = await pool.request().query(`
    SELECT CASE WHEN OBJECT_ID('dbo.schema_migrations', 'U') IS NOT NULL
      AND EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = N'project-model-v1')
      THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS applied`);
  if (!baseline.recordset[0].applied) {
    const ddl = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
    await pool.request().batch(ddl);
  }
  await pool.close();
  console.log(`DB '${dbName}' baseline schema ready. Run npm run db:migrate:business-ids after backing up before starting the refactored app.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
