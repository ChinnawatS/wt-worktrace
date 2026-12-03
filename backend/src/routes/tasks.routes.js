import { Router } from 'express';
import * as tasks from '../services/tasks.service.js';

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

export default router;
