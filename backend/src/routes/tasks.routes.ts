import { Router } from 'express';
import * as tasks from '../services/tasks.service';
import { addTaskToCalendar } from '../services/calendar.service';
import type { AuthedRequest } from '../middleware/auth';

const router = Router();

router.get('/', async (req: AuthedRequest, res, next) => {
  try { res.json(await tasks.listTasks(req.user!.id, req.query)); } catch (e) { next(e); }
});
router.post('/', async (req: AuthedRequest, res, next) => {
  try { res.status(201).json(await tasks.createTask(req.body, req.user!.id)); } catch (e) { next(e); }
});
router.put('/:taskId', async (req: AuthedRequest, res, next) => {
  try { res.json(await tasks.updateTask(req.params.taskId, req.body, req.user!.id)); } catch (e) { next(e); }
});
router.delete('/:taskId', async (req: AuthedRequest, res, next) => {
  try { await tasks.deleteTask(req.params.taskId, req.user!.id); res.status(204).end(); } catch (e) { next(e); }
});

// เพิ่ม task นี้ลง Google Calendar ของ user ที่ login
router.post('/:taskId/calendar', async (req: AuthedRequest, res, next) => {
  try {
    const task = await tasks.getTaskById(req.params.taskId, req.user!.id);
    const result = await addTaskToCalendar(req.user!.email, task);
    res.json(result);
  } catch (e) { next(e); }
});

export default router;
