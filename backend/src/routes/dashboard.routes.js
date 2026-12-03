import { Router } from 'express';
import { getDashboard } from '../services/dashboard.service.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try { res.json(await getDashboard()); } catch (e) { next(e); }
});

export default router;
