import { Router } from 'express';
import * as tasks from '../services/tasks.service';
import { addTaskToCalendar } from '../services/calendar.service';
import type { AuthedRequest } from '../middleware/auth';

const router = Router();

router.get('/', async (req, res, next) => {
  try { res.json(await tasks.listTasks(req.query)); } catch (e) { next(e); }
});
router.post('/', async (req, res, next) => {
  try { res.status(201).json(await tasks.createTask(req.body)); } catch (e) { next(e); }
});
router.put('/:id', async (req, res, next) => {
  try { res.json(await tasks.updateTask(req.params.id, req.body)); } catch (e) { next(e); }
});
router.delete('/:id', async (req, res, next) => {
  try { await tasks.deleteTask(req.params.id); res.status(204).end(); } catch (e) { next(e); }
});

// เพิ่ม task นี้ลง Google Calendar ของ user ที่ login
router.post('/:id/calendar', async (req: AuthedRequest, res, next) => {
  try {
    const task = await tasks.getTaskById(req.params.id);
    const result = await addTaskToCalendar(req.user!.email, task);
    res.json(result);
  } catch (e) { next(e); }
});

export default router;
