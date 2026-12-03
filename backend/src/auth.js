import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import 'dotenv/config';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const allowed = (process.env.ALLOWED_EMAILS || '')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

// POST /api/auth/google  { credential }  -> { token, user }
export async function googleLogin(req, res, next) {
  try {
    const { credential } = req.body || {};
    if (!credential) return res.status(400).json({ error: 'missing credential' });
    const ticket = await client.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    const email = (p.email || '').toLowerCase();
    if (allowed.length && !allowed.includes(email)) return res.status(403).json({ error: 'email not allowed' });
    const user = { sub: p.sub, email: p.email, name: p.name, picture: p.picture };
    const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (e) { next(e); }
}

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'no token' });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'invalid token' }); }
}
