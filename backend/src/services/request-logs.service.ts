import { getPool, sql } from '../config/db';

export interface RequestLogEntry {
  method: string;
  path: string;
  user_id?: number | null;
  user_uid?: string | null;
  user_name?: string | null;
  ip?: string | null;
  req_query?: unknown;
  req_params?: unknown;
  req_body?: unknown;
  status_code?: number | null;
  duration_ms?: number | null;
  error?: string | null;
}

const SENSITIVE_KEYS = new Set([
  'password', 'pass', 'pwd', 'token', 'access_token', 'refresh_token', 'id_token',
  'authorization', 'cookie', 'otp', 'secret', 'jwt', 'code', 'state',
]);

function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (depth >= 6) return '[TRUNCATED]';
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => sanitize(item, depth + 1));
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(value).slice(0, 100)) {
    result[key] = SENSITIVE_KEYS.has(key.toLowerCase())
      ? '[REDACTED]'
      : sanitize((value as Record<string, unknown>)[key], depth + 1);
  }
  return result;
}

function toJson(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const json = JSON.stringify(sanitize(value));
  if (json === undefined) return null;
  return json.length > 20000 ? `${json.slice(0, 20000)}…` : json;
}

function bindEntry(request: sql.Request, entry: RequestLogEntry): sql.Request {
  return request
    .input('method', sql.NVarChar(10), entry.method.slice(0, 10))
    .input('path', sql.NVarChar(2048), entry.path.slice(0, 2048))
    .input('user_id', sql.Int, entry.user_id ?? null)
    .input('user_uid', sql.NVarChar(255), entry.user_uid ?? null)
    .input('user_name', sql.NVarChar(200), entry.user_name ?? null)
    .input('ip', sql.NVarChar(100), entry.ip ?? null)
    .input('req_query', sql.NVarChar(sql.MAX), toJson(entry.req_query))
    .input('req_params', sql.NVarChar(sql.MAX), toJson(entry.req_params))
    .input('req_body', sql.NVarChar(sql.MAX), toJson(entry.req_body))
    .input('status_code', sql.Int, entry.status_code ?? null)
    .input('duration_ms', sql.Int, entry.duration_ms ?? null)
    .input('error', sql.NVarChar(sql.MAX), entry.error ?? null);
}

export async function writeRequestLog(entry: RequestLogEntry & { type?: string }): Promise<void> {
  const pool = await getPool();
  await bindEntry(pool.request(), entry)
    .input('type', sql.NVarChar(50), entry.type || 'HTTP Request')
    .query(`
      INSERT INTO dbo.activity_logs
        (method, type, path, user_id, user_uid, user_name, ip, req_query, req_params,
         req_body, status_code, duration_ms, error)
      VALUES
        (@method, @type, @path, @user_id, @user_uid, @user_name, @ip, @req_query, @req_params,
         @req_body, @status_code, @duration_ms, @error)`);
}

export async function writeErrorLog(entry: RequestLogEntry): Promise<void> {
  const pool = await getPool();
  await bindEntry(pool.request(), entry).query(`
    INSERT INTO dbo.error_logs
      (method, path, user_id, user_uid, user_name, ip, req_query, req_params,
       req_body, status_code, duration_ms, error)
    VALUES
      (@method, @path, @user_id, @user_uid, @user_name, @ip, @req_query, @req_params,
       @req_body, @status_code, @duration_ms, @error)`);
}
