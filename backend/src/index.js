import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import tasksRouter from './routes/tasks.js';
import dashboardRouter from './routes/dashboard.js';
import { googleLogin, requireAuth } from './auth.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'wt-worktrace' }));

// public: OAuth login
app.post('/api/auth/google', googleLogin);

// protected
app.use('/api/tasks', requireAuth, tasksRouter);
app.use('/api/dashboard', requireAuth, dashboardRouter);

// error handler (consistent JSON)
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`API ready on http://localhost:${port}`));
