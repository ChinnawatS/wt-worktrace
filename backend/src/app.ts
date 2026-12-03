import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import apiRoutes from './routes/index';
import { errorHandler } from './middleware/errorHandler';
import { errorLogger, requestLogger } from './middleware/requestLog';

const app = express();
app.use(requestLogger);
app.use(errorLogger);
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.use('/api', apiRoutes);
app.use(errorHandler);

export default app;
