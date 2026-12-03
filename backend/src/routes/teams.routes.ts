import { Router } from 'express';
import { requireAdmin, type AuthedRequest } from '../middleware/auth';
import { httpError } from '../middleware/errorHandler';
import { listTasks } from '../services/tasks.service';
import * as teams from '../services/teams.service';
import { updateUserRole } from '../services/user-roles.service';

const router = Router();
const management = Router();

router.get('/mine', async (req: AuthedRequest, res, next) => {
  try { res.json(await teams.listTeams(req.user!.id)); } catch (error) { next(error); }
});

router.get('/mine/members/:memberId/tasks', async (req: AuthedRequest, res, next) => {
  try {
    const memberId = Number(req.params.memberId);
    if (!Number.isInteger(memberId) || memberId < 1 || memberId > 2147483647) {
      throw httpError(400, 'invalid user id');
    }
    res.json(await listTasks(req.user!.id, {}, memberId));
  } catch (error) { next(error); }
});

management.use(requireAdmin);

management.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const [activeTeams, users] = await Promise.all([teams.listTeams(req.user!.id, true), teams.listTeamUsers()]);
    res.json({ teams: activeTeams, users });
  } catch (error) { next(error); }
});

management.get('/users', async (_req, res, next) => {
  try { res.json(await teams.listTeamUsers()); } catch (error) { next(error); }
});

management.patch('/users/:userId/role', async (req: AuthedRequest, res, next) => {
  try {
    await updateUserRole(req.actor!.id, Number(req.params.userId), req.body?.role);
    res.status(204).end();
  } catch (error) { next(error); }
});

management.put('/users/:userId/hierarchy', async (req, res, next) => {
  try {
    await teams.saveUserHierarchy(Number(req.params.userId), req.body ?? {});
    res.status(204).end();
  } catch (error) { next(error); }
});

management.post('/', async (req, res, next) => {
  try { await teams.createTeam(req.body ?? {}); res.status(201).end(); } catch (error) { next(error); }
});

management.post('/roster', async (req, res, next) => {
  try {
    const teamId = await teams.saveTeamRoster(undefined, req.body ?? {});
    res.status(201).json({ team_id: teamId });
  } catch (error) { next(error); }
});

management.put('/:teamId/roster', async (req, res, next) => {
  try {
    const teamId = await teams.saveTeamRoster(req.params.teamId, req.body ?? {});
    res.json({ team_id: teamId });
  } catch (error) { next(error); }
});

management.delete('/:teamId', async (req, res, next) => {
  try {
    await teams.archiveTeam(req.params.teamId);
    res.status(204).end();
  } catch (error) { next(error); }
});

management.post('/:teamId/members', async (req, res, next) => {
  try {
    await teams.addTeamMember(req.params.teamId, req.body?.user_id);
    res.status(204).end();
  } catch (error) { next(error); }
});

management.delete('/:teamId/members/:memberId', async (req, res, next) => {
  try {
    await teams.removeTeamMember(req.params.teamId, Number(req.params.memberId));
    res.status(204).end();
  } catch (error) { next(error); }
});

router.use('/manage', management);
export default router;
