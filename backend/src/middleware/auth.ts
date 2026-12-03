import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/auth.service';
import type { AuthUser } from '../types';

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'no token' });
  try {
    const user = verifyToken(token);
    if (!Number.isInteger(user.id) || user.id <= 0) return res.status(401).json({ error: 'invalid token' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}
