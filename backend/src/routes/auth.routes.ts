import { Router } from 'express';
import { getAuthUrl, handleCallback } from '../services/auth.service';

const router = Router();

// เริ่ม login — เด้งไปหน้ายินยอมของ Google
router.get('/google/login', (_req, res) => {
  res.redirect(getAuthUrl());
});

// Google เด้งกลับมาพร้อม ?code -> ออก JWT แล้วเด้งกลับ frontend
router.get('/google/callback', async (req, res) => {
  const front = process.env.FRONTEND_URL || 'http://localhost:5173';
  try {
    const { appToken } = await handleCallback(req.query.code as string | undefined);
    const url = new URL('/auth/callback', front);
    url.searchParams.set('token', appToken);
    res.redirect(url.toString());
  } catch (e) {
    const url = new URL('/auth/callback', front);
    url.searchParams.set('error', (e as Error).message || 'login failed');
    res.redirect(url.toString());
  }
});

export default router;
