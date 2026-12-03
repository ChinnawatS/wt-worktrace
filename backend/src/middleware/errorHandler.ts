import type { Request, Response, NextFunction } from 'express';

export interface HttpError extends Error {
  status?: number;
}

export const httpError = (status: number, message: string): HttpError =>
  Object.assign(new Error(message), { status });

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: HttpError, _req: Request, res: Response, _next: NextFunction) {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
}
