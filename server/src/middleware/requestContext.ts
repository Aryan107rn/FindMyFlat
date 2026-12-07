import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function createRequestContextMiddleware(options: { enableLogging?: boolean } = {}) {
  const shouldLog =
    options.enableLogging ?? (process.env.NODE_ENV !== 'test' && process.env.LOG_REQUESTS !== 'false');

  return (req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.header('x-request-id');
    const requestId = incomingId && incomingId.trim() ? incomingId.trim().slice(0, 64) : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    if (shouldLog) {
      const startNs = process.hrtime.bigint();
      res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
        const entry = {
          timestamp: new Date().toISOString(),
          level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
          requestId,
          method: req.method,
          path: req.originalUrl || req.url,
          statusCode: res.statusCode,
          durationMs: Number(durationMs.toFixed(2)),
          userId: req.user?.id ?? null,
        };
        console.log(JSON.stringify(entry));
      });
    }

    next();
  };
}
