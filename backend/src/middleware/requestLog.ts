import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../types';
import { writeErrorLog, writeRequestLog } from '../services/request-logs.service';

interface LogRequest extends Request {
  user?: AuthUser;
  actor?: AuthUser;
}

interface LogResponse extends Response {
  locals: Response['locals'] & { requestLogError?: string; requestLogUser?: AuthUser };
}

function requestPath(req: Request): string {
  return (req.originalUrl || req.path).split('?')[0];
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  const real = req.headers['x-real-ip'];
  if (typeof real === 'string') return real.trim();
  return req.ip || req.socket.remoteAddress || null;
}

function captureResponse(res: Response): void {
  if (res.locals._intercepted) return;
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    res.locals.responseBody = body;
    return originalJson(body);
  }) as Response['json'];
  res.locals._intercepted = true;
}

function errorMessage(res: LogResponse): string | null {
  if (res.locals.requestLogError) return res.locals.requestLogError;
  if (res.statusCode < 400) return null;
  const body = res.locals.responseBody;
  if (body && typeof body === 'object') {
    const data = body as Record<string, unknown>;
    const message = data.message || data.error || data.code;
    if (typeof message === 'string') return message;
  }
  return `HTTP ${res.statusCode}`;
}

function logFailure(label: string, error: unknown): void {
  console.error(`[${label}]`, error instanceof Error ? error.message : error);
}

function snapshot(req: LogRequest, res: LogResponse) {
  const user = res.locals.requestLogUser ?? req.actor ?? req.user;
  const viewedUserId = req.actor && req.user?.id !== req.actor.id ? req.user?.id : undefined;
  return {
    method: String(req.method || '').toUpperCase(),
    path: requestPath(req),
    user_id: user?.id ?? null,
    user_uid: user?.sub ?? null,
    user_name: user?.name ?? null,
    ip: clientIp(req),
    req_query: viewedUserId ? { query: req.query, view_as_user_id: viewedUserId } : req.query,
    req_body: req.body,
  };
}

export function requestLogger(req: LogRequest, res: LogResponse, next: NextFunction): void {
  const start = process.hrtime.bigint();
  captureResponse(res);
  res.on('finish', () => {
    const durationMs = Number((process.hrtime.bigint() - start) / 1000000n);
    void writeRequestLog({
      ...snapshot(req, res),
      type: 'HTTP Request',
      req_params: req.params,
      status_code: res.statusCode,
      duration_ms: durationMs,
      error: errorMessage(res),
    }).catch((error: unknown) => logFailure('requestLogger error', error));
  });
  next();
}

export function errorLogger(req: LogRequest, res: LogResponse, next: NextFunction): void {
  const start = process.hrtime.bigint();
  captureResponse(res);
  res.on('finish', () => {
    if (res.statusCode < 400) return;
    const durationMs = Number((process.hrtime.bigint() - start) / 1000000n);
    void writeErrorLog({
      ...snapshot(req, res),
      req_params: req.params,
      status_code: res.statusCode,
      duration_ms: durationMs,
      error: errorMessage(res),
    }).catch((error: unknown) => logFailure('errorLogger error', error));
  });
  next();
}
