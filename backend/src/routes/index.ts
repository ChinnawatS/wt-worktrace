import { Router } from 'express';
import authRoutes from './auth.routes';
import tasksRoutes from './tasks.routes';
import dashboardRoutes from './dashboard.routes';
import projectsRoutes from './projects.routes';
import teamsRoutes from './teams.routes';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true, service: 'wt-worktrace' }));
router.use('/auth', authRoutes);                  // public
router.use('/tasks', requireAuth, tasksRoutes);   // protected
router.use('/projects', requireAuth, projectsRoutes);
router.use('/dashboard', requireAuth, dashboardRoutes);
router.use('/teams', requireAuth, teamsRoutes);

export default router;
