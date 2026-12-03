import { Router } from 'express';
import type { AuthedRequest } from '../middleware/auth';
import * as projects from '../services/projects.service';

const router = Router();

router.get('/', async (req: AuthedRequest, res, next) => {
  try {
    res.json(await projects.listProjects(req.user!.id));
  } catch (error) { next(error); }
});

router.get('/:projectId/members', async (req: AuthedRequest, res, next) => {
  try {
    res.json(await projects.listProjectMembers(req.params.projectId, req.user!.id));
  } catch (error) { next(error); }
});

router.post('/:projectId/members', async (req: AuthedRequest, res, next) => {
  try {
    await projects.addProjectMember(
      req.params.projectId,
      Number(req.body.user_id),
      String(req.body.role || 'member'),
      req.user!.id,
    );
    res.status(204).end();
  } catch (error) { next(error); }
});

router.patch('/:projectId/members/:userId', async (req: AuthedRequest, res, next) => {
  try {
    await projects.updateProjectMemberRole(
      req.params.projectId,
      Number(req.params.userId),
      String(req.body.role || ''),
      req.user!.id,
    );
    res.status(204).end();
  } catch (error) { next(error); }
});

router.delete('/:projectId/members/:userId', async (req: AuthedRequest, res, next) => {
  try {
    await projects.removeProjectMember(req.params.projectId, Number(req.params.userId), req.user!.id);
    res.status(204).end();
  } catch (error) { next(error); }
});

export default router;
