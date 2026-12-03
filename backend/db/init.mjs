// สร้าง database + ตาราง (ไม่ใช้ Prisma — รัน DDL ตรงๆ)
import sql from 'mssql';
import fs from 'node:fs';
import 'dotenv/config';

const base = {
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
const ddl = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf-8');
await pool.request().batch(ddl);
await pool.close();
console.log(`DB '${dbName}' + table 'tasks' ready.`);
