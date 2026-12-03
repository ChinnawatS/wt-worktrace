import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { httpError } from '../middleware/errorHandler.js';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const allowed = (process.env.ALLOWED_EMAILS || '')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export async function loginWithGoogle(credential) {
  if (!credential) throw httpError(400, 'missing credential');
  const ticket = await client.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
  const p = ticket.getPayload();
  const email = (p.email || '').toLowerCase();
  if (allowed.length && !allowed.includes(email)) throw httpError(403, 'email not allowed');
  const user = { sub: p.sub, email: p.email, name: p.name, picture: p.picture };
  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '7d' });
  return { token, user };
}

export function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}
