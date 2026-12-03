import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import type { SessionUser } from '../types';

export async function getSessionUser(userId: number): Promise<SessionUser | undefined> {
  const pool = await getPool();
  const { recordset } = await pool.request().input('id', sql.Int, userId).query<SessionUser>(`
    SELECT id, google_sub AS sub, email, name, picture_url AS picture,
           CASE WHEN role = 'admin' AND email_verified = 1 THEN 'admin' ELSE 'user' END AS role
    FROM dbo.users WHERE id = @id`);
  return recordset[0];
}

export async function updateUserRole(actorId: number, targetId: number, role: unknown): Promise<void> {
  if (!Number.isInteger(targetId) || targetId < 1 || targetId > 2147483647 ||
      (role !== 'admin' && role !== 'user')) throw httpError(400, 'invalid user or role');
  if (actorId === targetId) throw httpError(409, 'cannot change your own role');

  const pool = await getPool();
  const { rowsAffected } = await pool.request()
    .input('actor_id', sql.Int, actorId)
    .input('target_id', sql.Int, targetId)
    .input('role', sql.VarChar(16), role)
    .query(`
      UPDATE target SET role = @role, updated_at = SYSUTCDATETIME()
      FROM dbo.users AS target
      WHERE target.id = @target_id AND (@role = 'user' OR target.email_verified = 1)
        AND EXISTS (
          SELECT 1 FROM dbo.users AS actor WITH (UPDLOCK, HOLDLOCK)
          WHERE actor.id = @actor_id AND actor.role = 'admin' AND actor.email_verified = 1
        );`);
  if (!rowsAffected[0]) throw httpError(409, 'role could not be changed');
}
