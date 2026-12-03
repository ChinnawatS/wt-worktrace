import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/auth.service';
import { getSessionUser } from '../services/user-roles.service';
import type { SessionUser } from '../types';

export interface AuthedRequest extends Request {
  user?: SessionUser;
  actor?: SessionUser;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'no token' });
  let userId: number;
  try { userId = verifyToken(token).id; }
  catch { return res.status(401).json({ error: 'invalid token' }); }
  if (!Number.isInteger(userId) || userId <= 0 || userId > 2147483647) {
    return res.status(401).json({ error: 'invalid token' });
  }

  try {
    const actor = await getSessionUser(userId);
    if (!actor) return res.status(401).json({ error: 'invalid token' });
    res.set('Cache-Control', 'no-store');
    req.actor = actor;
    req.user = actor;

    const target = req.get('X-View-As-User');
    if (target !== undefined) {
      if (actor.role !== 'admin') return res.status(403).json({ error: 'administrator role required' });
      const targetId = Number(target);
      if (!/^\d+$/.test(target) || !Number.isInteger(targetId) || targetId < 1 || targetId > 2147483647) {
        return res.status(400).json({ error: 'invalid view-as user' });
      }
      if (targetId !== actor.id) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return res.status(403).json({ error: 'view-as mode is read only' });
        }
        const viewed = await getSessionUser(targetId);
        if (!viewed) return res.status(404).json({ error: 'view-as user not found' });
        req.user = viewed;
      }
    }
    next();
  } catch (error) { next(error); }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.actor?.role !== 'admin' || req.actor.id !== req.user?.id) {
    return res.status(403).json({ error: 'administrator role required' });
  }
  next();
}
