import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { getPool, sql } from '../config/db';
import { httpError } from '../middleware/errorHandler';
import type { AuthUser } from '../types';

const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
];
const allowed = (process.env.ALLOWED_EMAILS || '')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function oauthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

// URL ให้ browser เด้งไปหน้ายินยอมของ Google
export function getAuthUrl(): string {
  return oauthClient().generateAuthUrl({
    access_type: 'offline', // ขอ refresh_token
    prompt: 'consent',      // บังคับให้ได้ refresh_token ทุกครั้ง
    scope: SCOPES,
  });
}

// รับ ?code จาก callback -> แลก token -> verify -> เก็บ token -> ออก JWT ของเรา
export async function handleCallback(code?: string): Promise<{ appToken: string; user: AuthUser }> {
  if (!code) throw httpError(400, 'missing code');
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: process.env.GOOGLE_CLIENT_ID });
  const p = ticket.getPayload()!;
  const email = (p.email || '').toLowerCase();
  if (allowed.length && !allowed.includes(email)) throw httpError(403, 'email not allowed');
  const userId = await saveGoogleUser({
    sub: p.sub,
    email,
    name: p.name,
    picture: p.picture,
    emailVerified: p.email_verified === true,
  });
  await saveTokens(email, tokens);
  const user: AuthUser = { id: userId, sub: p.sub, email: p.email!, name: p.name, picture: p.picture };
  const appToken = jwt.sign(user, process.env.JWT_SECRET as string, { expiresIn: '7d' });
  return { appToken, user };
}

export function verifyToken(token: string): AuthUser {
  return jwt.verify(token, process.env.JWT_SECRET as string) as AuthUser;
}

async function saveGoogleUser(profile: {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  emailVerified: boolean;
}): Promise<number> {
  const pool = await getPool();
  const result = await pool.request()
    .input('google_sub', sql.NVarChar(255), profile.sub)
    .input('email', sql.NVarChar(320), profile.email)
    .input('name', sql.NVarChar(200), profile.name || null)
    .input('picture_url', sql.NVarChar(2048), profile.picture || null)
    .input('email_verified', sql.Bit, profile.emailVerified)
    .query(`
      MERGE dbo.users AS t
      USING (SELECT @google_sub AS google_sub) AS s ON t.google_sub = s.google_sub
      WHEN MATCHED THEN UPDATE SET
        email = @email, name = @name, picture_url = @picture_url,
        email_verified = @email_verified,
        updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (google_sub, email, name, picture_url, email_verified)
        VALUES (@google_sub, @email, @name, @picture_url, @email_verified)
      OUTPUT INSERTED.id;`);
  const id = result.recordset[0]?.id;
  if (typeof id !== 'number') throw new Error('Could not resolve Google user ID after save.');
  return id;
}

// เก็บ/อัปเดต token (คง refresh_token เดิมถ้ารอบนี้ไม่ได้ส่งมา)
async function saveTokens(email: string, tokens: { refresh_token?: string | null; access_token?: string | null; expiry_date?: number | null }) {
  const pool = await getPool();
  await pool.request()
    .input('email', sql.NVarChar, email)
    .input('refresh', sql.NVarChar, tokens.refresh_token || null)
    .input('access', sql.NVarChar, tokens.access_token || null)
    .input('expiry', sql.BigInt, tokens.expiry_date || null)
    .query(`
      MERGE dbo.google_tokens AS t
      USING (SELECT @email AS email) AS s ON t.email = s.email
      WHEN MATCHED THEN UPDATE SET
        refresh_token = COALESCE(@refresh, t.refresh_token),
        access_token = @access, expiry_date = @expiry, updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN
        INSERT (email, refresh_token, access_token, expiry_date)
        VALUES (@email, @refresh, @access, @expiry);`);
}

// OAuth client ที่พร้อมเรียก Google API แทน user (ใช้ refresh_token)
export async function getAuthorizedClient(email: string): Promise<OAuth2Client> {
  const pool = await getPool();
  const row = (await pool.request()
    .input('email', sql.NVarChar, (email || '').toLowerCase())
    .query('SELECT * FROM dbo.google_tokens WHERE email=@email')).recordset[0];
  if (!row?.refresh_token) throw httpError(400, 'no Google authorization — please sign in again');
  const client = oauthClient();
  client.setCredentials({
    refresh_token: row.refresh_token,
    access_token: row.access_token || undefined,
    expiry_date: Number(row.expiry_date) || undefined,
  });
  return client;
}
