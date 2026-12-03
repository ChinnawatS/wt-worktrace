import { verifyToken } from '../services/auth.service.js';

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'no token' });
  try { req.user = verifyToken(token); next(); }
  catch { res.status(401).json({ error: 'invalid token' }); }
}
