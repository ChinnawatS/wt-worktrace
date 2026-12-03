import { Router } from 'express';
import { requireAuth, type AuthedRequest } from '../middleware/auth';
import { getAuthUrl, handleCallback } from '../services/auth.service';

const router = Router();

router.get('/session', requireAuth, (req: AuthedRequest, res) => {
  res.set('Cache-Control', 'no-store').json({ user: req.user, actor: req.actor });
});

// เริ่ม login — เด้งไปหน้ายินยอมของ Google
router.get('/google/login', (_req, res) => {
  res.redirect(getAuthUrl());
});

// Google เด้งกลับมาพร้อม ?code -> ออก JWT แล้วเด้งกลับ frontend
router.get('/google/callback', async (req, res) => {
  const front = process.env.FRONTEND_URL || 'http://localhost:5174';
  const url = new URL('/web/auth/callback', front);
  try {
    const { appToken, user } = await handleCallback(req.query.code as string | undefined);
    res.locals.requestLogUser = user;
    url.searchParams.set('token', appToken);
  } catch (e) {
    const error = e instanceof Error ? e : new Error('login failed');
    res.locals.requestLogError = error.message;
    url.searchParams.set('error', error.message || 'login failed');
  }
  res.redirect(url.toString());
});

export default router;
