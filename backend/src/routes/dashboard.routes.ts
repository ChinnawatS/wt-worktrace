import { Router } from 'express';
import { getDashboard } from '../services/dashboard.service';
import type { AuthedRequest } from '../middleware/auth';

const router = Router();

router.get('/', async (req: AuthedRequest, res, next) => {
  try { res.json(await getDashboard(req.user!.id)); } catch (e) { next(e); }
});

export default router;
