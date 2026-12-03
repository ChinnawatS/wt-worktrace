import { Router } from 'express';
import { getAuthUrl, handleCallback } from '../services/auth.service';

const router = Router();

// เริ่ม login — เด้งไปหน้ายินยอมของ Google
router.get('/google/login', (_req, res) => {
  res.redirect(getAuthUrl());
});

// Google เด้งกลับมาพร้อม ?code -> ออก JWT แล้วเด้งกลับ frontend
router.get('/google/callback', async (req, res) => {
  const front = process.env.FRONTEND_URL || 'http://localhost:5174';
  try {
    const { appToken, user } = await handleCallback(req.query.code as string | undefined);
    res.locals.requestLogUser = user;
    const url = new URL('/auth/callback', front);
    url.searchParams.set('token', appToken);
    res.redirect(url.toString());
  } catch (e) {
    const error = e instanceof Error ? e : new Error('login failed');
    res.locals.requestLogError = error.message;
    const url = new URL('/auth/callback', front);
    url.searchParams.set('error', error.message || 'login failed');
    res.redirect(url.toString());
  }
});

export default router;
