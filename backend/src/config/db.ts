import sql from 'mssql';
import 'dotenv/config';

export const dbConfig: sql.config = {
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || '',
  server: process.env.DB_SERVER || 'localhost',
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || 'wt_worktrace',
  options: { encrypt: false, trustServerCertificate: true },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

let poolPromise: Promise<sql.ConnectionPool> | undefined;
export function getPool(): Promise<sql.ConnectionPool> {
  return (poolPromise ??= new sql.ConnectionPool(dbConfig).connect());
}

export { sql };
