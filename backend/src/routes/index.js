import { Router } from 'express';
import authRoutes from './auth.routes.js';
import tasksRoutes from './tasks.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true, service: 'wt-worktrace' }));
router.use('/auth', authRoutes);                 // public
router.use('/tasks', requireAuth, tasksRoutes);  // protected
router.use('/dashboard', requireAuth, dashboardRoutes);

export default router;
