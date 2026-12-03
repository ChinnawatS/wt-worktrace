import { Router } from 'express';
import { loginWithGoogle } from '../services/auth.service.js';

const router = Router();

// POST /api/auth/google  { credential } -> { token, user }
router.post('/google', async (req, res, next) => {
  try {
    const result = await loginWithGoogle(req.body?.credential);
    res.json(result);
  } catch (e) { next(e); }
});

export default router;
